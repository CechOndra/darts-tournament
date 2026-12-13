import { botMatchRecord, botPracticeRecord, isBotMatchId } from '../engine/botMatch.ts';
import type { LibraryItem } from '../engine/library.ts';
import { migrateState, type TournamentState } from '../engine/state.ts';
import type { ControlApi } from './control/types.ts';

/**
 * Moves finished bot matches (played on the scorer) into the practice stats, from any admin device:
 * the result is saved under the match's own id, so saving it twice changes nothing. A finished bot
 * match is then deleted, unless it is still the live one (the stage keeps showing the result).
 * Returns the practice items it saved.
 */
export async function syncBotMatches(api: ControlApi, token: string): Promise<LibraryItem[]> {
  const bots = (await api.listTournaments()).filter((t) => isBotMatchId(t.id));
  if (!bots.length) return [];
  const active = await api.getActiveTournamentId();
  const saved: LibraryItem[] = [];
  for (const t of bots) {
    const raw = (await api.getTournamentState(t.id)) as TournamentState | null;
    if (!raw?.meta?.bot) continue;
    const state = migrateState(raw);
    const record = botMatchRecord(state);
    if (!record) continue; // still being played (or abandoned: it stays in the list, where it can be deleted)
    const meta = state.meta!.bot!;
    const practice = botPracticeRecord(meta.config, record, { id: meta.playerId, name: meta.playerName }, state.live?.completedAt ?? t.updatedAt);
    const item: LibraryItem = { id: `practice-${t.id}`, kind: 'PRACTICE', name: `${meta.playerName} · ${practice.label}`, practice };
    await api.saveLibrary(token, [item]);
    saved.push(item);
    if (t.id !== active) await api.deleteTournament(token, t.id);
  }
  return saved;
}
