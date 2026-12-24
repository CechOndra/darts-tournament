import type { SupabaseClient } from '@supabase/supabase-js';
import type { LibraryItem } from '../../engine/library.ts';
import { getSupabaseClient } from '../supabase/client.ts';
import type { Unsubscribe } from '../transport/types.ts';
import { ControlError, toControlError, type ControlApi, type HighlightApi, type SharedClip, type MatchMetaPatch, type CreateTournamentInput, type SessionInfo, type TournamentSummary } from './types.ts';

interface TournamentListRow {
  id: string;
  name: string;
  archived: boolean;
  is_test: boolean | null;
  kind: string | null;
  trashed_at: number | null;
  ranked: boolean | null;
  created_at: string;
  updated_at: string;
}

export class SupabaseControlApi implements ControlApi {
  readonly mode = 'supabase' as const;
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = getSupabaseClient(url, anonKey);
  }

  private async rpc<T>(fn: string, params: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await this.client.rpc(fn, params);
    if (error) throw toControlError(error);
    return data as T;
  }

  readonly highlights: HighlightApi = {
    list: async (tournamentId) => {
      const { clips, gone } = await this.rpc<{ clips: SharedClip[]; gone: string[] }>('list_highlights', { p_id: tournamentId });
      const files = this.client.storage.from('highlights');
      // Expired files cannot delete themselves: whoever looks next clears them away.
      if (gone.length) await files.remove(gone);
      return clips.map((c) => ({ ...c, url: files.getPublicUrl(c.path).data.publicUrl }));
    },
    share: async (token, tournamentId, { path, title, at, info }, video) => {
      await this.rpc('share_highlight', { p_token: token, p_id: tournamentId, p_path: path, p_title: title, p_info: info, p_at: at });
      const { error } = await this.client.storage.from('highlights').upload(path, video, { contentType: 'video/mp4', cacheControl: '3600' });
      // Already there from an attempt that broke off after the upload: the same clip.
      if (error && !/already exists/i.test(error.message)) throw toControlError(error);
      await this.rpc('publish_highlight', { p_token: token, p_id: tournamentId, p_path: path });
    },
    keep: async (token, tournamentId, path, days) => {
      await this.rpc('keep_highlights', { p_token: token, p_id: tournamentId, p_path: path, p_days: days });
    },
  };

  hostStatus() {
    return this.rpc<{ claimed: boolean; adminPinEnabled?: boolean }>('host_status');
  }
  async setAdminPin(token: string, pin: string | null) {
    await this.rpc('set_admin_pin', { p_token: token, p_pin: pin ?? '' });
  }
  async hostPinLogin(pin: string) {
    const r = await this.rpc<{ token?: string; error?: string }>('host_pin_login', { p_pin: pin });
    if (!r?.token) throw new ControlError(r?.error ?? 'invalid_admin_pin');
    return r.token;
  }
  claimHost(username: string, password: string) {
    return this.rpc<string>('claim_host', { p_username: username, p_password: password });
  }
  hostLogin(username: string, password: string) {
    return this.rpc<string>('host_login', { p_username: username, p_password: password });
  }
  async updateHostCredentials(token: string, username: string, password: string) {
    await this.rpc('update_host_credentials', { p_token: token, p_username: username, p_password: password });
  }
  async logout(token: string) {
    await this.rpc('logout', { p_token: token });
  }
  validateSession(token: string, tournamentId: string | null) {
    return this.rpc<SessionInfo>('validate_session', { p_token: token, p_id: tournamentId });
  }

  async listTournaments(): Promise<TournamentSummary[]> {
    const { data, error } = await this.client
      .from('tournaments')
      .select('id, name, archived, created_at, updated_at, is_test:state->meta->isTest, kind:state->meta->kind, ranked:state->meta->ranked, trashed_at:state->meta->trashedAt')
      .order('updated_at', { ascending: false });
    if (error) throw toControlError(error);
    return (data as TournamentListRow[]).map((r) => ({
      id: r.id,
      name: r.name,
      archived: r.archived,
      isTest: !!r.is_test,
      isMatch: r.kind === 'MATCH' || r.kind === 'FFA',
      isFfa: r.kind === 'FFA',
      ranked: !!r.ranked,
      trashedAt: r.trashed_at ?? undefined,
      createdAt: Date.parse(r.created_at),
      updatedAt: Date.parse(r.updated_at),
    }));
  }

  async getTournamentState(id: string): Promise<unknown> {
    const { data, error } = await this.client.from('tournaments').select('state').eq('id', id).maybeSingle();
    if (error) throw toControlError(error);
    return data?.state ?? null;
  }

  async getActiveTournamentId(): Promise<string | null> {
    const { data, error } = await this.client.from('app_settings').select('active_tournament_id').maybeSingle();
    if (error) throw toControlError(error);
    return (data?.active_tournament_id as string | null | undefined) ?? null;
  }

  subscribeActiveTournament(cb: (id: string | null) => void): Unsubscribe {
    const channel = this.client
      .channel(`app-settings-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, (change) => {
        const row = change.new as { active_tournament_id?: string | null };
        if (row && 'active_tournament_id' in row) cb(row.active_tournament_id ?? null);
      })
      .subscribe((status) => {
        // Re-sync after (re)connect in case we missed an update while offline.
        if (status === 'SUBSCRIBED') void this.getActiveTournamentId().then(cb, () => undefined);
      });
    return () => void this.client.removeChannel(channel);
  }

  async createTournament(token: string, input: CreateTournamentInput) {
    await this.rpc('create_tournament', {
      p_token: token,
      p_id: input.id,
      p_name: input.name,
      p_scorer_pin: input.scorerPin,
      p_state: input.state,
      p_client_id: input.clientId,
    });
  }
  // Stored inside the match itself and saved like any other change, so no database update is needed.
  async setMatchMeta(token: string, id: string, patch: MatchMetaPatch) {
    const { data, error } = await this.client.from('tournaments').select('state, version').eq('id', id).single();
    if (error) throw toControlError(error);
    const state = data.state as { meta: object };
    const saved = await this.rpc<{ ok: boolean; reason?: string }>('save_tournament_state', {
      p_token: token,
      p_id: id,
      p_state: { ...state, meta: { ...state.meta, ...patch } },
      p_version: Number(data.version) + 1,
      p_updated_at_ms: Date.now(),
      p_client_id: 'admin-list',
    });
    if (!saved.ok) throw new Error(saved.reason === 'unauthorized' ? 'unauthorized' : 'The match changed meanwhile. Try again.');
  }

  async updateTournamentMeta(token: string, id: string, patch: { name?: string; archived?: boolean }) {
    await this.rpc('update_tournament_meta', {
      p_token: token,
      p_id: id,
      p_name: patch.name ?? null,
      p_archived: patch.archived ?? null,
    });
  }
  async setActiveTournament(token: string, id: string | null) {
    await this.rpc('set_active_tournament', { p_token: token, p_id: id });
  }
  async deleteTournament(token: string, id: string) {
    await this.rpc('delete_tournament', { p_token: token, p_id: id });
  }

  async listLibrary(token: string) {
    return (await this.rpc<LibraryItem[] | null>('library_list', { p_token: token })) ?? [];
  }
  async saveLibrary(token: string, items: LibraryItem[]) {
    await this.rpc('library_put', { p_token: token, p_items: items });
  }
  async deleteLibraryItem(token: string, id: string) {
    await this.rpc('library_delete', { p_token: token, p_id: id });
  }

  scorerLogin(tournamentId: string, pin: string) {
    return this.rpc<{ token: string; pinVersion: number }>('scorer_login', { p_id: tournamentId, p_pin: pin });
  }
  rotateScorerPin(token: string, tournamentId: string, newPin: string) {
    return this.rpc<number>('rotate_scorer_pin', { p_token: token, p_id: tournamentId, p_new_pin: newPin });
  }
}
