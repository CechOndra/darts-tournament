import type { TournamentState } from './state.ts';
import type { RosterRow } from './types.ts';

/** Saved players and teams, reusable across tournaments (host only, never part of a tournament's state). */
export interface LibraryItem {
  id: string;
  /** 'PRESET' = a saved one-off match setup (kept here so it syncs like players, no database change). */
  kind: 'PLAYER' | 'TEAM' | 'PRESET' | 'PRACTICE';
  name: string;
  nickname?: string;
  avatarDataUrl?: string | null;
  futPhotoDataUrl?: string | null;
  logoDataUrl?: string | null;
  /** The profile picture was uploaded separately: a new player photo must not replace it. */
  ownProfile?: boolean;
  preset?: import('./presets.ts').MatchPreset;
  /** A saved practice drill (kind 'PRACTICE'). */
  practice?: import('./drills.ts').PracticeRecord;
}

/** One team being put together in the wizard: library ids, '' = empty seat. */
export interface TeamSlot {
  teamId: string;
  playerIds: string[];
}

const key = (kind: LibraryItem['kind'], name: string) => `${kind}:${name.trim().toLocaleLowerCase()}`;

/** `name`, or "name (2)", "name (3)"... so two different people never share a library name. */
export function uniqueName(name: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.trim().toLocaleLowerCase()));
  let out = name.trim();
  for (let n = 2; used.has(out.toLocaleLowerCase()); n++) out = `${name.trim().slice(0, 35)} (${n})`;
  return out;
}

/** The roster of a tournament as library items. Same name = same entry; an empty field never erases a saved one. */
export function libraryFromState(state: TournamentState, existing: LibraryItem[], makeId: () => string): LibraryItem[] {
  const saved = new Map(existing.map((i) => [key(i.kind, i.name), i]));
  const out = new Map<string, LibraryItem>();
  const add = (kind: LibraryItem['kind'], rawName: string, fields: Partial<LibraryItem>) => {
    // Two people with one name in the same tournament become "name" and "name (2)".
    const name = uniqueName(rawName, [...out.values()].filter((i) => i.kind === kind).map((i) => i.name));
    const k = key(kind, name);
    const filled = Object.fromEntries(Object.entries(fields).filter(([, v]) => v));
    out.set(k, { ...(out.get(k) ?? saved.get(k) ?? { id: makeId() }), kind, name: name.trim(), ...filled });
  };
  for (const t of state.teams) {
    if (!t.isPlaceholderName) add('TEAM', t.name, { logoDataUrl: t.logoDataUrl });
  }
  for (const p of Object.values(state.players)) {
    if (p.isPlaceholderName) continue;
    add('PLAYER', p.name, { nickname: p.nickname, avatarDataUrl: p.avatarDataUrl, futPhotoDataUrl: p.futPhotoDataUrl });
    // The flag travels with the picture it describes (false is meaningful, so not via the "filled only" merge).
    const saveKey = [...out.keys()].at(-1)!;
    if (p.avatarDataUrl) out.set(saveKey, { ...out.get(saveKey)!, ownProfile: !!p.ownProfile });
  }
  return [...out.values()];
}

export const emptySlots = (slots: TeamSlot[], teams: number, perTeam: number): TeamSlot[] =>
  Array.from({ length: teams }, (_, i) => ({
    teamId: slots[i]?.teamId ?? '',
    playerIds: Array.from({ length: perTeam }, (_, p) => slots[i]?.playerIds[p] ?? ''),
  }));

/** Put a player into a seat. If they already sit elsewhere, the two seats swap. */
export function seatPlayer(slots: TeamSlot[], team: number, seat: number, id: string): TeamSlot[] {
  const previous = slots[team]!.playerIds[seat]!;
  return slots.map((s, t) => ({
    ...s,
    playerIds: s.playerIds.map((cur, p) => (t === team && p === seat ? id : id && cur === id ? previous : cur)),
  }));
}

/** Random teams from the picked players. Fills every team's first seat before any second seat. */
export function drawTeams(slots: TeamSlot[], picked: string[], rng: () => number = Math.random): TeamSlot[] {
  const pool = [...picked];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  const perTeam = slots[0]?.playerIds.length ?? 0;
  const next = slots.map((s) => ({ ...s, playerIds: s.playerIds.map(() => '') }));
  let n = 0;
  for (let p = 0; p < perTeam; p++) for (const s of next) s.playerIds[p] = pool[n++] ?? '';
  return next;
}

/** Wizard rows: a chosen library entry wins over the pasted text for that team / seat. */
export function slotsToRoster(slots: TeamSlot[], library: LibraryItem[], text: RosterRow[]): RosterRow[] {
  const byId = new Map(library.map((i) => [i.id, i]));
  return slots.map((slot, t) => {
    const team = byId.get(slot.teamId);
    const players = slot.playerIds.map((id) => byId.get(id));
    return {
      teamName: team?.name ?? text[t]?.teamName ?? '',
      logoDataUrl: team?.logoDataUrl ?? undefined,
      playerNames: players.map((p, i) => p?.name ?? text[t]?.playerNames[i] ?? ''),
      nicknames: players.map((p) => p?.nickname ?? ''),
      avatarDataUrls: players.map((p) => p?.avatarDataUrl ?? undefined),
      futPhotoDataUrls: players.map((p) => p?.futPhotoDataUrl ?? undefined),
      ownProfiles: players.map((p) => !!p?.ownProfile),
      libraryIds: players.map((p) => p?.id ?? ''),
    };
  });
}
