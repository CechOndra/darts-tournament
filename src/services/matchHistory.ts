import { summarizeMatch, type MatchRecord } from '../engine/history.ts';
import { migrateState, type TournamentState } from '../engine/state.ts';
import type { ControlApi } from './control/types.ts';

const KEY = 'darts.history.v1';
type Cache = Record<string, { updatedAt: number; record: MatchRecord }>;

/**
 * Finished matches that are not in the trash. A match (pictures included) is only downloaded
 * when it changed since last time; the small summary is cached on this device.
 */
export async function loadMatchHistory(api: ControlApi): Promise<MatchRecord[]> {
  let old: Cache = {};
  try {
    old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Cache;
  } catch {
    /* start over */
  }
  const next: Cache = {};
  const matches = (await api.listTournaments()).filter((t) => t.isMatch && !t.trashedAt);
  for (const t of matches) {
    let entry = old[t.id];
    if (entry?.updatedAt !== t.updatedAt) {
      const state = await api.getTournamentState(t.id);
      const record = state ? summarizeMatch(migrateState(state as TournamentState)) : null;
      entry = record ? { updatedAt: t.updatedAt, record } : undefined;
    }
    if (entry) next[t.id] = entry;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full: the cache is only a saving */
  }
  return Object.values(next).map((e) => e.record);
}
