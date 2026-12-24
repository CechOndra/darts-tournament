-- =============================================================================
-- Darts Tournament - Supabase schema v2 (idempotent: safe to re-run, upgrades v1)
-- Run in Supabase Dashboard -> SQL Editor -> New query -> paste all -> Run.
--
-- Security model
--   * The browser only ever holds the public publishable/anon key.
--   * Anyone may READ tournament snapshots, the tournament directory and dart logs.
--   * Nobody may WRITE tables directly: every write goes through SECURITY DEFINER
--     RPCs that require a session token.
--   * ONE host (admin) account for the whole app, claimed once in /#/admin.
--     Host sessions may manage every tournament.
--   * Each tournament has its own 4-digit Scorer PIN. Rotating it bumps
--     pin_version and revokes all scorer sessions of that tournament.
--   * Credentials are bcrypt-hashed (pgcrypto) in tables the anon role cannot read.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables
create table if not exists public.tournaments (
  id               text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  name             text        not null default 'Tournament',
  archived         boolean     not null default false,
  state            jsonb       not null,
  version          bigint      not null default 1,
  updated_at_ms    bigint      not null default (extract(epoch from now()) * 1000)::bigint,
  origin_client_id text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
-- v1 -> v2 upgrade
alter table public.tournaments add column if not exists name text not null default 'Tournament';
alter table public.tournaments add column if not exists archived boolean not null default false;

-- Tiny row mirrored on every save; clients subscribe via postgres_changes as a catch-up signal.
create table if not exists public.tournament_heads (
  id               text primary key references public.tournaments(id) on delete cascade,
  version          bigint not null,
  updated_at_ms    bigint not null,
  origin_client_id text
);

-- Single-row app settings: which tournament every stage / scorer / guest device follows.
create table if not exists public.app_settings (
  id                   boolean primary key default true check (id),
  active_tournament_id text references public.tournaments(id) on delete set null,
  updated_at           timestamptz not null default now()
);
insert into public.app_settings (id) values (true) on conflict (id) do nothing;

-- Single-row host account.
create table if not exists public.app_host (
  id            boolean primary key default true check (id),
  username      text not null,
  password_hash text not null,
  created_at    timestamptz not null default now()
);

-- v3: optional 6-digit Admin PIN (quick host login on the scorer tablet) with lockout.
alter table public.app_host add column if not exists admin_pin_hash   text;
alter table public.app_host add column if not exists pin_failures     integer not null default 0;
alter table public.app_host add column if not exists pin_locked_until timestamptz;

create table if not exists public.tournament_secrets (
  tournament_id   text primary key references public.tournaments(id) on delete cascade,
  scorer_pin_hash text not null,
  pin_version     integer not null default 1
);
-- v1 -> v2 upgrade: per-tournament admin credentials replaced by the host account
alter table public.tournament_secrets drop column if exists admin_username;
alter table public.tournament_secrets drop column if exists admin_password_hash;

create table if not exists public.tournament_sessions (
  token         uuid primary key default gen_random_uuid(),
  tournament_id text references public.tournaments(id) on delete cascade, -- null for host sessions
  role          text not null check (role in ('admin', 'scorer')),
  pin_version   integer,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '24 hours'
);
alter table public.tournament_sessions alter column tournament_id drop not null;
-- Host sessions opened with the Admin PIN (revoked when the PIN changes).
alter table public.tournament_sessions add column if not exists via_pin boolean not null default false;
create index if not exists tournament_sessions_tournament_idx on public.tournament_sessions (tournament_id);

create table if not exists public.dart_throws (
  tournament_id text   not null references public.tournaments(id) on delete cascade,
  id            text   not null,
  match_id      text   not null,
  thrown_at_ms  bigint not null,
  payload       jsonb  not null,
  created_at    timestamptz not null default now(),
  primary key (tournament_id, id)
);
create index if not exists dart_throws_match_idx on public.dart_throws (tournament_id, match_id);

-- ---------------------------------------------------------------- row level security
alter table public.tournaments         enable row level security;
alter table public.tournament_heads    enable row level security;
alter table public.app_settings        enable row level security;
alter table public.app_host            enable row level security;
alter table public.tournament_secrets  enable row level security;
alter table public.tournament_sessions enable row level security;
alter table public.dart_throws         enable row level security;

drop policy if exists "public read tournaments" on public.tournaments;
create policy "public read tournaments" on public.tournaments for select to anon, authenticated using (true);

drop policy if exists "public read heads" on public.tournament_heads;
create policy "public read heads" on public.tournament_heads for select to anon, authenticated using (true);

drop policy if exists "public read app settings" on public.app_settings;
create policy "public read app settings" on public.app_settings for select to anon, authenticated using (true);

drop policy if exists "public read throws" on public.dart_throws;
create policy "public read throws" on public.dart_throws for select to anon, authenticated using (true);

-- host, secrets & sessions: RLS on with NO policies => invisible to anon/authenticated.
revoke all on public.app_host            from anon, authenticated;
revoke all on public.tournament_secrets  from anon, authenticated;
revoke all on public.tournament_sessions from anon, authenticated;
revoke insert, update, delete on public.tournaments, public.tournament_heads, public.app_settings, public.dart_throws
  from anon, authenticated;
grant select on public.tournaments, public.tournament_heads, public.app_settings, public.dart_throws to anon, authenticated;

-- ---------------------------------------------------------------- realtime publication
do $$
declare
  t text;
begin
  foreach t in array array['tournament_heads', 'app_settings'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------- drop v1 functions
drop function if exists public.create_tournament(text, text, text, text, jsonb, text);
drop function if exists public.admin_login(text, text, text);
drop function if exists public.update_admin_credentials(text, text, text, text);

-- ---------------------------------------------------------------- helpers
-- Valid, unexpired host session (or null).
create or replace function public._host_session(p_token text)
returns public.tournament_sessions
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.tournament_sessions;
begin
  begin
    select * into s from public.tournament_sessions
     where token = p_token::uuid and role = 'admin' and expires_at > now();
  exception when invalid_text_representation then
    return null;
  end;
  if s.token is null then
    return null;
  end if;
  return s;
end $$;

-- Session allowed to write tournament p_id: any host session, or a scorer session of
-- that tournament whose pin_version is current (=> instant kickout after rotation).
create or replace function public._session_for(p_token text, p_id text)
returns public.tournament_sessions
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.tournament_sessions;
  current_pin integer;
begin
  begin
    select * into s from public.tournament_sessions where token = p_token::uuid and expires_at > now();
  exception when invalid_text_representation then
    return null;
  end;
  if s.token is null then
    return null;
  end if;
  if s.role = 'admin' then
    return s;
  end if;
  if s.tournament_id is distinct from p_id then
    return null;
  end if;
  select pin_version into current_pin from public.tournament_secrets where tournament_id = p_id;
  if current_pin is distinct from s.pin_version then
    return null;
  end if;
  return s;
end $$;

-- ---------------------------------------------------------------- host account RPCs
create or replace function public.host_status()
returns jsonb
language sql
security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'claimed', exists (select 1 from public.app_host),
    'adminPinEnabled', exists (select 1 from public.app_host where admin_pin_hash is not null)
  );
$$;

-- First visitor of /#/admin claims the host account. Returns a host session token.
create or replace function public.claim_host(p_username text, p_password text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  tok uuid;
begin
  if exists (select 1 from public.app_host) then
    raise exception 'host_already_claimed' using errcode = 'P0001';
  end if;
  if coalesce(length(trim(p_username)), 0) < 3 then
    raise exception 'invalid_username' using errcode = 'P0001';
  end if;
  if coalesce(length(p_password), 0) < 6 then
    raise exception 'weak_password' using errcode = 'P0001';
  end if;
  insert into public.app_host (id, username, password_hash)
  values (true, trim(p_username), crypt(p_password, gen_salt('bf', 10)));
  insert into public.tournament_sessions (role) values ('admin') returning token into tok;
  return tok::text;
end $$;

create or replace function public.host_login(p_username text, p_password text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  h public.app_host;
  tok uuid;
begin
  select * into h from public.app_host where id;
  if h.username is null
     or lower(h.username) <> lower(trim(p_username))
     or h.password_hash <> crypt(p_password, h.password_hash) then
    perform pg_sleep(0.6); -- slow down brute force
    raise exception 'invalid_credentials' using errcode = 'P0001';
  end if;
  delete from public.tournament_sessions where expires_at <= now();
  insert into public.tournament_sessions (role) values ('admin') returning token into tok;
  return tok::text;
end $$;

create or replace function public.update_host_credentials(p_token text, p_username text, p_password text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  if coalesce(length(trim(p_username)), 0) < 3 or coalesce(length(p_password), 0) < 6 then
    raise exception 'invalid_credentials_format' using errcode = 'P0001';
  end if;
  update public.app_host set username = trim(p_username), password_hash = crypt(p_password, gen_salt('bf', 10)) where id;
  delete from public.tournament_sessions where role = 'admin' and token <> p_token::uuid;
  return true;
end $$;

-- Un-claim the host account (keeps tournaments). Lets the next /#/admin visitor claim it again.
create or replace function public.release_host(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  delete from public.app_host where id; -- WHERE required by Supabase safeupdate
  delete from public.tournament_sessions where role = 'admin';
  return true;
end $$;

-- End a session (Lock Session button).
create or replace function public.logout(p_token text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.tournament_sessions where token::text = p_token;
  return true;
end $$;

-- Host only: set (6 digits) or clear (null / '') the Admin PIN. Revokes PIN-opened sessions.
create or replace function public.set_admin_pin(p_token text, p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  if coalesce(p_pin, '') = '' then
    update public.app_host set admin_pin_hash = null, pin_failures = 0, pin_locked_until = null where id;
  elsif p_pin !~ '^[0-9]{6}$' then
    raise exception 'invalid_pin_format' using errcode = 'P0001';
  else
    update public.app_host set admin_pin_hash = crypt(p_pin, gen_salt('bf', 10)), pin_failures = 0, pin_locked_until = null where id;
  end if;
  delete from public.tournament_sessions where via_pin;
  return true;
end $$;

-- Quick host login with the Admin PIN. Returns {token} or {error} instead of raising, so the
-- failure counter survives: 5 wrong PINs lock the PIN for 10 minutes. Sessions last 4 hours.
create or replace function public.host_pin_login(p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  h public.app_host;
  tok uuid;
begin
  select * into h from public.app_host where id;
  if h.admin_pin_hash is null then
    return jsonb_build_object('error', 'invalid_admin_pin');
  end if;
  if h.pin_locked_until is not null and h.pin_locked_until > now() then
    return jsonb_build_object('error', 'pin_locked');
  end if;
  if h.pin_locked_until is not null then
    -- lock expired: start counting again
    update public.app_host set pin_failures = 0, pin_locked_until = null where id;
    h.pin_failures := 0;
  end if;
  if h.admin_pin_hash <> crypt(coalesce(p_pin, ''), h.admin_pin_hash) then
    update public.app_host
       set pin_failures = pin_failures + 1,
           pin_locked_until = case when pin_failures + 1 >= 5 then now() + interval '10 minutes' else null end
     where id;
    perform pg_sleep(0.6);
    return jsonb_build_object('error', case when h.pin_failures + 1 >= 5 then 'pin_locked' else 'invalid_admin_pin' end);
  end if;
  update public.app_host set pin_failures = 0, pin_locked_until = null where id;
  delete from public.tournament_sessions where expires_at <= now();
  insert into public.tournament_sessions (role, via_pin, expires_at) values ('admin', true, now() + interval '4 hours') returning token into tok;
  return jsonb_build_object('token', tok::text);
end $$;

-- ---------------------------------------------------------------- tournament RPCs
create or replace function public.create_tournament(
  p_token text, p_id text, p_name text, p_scorer_pin text, p_state jsonb, p_client_id text default null
) returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.tournaments where id = p_id) then
    raise exception 'tournament_exists' using errcode = 'P0001';
  end if;
  if p_scorer_pin !~ '^[0-9]{4}$' then
    raise exception 'invalid_pin' using errcode = 'P0001';
  end if;
  insert into public.tournaments (id, name, state, version, updated_at_ms, origin_client_id)
  values (p_id, coalesce(nullif(trim(p_name), ''), 'Tournament'), p_state, 1, now_ms, p_client_id);
  insert into public.tournament_heads (id, version, updated_at_ms, origin_client_id)
  values (p_id, 1, now_ms, p_client_id);
  insert into public.tournament_secrets (tournament_id, scorer_pin_hash, pin_version)
  values (p_id, crypt(p_scorer_pin, gen_salt('bf', 8)), 1);
  return true;
end $$;

create or replace function public.update_tournament_meta(p_token text, p_id text, p_name text, p_archived boolean)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  update public.tournaments
     set name = coalesce(nullif(trim(p_name), ''), name),
         archived = coalesce(p_archived, archived),
         updated_at = now()
   where id = p_id;
  if p_archived then
    update public.app_settings set active_tournament_id = null, updated_at = now()
     where id and active_tournament_id = p_id;
  end if;
  return true;
end $$;

-- Choose which tournament every stage / scorer / guest device follows (null = none).
create or replace function public.set_active_tournament(p_token text, p_id text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  if p_id is not null and not exists (select 1 from public.tournaments where id = p_id) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  update public.app_settings set active_tournament_id = p_id, updated_at = now() where id;
  if p_id is not null then
    update public.tournaments set archived = false where id = p_id;
  end if;
  return true;
end $$;

-- Wipe a tournament completely (state, logs, PIN, sessions).
create or replace function public.delete_tournament(p_token text, p_id text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  delete from public.tournaments where id = p_id;
  return true;
end $$;

-- Scorer login with the tournament's 4-digit PIN: returns { token, pinVersion } or raises 'invalid_pin'.
create or replace function public.scorer_login(p_id text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  sec public.tournament_secrets;
  tok uuid;
begin
  select * into sec from public.tournament_secrets where tournament_id = p_id;
  if sec.tournament_id is null or sec.scorer_pin_hash <> crypt(p_pin, sec.scorer_pin_hash) then
    perform pg_sleep(0.6);
    raise exception 'invalid_pin' using errcode = 'P0001';
  end if;
  insert into public.tournament_sessions (tournament_id, role, pin_version)
  values (p_id, 'scorer', sec.pin_version) returning token into tok;
  return jsonb_build_object('token', tok::text, 'pinVersion', sec.pin_version);
end $$;

-- Check a stored session (e.g. after refresh). Returns { valid, role, pinVersion }.
create or replace function public.validate_session(p_token text, p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.tournament_sessions;
begin
  if p_id is null then
    s := public._host_session(p_token);
  else
    s := public._session_for(p_token, p_id);
  end if;
  if s.token is null then
    return jsonb_build_object('valid', false);
  end if;
  return jsonb_build_object('valid', true, 'role', s.role, 'pinVersion', s.pin_version);
end $$;

-- Host only: set a new Scorer PIN, bump pin_version, revoke that tournament's scorer sessions.
create or replace function public.rotate_scorer_pin(p_token text, p_id text, p_new_pin text)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  new_version integer;
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  if p_new_pin !~ '^[0-9]{4}$' then
    raise exception 'invalid_pin' using errcode = 'P0001';
  end if;
  update public.tournament_secrets
     set scorer_pin_hash = crypt(p_new_pin, gen_salt('bf', 8)), pin_version = pin_version + 1
   where tournament_id = p_id
  returning pin_version into new_version;
  if new_version is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  delete from public.tournament_sessions where tournament_id = p_id and role = 'scorer';
  return new_version;
end $$;

-- Host/scorer: persist a full snapshot if strictly newer. Returns { ok, version, reason? }.
create or replace function public.save_tournament_state(
  p_token text, p_id text, p_state jsonb, p_version bigint, p_updated_at_ms bigint, p_client_id text
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s public.tournament_sessions;
  current_version bigint;
begin
  s := public._session_for(p_token, p_id);
  if s.token is null then
    return jsonb_build_object('ok', false, 'reason', 'unauthorized');
  end if;

  select version into current_version from public.tournaments where id = p_id for update;
  if current_version is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if p_version <= current_version then
    return jsonb_build_object('ok', false, 'reason', 'stale_version', 'version', current_version);
  end if;

  update public.tournaments
     set state = p_state, version = p_version, updated_at_ms = p_updated_at_ms,
         origin_client_id = p_client_id, updated_at = now(),
         name = coalesce(nullif(trim(p_state #>> '{meta,name}'), ''), name)
   where id = p_id;
  update public.tournament_heads
     set version = p_version, updated_at_ms = p_updated_at_ms, origin_client_id = p_client_id
   where id = p_id;
  return jsonb_build_object('ok', true, 'version', p_version);
end $$;

-- Host/scorer: upsert dart throw log rows (array of DartThrow JSON objects).
create or replace function public.append_dart_throws(p_token text, p_id text, p_throws jsonb)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  n integer;
begin
  if (public._session_for(p_token, p_id)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  insert into public.dart_throws (tournament_id, id, match_id, thrown_at_ms, payload)
  select p_id, t->>'id', t->>'matchId', coalesce((t->>'timestamp')::bigint, 0), t
    from jsonb_array_elements(p_throws) as t
   where t ? 'id' and t ? 'matchId'
  on conflict (tournament_id, id) do update
    set payload = excluded.payload, match_id = excluded.match_id, thrown_at_ms = excluded.thrown_at_ms;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- player / team library (host only)
create table if not exists public.library (
  id         text primary key check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  data       jsonb       not null,
  updated_at timestamptz not null default now()
);
-- RLS with no policies + no grants: names and photos are only reachable through the RPCs below.
alter table public.library enable row level security;
revoke all on public.library from anon, authenticated;

create or replace function public.library_list(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  return coalesce((select jsonb_agg(data order by data->>'name') from public.library), '[]'::jsonb);
end $$;

create or replace function public.library_put(p_token text, p_items jsonb)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  insert into public.library (id, data)
  select i->>'id', i from jsonb_array_elements(p_items) as i where i ? 'id'
  on conflict (id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;

create or replace function public.library_delete(p_token text, p_id text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._host_session(p_token)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  delete from public.library where id = p_id;
  return true;
end $$;

grant execute on function public.library_list(text)         to anon, authenticated;
grant execute on function public.library_put(text, jsonb)   to anon, authenticated;
grant execute on function public.library_delete(text, text) to anon, authenticated;

-- ---------------------------------------------------------------- highlights shared with guests
-- The videos are files in the public Storage bucket "highlights"; this table says which exist and until when.
-- A file can only be uploaded for a row a scorer or the host just made, and only be deleted once its row is over.
create table if not exists public.highlights (
  path          text primary key check (path ~ '^[0-9a-f-]{36}\.mp4$'),
  tournament_id text not null,
  title         text not null,
  info          jsonb,
  taken_at      timestamptz not null,
  ready         boolean not null default false,
  expires_at    timestamptz            -- null = until removed by hand
);
-- RLS with no policies + no grants: only reachable through the RPCs below.
alter table public.highlights enable row level security;
revoke all on public.highlights from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('highlights', 'highlights', true, 26214400, array['video/mp4'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 'gone' (expired, removed, or its tournament was deleted), 'upload' (waiting for its file) or 'shown'.
create or replace function public.highlight_state(p_path text)
returns text
language sql
stable
security definer
set search_path = public, extensions
as $$
  select case
    when h.expires_at <= now() or not exists (select 1 from public.tournaments t where t.id = h.tournament_id) then 'gone'
    when h.ready then 'shown'
    else 'upload' end
  from public.highlights h where h.path = p_path;
$$;

drop policy if exists "highlights upload" on storage.objects;
create policy "highlights upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'highlights' and public.highlight_state(name) = 'upload');
-- Anyone may clear away what is over: no server job is needed, the next visitor does it.
drop policy if exists "highlights see gone" on storage.objects;
create policy "highlights see gone" on storage.objects for select to anon, authenticated
  using (bucket_id = 'highlights' and public.highlight_state(name) = 'gone');
drop policy if exists "highlights delete gone" on storage.objects;
create policy "highlights delete gone" on storage.objects for delete to anon, authenticated
  using (bucket_id = 'highlights' and public.highlight_state(name) = 'gone');

-- Public: a tournament's clips, newest first, and the files (of any tournament) that are due for deletion.
create or replace function public.list_highlights(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  delete from public.highlights h
   where public.highlight_state(h.path) = 'gone'
     and not exists (select 1 from storage.objects o where o.bucket_id = 'highlights' and o.name = h.path);
  return jsonb_build_object(
    'clips', coalesce((select jsonb_agg(jsonb_build_object('path', h.path, 'title', h.title, 'info', h.info,
        'at', floor(extract(epoch from h.taken_at) * 1000), 'expires', floor(extract(epoch from h.expires_at) * 1000)) order by h.taken_at desc)
      from public.highlights h where h.tournament_id = p_id and public.highlight_state(h.path) = 'shown'), '[]'::jsonb),
    'gone', coalesce((select jsonb_agg(g.path) from (
      select h.path from public.highlights h where public.highlight_state(h.path) = 'gone' limit 100) g), '[]'::jsonb));
end $$;

-- Host/scorer: announce a clip. Its file has to arrive within 15 minutes.
create or replace function public.share_highlight(p_token text, p_id text, p_path text, p_title text, p_info jsonb, p_at bigint)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._session_for(p_token, p_id)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  if length(p_info::text) > 2000 then
    raise exception 'info_too_long' using errcode = 'P0001';
  end if;
  insert into public.highlights (path, tournament_id, title, info, taken_at, expires_at)
  values (p_path, p_id, left(p_title, 200), p_info, to_timestamp(p_at / 1000.0), now() + interval '15 minutes')
  on conflict (path) do update set ready = false, title = excluded.title, info = excluded.info, expires_at = excluded.expires_at
    where highlights.tournament_id = p_id;
  if not found then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  return true;
end $$;

-- Host/scorer: the file is there, show it for 14 days.
create or replace function public.publish_highlight(p_token text, p_id text, p_path text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._session_for(p_token, p_id)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  update public.highlights set ready = true, expires_at = now() + interval '14 days'
   where path = p_path and tournament_id = p_id and public.highlight_state(path) = 'upload';
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  return true;
end $$;

-- Host/scorer: keep one clip (or all of the tournament: p_path null) for p_days from now. Null = until removed, 0 = remove.
create or replace function public.keep_highlights(p_token text, p_id text, p_path text, p_days integer)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (public._session_for(p_token, p_id)).token is null then
    raise exception 'unauthorized' using errcode = 'P0001';
  end if;
  update public.highlights set expires_at = case when p_days is null then null else now() + make_interval(days => greatest(0, least(p_days, 3650))) end
   where tournament_id = p_id and (p_path is null or path = p_path) and public.highlight_state(path) = 'shown';
  return true;
end $$;

grant execute on function public.highlight_state(text)                                      to anon, authenticated;
grant execute on function public.list_highlights(text)                                      to anon, authenticated;
grant execute on function public.share_highlight(text, text, text, text, jsonb, bigint)     to anon, authenticated;
grant execute on function public.publish_highlight(text, text, text)                        to anon, authenticated;
grant execute on function public.keep_highlights(text, text, text, integer)                 to anon, authenticated;

-- ---------------------------------------------------------------- function grants
revoke all on function public._host_session(text)        from public, anon, authenticated;
revoke all on function public._session_for(text, text)   from public, anon, authenticated;
grant execute on function public.host_status()                                         to anon, authenticated;
grant execute on function public.claim_host(text, text)                                to anon, authenticated;
grant execute on function public.host_login(text, text)                                to anon, authenticated;
grant execute on function public.update_host_credentials(text, text, text)             to anon, authenticated;
grant execute on function public.release_host(text)                                    to anon, authenticated;
grant execute on function public.logout(text)                                          to anon, authenticated;
grant execute on function public.set_admin_pin(text, text)                             to anon, authenticated;
grant execute on function public.host_pin_login(text)                                  to anon, authenticated;
grant execute on function public.create_tournament(text, text, text, text, jsonb, text) to anon, authenticated;
grant execute on function public.update_tournament_meta(text, text, text, boolean)     to anon, authenticated;
grant execute on function public.set_active_tournament(text, text)                     to anon, authenticated;
grant execute on function public.delete_tournament(text, text)                         to anon, authenticated;
grant execute on function public.scorer_login(text, text)                              to anon, authenticated;
grant execute on function public.validate_session(text, text)                          to anon, authenticated;
grant execute on function public.rotate_scorer_pin(text, text, text)                   to anon, authenticated;
grant execute on function public.save_tournament_state(text, text, jsonb, bigint, bigint, text) to anon, authenticated;
grant execute on function public.append_dart_throws(text, text, jsonb)                 to anon, authenticated;
