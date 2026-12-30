# Project notes: Darts Tournament Live

Handover notes for continuing this project on another machine or in a new Claude session.
Read this first, then `SPEC.md` (the original specification). Last updated 2026-11-23.

## Status

- Milestones 1-5 of `SPEC.md` are done and deployed. Milestone 6: theme presets done;
  **dartboard projection mapping (`/#/board-map`) is deliberately postponed** until the
  owner has a projector to calibrate with.
- Lots of extra features came from the owner's feedback after test nights (listed below).
- Next step planned: a real test night on all devices (tablet, PC stage, phones over Supabase),
  then one batch of fixes from the owner's notes.

## Links

- Live site: https://cechondra.github.io/darts-tournament/ (guest), `#/stage`, `#/scorer`,
  `#/admin`, `#/print-cards`, `#/board-map` (placeholder).
- Repo: https://github.com/CechOndra/darts-tournament (public; GitHub Pages deploys from `main`).
- Restore point: git tag **`look-v1`** = the approved look before theme presets.

## Run, test, deploy

- `npm install`, then `npm run dev` (local), `npm test` (Vitest, ~90 tests), `npm run build`.
- `.env.local` (not in git) holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Without it
  the app falls back to a same-browser "loopback" mode (good for testing; data in localStorage).
  `VITE_TRANSPORT_MODE=loopback npx vite` forces loopback for browser tests.
- Deploy = push to `main`. GitHub Actions (`.github/workflows/deploy.yml`): `npm ci`, tests, build
  with repo secrets, publish to Pages. Verify the run without `gh` CLI:
  `curl -s "https://api.github.com/repos/CechOndra/darts-tournament/actions/runs?per_page=1"`.
- Every build writes `version.json`; open screens show "new version, tap to reload" within a
  minute. All devices should run the same version (old cached tablets broke the next-leg hold once).
- **Gotcha:** `npm install <pkg>` on Windows strips the `@emnapi/*` optional entries from
  `package-lock.json` and CI `npm ci` then fails in seconds. After adding a dependency, diff the
  lockfile and restore those entries (or verify with `npm ci` in a temp copy).

## Supabase

- `supabase/schema.sql` is idempotent: re-run the whole file in Supabase Dashboard, SQL Editor,
  New query, paste, Run. It was last extended for the **Admin PIN** (columns on `app_host`,
  `via_pin` on sessions, RPCs `set_admin_pin`, `host_pin_login`). If the owner has not re-run it
  yet, the Admin PIN fails but everything else works.
- Security model: browser holds only the publishable key; all writes go through SECURITY DEFINER
  RPCs with session tokens. One host account; per-tournament 4-digit scorer PIN with
  `pin_version` kickout; optional 6-digit Admin PIN (5 tries, 10 min lock, 4 h sessions).
  pg-safeupdate is on: every DELETE needs a WHERE.
- `npm run verify:supabase` exercises the RPCs.

## Architecture (rules from SPEC section 0, keep them)

- React 19 + TS + Vite (base `./`, HashRouter) + Tailwind v4. Routes are lazy-loaded.
- **Logic only in `src/engine` (pure) and `src/services`**; pages/components are presentational.
- **All colors are tokens in `src/index.css`**; themes are `html[data-theme=...]` token blocks.
- No emojis anywhere. Icons: `lucide-react`.
- State is event-sourced: matches are replayed from `state.throws`; card effects come from
  `state.cards.plays` via `cardEffects.ts`. Undo is strict last-in-first-out across darts and card
  plays. Random choices (draws, Random Power) carry their roll in the action so devices agree.
- Sync: pluggable transport (`SupabaseTransport`, `LocalSocketTransport` + `server/index.js` LAN
  relay, `LoopbackTransport`), delta actions with version gating and snapshot persistence.
- State schema **v6** (`STATE_SCHEMA_VERSION` in `src/engine/state.ts`) with migrations from v2.
  Newer optional fields are read with defaults instead of bumping the version.

## Decisions made with the owner

- Multiple tournaments; one is "live" and stage/scorer/guests follow it (`?t=<id>` pins one).
- Matches freeze the rules they started with; rule changes apply from the next match and never
  rescore finished matches.
- Format/rules, card settings, scorer-tablet settings and FUT stats are edited as drafts with a
  "Review & apply" popup (live-match warning). Visibility / Live Switches apply instantly.
- Double-Edged Sword: a boosted dart that would finish busts (admin toggle can allow it).
- All or Nothing bonus is skipped if it would leave an unfinishable score.
- FIRST_THROW counts toward the per-match card limit, not the per-leg limit.
- One card per targeted visit (mulligans exempt). Played cards go back to the pool.
- Per-card organizer config: on/off, rarity (re-tier), pool, copies or odds, playoffs on/off,
  playoff odds. Printed deck vs unlimited fixed odds.
