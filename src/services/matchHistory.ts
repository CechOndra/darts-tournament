import { summarize, type MatchRecord } from '../engine/history.ts';
import { migrateState, type TournamentState } from '../engine/state.ts';
import type { ControlApi } from './control/types.ts';

const KEY = 'darts.history.v3';
type Cache = Record<string, { updatedAt: number; records: MatchRecord[] }>;

/**
 * Finished games of tournaments and of matches that are not in the trash. A state (pictures
 * included) is only downloaded when it changed since last time; the summary is cached here.
 */
export async function loadMatchHistory(api: ControlApi): Promise<MatchRecord[]> {
  let old: Cache = {};
  try {
    old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Cache;
  } catch {
    /* start over */
  }
  const next: Cache = {};
  const wanted = (await api.listTournaments()).filter((t) => (t.isFfa ? false : t.isMatch ? !t.trashedAt : !t.isTest));
  for (const t of wanted) {
    let entry = old[t.id];
    if (entry?.updatedAt !== t.updatedAt) {
      const state = await api.getTournamentState(t.id);
      entry = { updatedAt: t.updatedAt, records: state ? summarize(migrateState(state as TournamentState)) : [] };
    }
    next[t.id] = entry;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full: the cache is only a saving */
  }
  return Object.values(next).flatMap((e) => e.records);
}
