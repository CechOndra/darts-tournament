import { summarizeFfa, type FfaRecord } from '../engine/ffaHistory.ts';
import { migrateState, type TournamentState } from '../engine/state.ts';
import type { ControlApi } from './control/types.ts';

const KEY = 'darts.ffa.history.v1';
type Cache = Record<string, { updatedAt: number; record: FfaRecord | null }>;

/** Finished free-for-all games that are not in the trash. A state is only downloaded when it changed since last time. */
export async function loadFfaHistory(api: ControlApi): Promise<FfaRecord[]> {
  let old: Cache = {};
  try {
    old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Cache;
  } catch {
    /* start over */
  }
  const next: Cache = {};
  for (const t of (await api.listTournaments()).filter((x) => x.isFfa && !x.trashedAt)) {
    let entry = old[t.id];
    if (entry?.updatedAt !== t.updatedAt) {
      const state = await api.getTournamentState(t.id);
      entry = { updatedAt: t.updatedAt, record: state ? summarizeFfa(migrateState(state as TournamentState)) : null };
    }
    next[t.id] = entry;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full: the cache is only a saving */
  }
  return Object.values(next).flatMap((e) => (e.record ? [e.record] : []));
}