- Scorer tablet: player order swap is free; admin-only actions (pause, restart, start over) ask
  for the Admin PIN once per action and keep no admin session. "Call admin" banner + ring.
- BO3+: after each leg the tablet must press "Start Leg N"; the stage holds the finished leg.
  After the match-winning dart the stage holds the final leg 12 s, then the summary.
- Pausing a match keeps darts and cards and moves it behind the next match; restarting returns
  played cards to the hands.
- Default keypad: singles / doubles / triples rows (4 layouts, per-tablet override, practice mode).
- Scorer duty rules: loser (default) / winner / team on deck / admin; admin override wins.
- Ultimate Team: one spot per card stat in the order of the 6 card stats, best remaining player.
- Theme presets: Classic (default, unchanged), Pub, TV Broadcast, Daylight, High Contrast, Pop
  (owner's reference look), plus optional main color. Theme block sits at the bottom of Settings.
- Projection mapping postponed (needs a projector to calibrate).

## Feature map (where to look)

- Engine: `match.ts` (replay), `matchReducer.ts` (match flow incl. pause/next leg/order swap),
  `cards*.ts` (Power Cards), `stats.ts` / `awards.ts` (FUT, awards, Ultimate Team), `pace.ts`
  (ETAs), `memes.ts`, `caller.ts` (score caller lines), `soundboard.ts`, `themes.ts`.
- Admin tabs (`src/pages/admin/`): Live (switches, screens + QR, player order, live ops, admin
  PIN, schedule), Results & Standings, Teams, Power Cards, Awards & FUT, Settings.
- Stage extras: `src/pages/stage/` (card animations, memes, score caller, QR, award spotlight).
- Drop-in folders (public, all files downloadable from the site): `public/memes/` (9 placeholder
  .svg; same-name png/jpg/gif/webp replaces; optional mp3), `public/sounds/` (crowd mp3s),
  `public/custom-cards/` (Canva FUT frames and card faces), `public/audio/game-win.mp3`.

- Player / team library: `src/engine/library.ts`, host-only RPCs `library_list/put/delete` (table `public.library`, needs `supabase/schema.sql` re-run). Admin tournament list manages it, Teams has "Save roster to library", the create wizard seats players by hand or by random draw. Tournaments get a copy; editing the library does not change them.

## Open follow-ups (owner flagged, not urgent)

- Shot Clock card needs a remake.
- FUT cards "not perfect yet" (owner likes them; details to come).
- Owner will supply meme images, crowd-sound mp3s, Canva designs, photos and logos.
- Visual tweaks per theme after seeing them on the projector.
- Projection mapping (`/#/board-map`) when a projector is available.

## Working style the owner likes

- Give click-by-click steps for dashboards (Supabase, GitHub): exact buttons and fields.
- Build and tests must pass before every commit; commit and push each finished change; then
  confirm the deploy run is green before saying it is live.
- Test UI changes in a browser at: admin desktop, scorer 1280x720, stage 1920x1080,
  guest 393x852; no console errors, no horizontal overflow.
- End a milestone with an "ACTION NEEDED FROM USER" block when something is required of them.
- Ask before risky or destructive changes; settings that affect a live match need confirmation.

## Sounds: how files map to actions
Files in `public/` are published (public download). `music-IDEAS/` is local-only (git-ignored): subfolders callouts/, memes/, win-songs/, walkouts/, anthems/. To use a song, copy it into `public/` under the exact name below, then commit + push.
- Match win song: `public/audio/game-win.mp3`
- Crowd soundboard: `public/sounds/{airhorn,applause,drumroll,oooh,boo,fanfare}.mp3`
- Meme sound: `public/memes/<meme file name>.mp3` (names in `public/memes/README.md`)
- Referee callouts: `public/callouts/<score>.mp3` (+ `noscore`, `gameshot-leg`, `gameshot-match`). A clip replaces the spoken score; otherwise the computer voice. After a clip, "you require" is spoken only if the admin switch is explicitly on. Voice + speed picker in Stage Sounds (per browser, so a Czech voice can be chosen for Czech names).
Admin > Settings > Stage Sounds: upload an mp3 per slot from this browser (saved in IndexedDB, shared with other tabs of the same browser) or "Use default".
Not wired yet: per-team walkout songs, multiple referee packs (GitHub Pages can't list a folder, so a manifest would be needed). `public/audio/darts-anthem.mp3` was pushed once by mistake and removed (still in git history).

## Open / later
- Sound uploads that work from ANY device (e.g. admin on a phone, stage on a TV): upload to a Supabase Storage bucket (public-read) and keep a slot->URL row in the tournament state so the stage picks it up live; "Use default" clears the URL. Needs a migration, upload policy (anon vs admin-PIN Edge Function), ~3-4x the work of the current browser-only version.
- Optional: offline backup = run `npm run dev` on the PC and open the Network address on other devices.

- Placeholder icons (30 player + 30 team, game-icons.net CC BY 3.0, see CREDITS.md): admin icon picker per player/team, "Random Czech names" + "Random icons" in Roster and in the create wizard; players with no photo show a silhouette (Avatar + FUT card). Icon data is generated by scripts/build-placeholder-icons.mjs from the local-only component-IDEAS folder into src/assets/placeholderIcons.ts (lazy-loaded chunk).
- Player nicknames (`Player.nickname`, edited in Roster) replace the name on stage/FUT/caller via `displayName()`.
- Mock dataset (local only): folder `local-data/roster/<NN Team>/logo.png` + `<Player Name>/photo*.jpg|nickname.txt|profile.jpg` (layout: `docs/ROSTER-FOLDER.txt`, git-ignored) -> `python scripts/build-mock-dataset.py` (Pillow) -> `local-data/mock-dataset.json`; `--preview x.png` shows the cut photos. Load it in Admin > Live > Test Tournament (8 teams, doubles). One player photo (head and shoulders, 1.07:1) feeds the FUT card + stage next-match screen; the round avatar is cut from it (`compressAvatarFromBust`). Never commit real photos or names. Image specs: `docs/ASSET-SPEC.md`.
- Test tournament: `meta.isTest` (action SET_TEST_MODE; cannot be enabled once a match has results). `src/engine/simulate.ts` plays matches through the real reducer; controls only render when isTest. Skill = average + spread between players (stable per player id). Power Cards are not used by simulated matches.
- Duration estimator (laptop only, not in the app): `npm run estimate -- --help`. `scripts/estimate-duration.ts` + `src/engine/durationModel.ts`; simulates tournaments for darts counts, then clock time over 1-3 dartboards (breaks, accidents, pace flags), prints median/5-95% finish times per board scenario. Needs Node 22.6+.
- Playoffs after groups: `playoff.bracketSize` is any number of teams (2 to all). When it is not a full bracket, the best teams get a bye and the rest play the `QUALIFIER` round; `playoff.notLastMatch` (`START` / `BEFORE_THIRD` / `BEFORE_FINAL`) adds a `NOT_LAST` match between the two lowest teams. Built in `src/engine/schedule.ts`; playoffs-only mode still calls its first round Quarterfinals.
- `CHECKLIST.md`: things only the owner can verify (audio, real timings, devices). Tick items only when the owner reports the result.
- ffmpeg 9.1 is installed for the owner's Windows user (winget Gyan.FFmpeg, on the user PATH; new terminals only). Edit audio with it, e.g. fade: `ffmpeg -i in.mp3 -af afade=t=out:st=<start>:d=3 -c:a libmp3lame -b:a 128k out.mp3`.

## One-off matches
- Stored as a two-team, one-match tournament with `meta.kind = 'MATCH'` (`src/engine/oneOff.ts`). No SQL changes. `meta.ranked` and `Player.libraryId` are kept for the history / head-to-head step.
- Each match copies the profile pictures (not the large card photos). Measured: a 501 BO3 1v1 state is about 48 KB plus 10-21 KB per picture. **Revisit (store pictures once) if Supabase storage fills up or pages get slow or laggy.**
- Power Cards in matches (`src/engine/hands.ts`, `settings.cards.hand`): random (normal starting-hand deal), pick (energy or per-rarity limit) or draft (seeded offer), chosen on the scorer (`SET_HAND`) before the first dart. No draws or play limit beyond one card per visit; Showboat Double (and Teammate Swap in 1v1) are left out. Hidden hands are only hidden on screen: the state itself is public, and the admin Cards tab shows them.
- Checkout suggestions: one line per finish type (single / double / treble) the mode allows; `visibility.checkoutRoutes` picks which, empty = hidden.
- History (Admin > Matches > History & stats): `src/engine/history.ts`, one-off matches and tournament games (tournament = ranked, test tournaments left out), normal and power never mixed. Tournaments can be unticked per device (`darts.history.excluded`). Players are joined across events only if picked from the library. Summaries are cached per device (`darts.history.v2`). Trash = `meta.trashedAt`, purged after 30 days when the admin opens the list; auto-trash of fun matches is off by default and per device. No SQL changes.
- Planned next: power cards (pick / random / draft, off by default); practice; everyone-for-themselves; remote play. Every mode must work without the stage.
