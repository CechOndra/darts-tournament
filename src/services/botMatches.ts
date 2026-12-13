import { botMatchRecord, botPracticeRecord } from '../engine/botMatch.ts';
import type { LibraryItem } from '../engine/library.ts';
import { migrateState, type TournamentState } from '../engine/state.ts';
import type { ControlApi } from './control/types.ts';
import { createId } from './transport/ids.ts';

/**
 * Bot matches started from Practice on this device, until their result is in the practice stats.
 * shortcut: kept in this browser only; a bot match started here but finished while only another device
 * opens Practice is saved once this device opens Practice again.
 */
const KEY = 'practice-bot-matches';
type Pending = { id: string; saved?: boolean };
const read = (): Pending[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Pending[]) : [];
  } catch {
    return [];
  }
};
const write = (list: Pending[]) => localStorage.setItem(KEY, JSON.stringify(list));

export const rememberBotMatch = (id: string) => write([...read().filter((p) => p.id !== id), { id }]);

/**
 * Saves the result of every finished bot match into the practice stats, then deletes the match once
 * it is no longer the live one (the stage keeps showing the result until something else goes live).
 * Returns the new practice items.
 */
export async function syncBotMatches(api: ControlApi, token: string): Promise<LibraryItem[]> {
  const list = read();
  if (!list.length) return [];
  const active = await api.getActiveTournamentId();
  const added: LibraryItem[] = [];
  const keep: Pending[] = [];
  for (const p of list) {
    const raw = (await api.getTournamentState(p.id)) as TournamentState | null;
    if (!raw?.meta?.bot) continue; // deleted elsewhere: nothing to save
    const state = migrateState(raw);
    const meta = state.meta!.bot!;
    let saved = !!p.saved;
    const record = saved ? null : botMatchRecord(state);
    if (record) {
      const practice = botPracticeRecord(meta.config, record, { id: meta.playerId, name: meta.playerName }, state.live?.completedAt ?? Date.now());
      const item: LibraryItem = { id: createId('lib'), kind: 'PRACTICE', name: `${meta.playerName} · ${practice.label}`, practice };
      await api.saveLibrary(token, [item]);
      added.push(item);
      saved = true;
    }
    if (saved && p.id !== active) await api.deleteTournament(token, p.id);
    else keep.push({ id: p.id, saved });
  }
  write(keep);
  return added;
}
