import type { EngineAction } from '../engine/actions.ts';
import { botTeamId } from '../engine/botMatch.ts';
import { bullDartsNeeded, isBullDecision, type BullDart } from '../engine/bullOff.ts';
import { ffaView } from '../engine/ffa.ts';
import { computeMatchView } from '../engine/match.ts';
import { upNextMatch } from '../engine/selectors.ts';
import type { TournamentState } from '../engine/state.ts';

/** Which visit a detected dart belongs to; null while nobody may score. */
export type BoardTurn = string | 'incomplete' | null;

/** The bull-off dart to come: its visit key and how to save it. Null when there is no bull-off. */
export function bullTurn(state: TournamentState | undefined): { key: string; action: (at: BullDart) => EngineAction } | null {
  if (state?.ffa) return state.ffa.config.bullOff ? { key: 'bull/ffa', action: ({ x, y }) => ({ type: 'FFA_BULL', x, y }) } : null;
  if (!state?.live || state.live.phase === 'POST_MATCH' || state.live.awaitingNextLeg != null) return null;
  const view = computeMatchView(state);
  const setup = view?.setup;
  if (!view || !setup || view.winner || setup.firstTeam || view.dartsThrownInLeg > 0 || !isBullDecision(setup.decision)) return null;
  const side = (['home', 'away'] as const).find((s) =>
    (setup.bullOff?.[s]?.length ?? 0) < bullDartsNeeded(setup.decision, state.teams.find((t) => t.id === view.teamIds[s])?.playerIds.length ?? 1));
  const legIndex = view.currentLegIndex;
  // A tie is a new round: the darts still in the board must not count again.
  return side ? { key: ['bull', view.match.id, legIndex, setup.bullOffTies ?? 0].join('/'), action: ({ x, y }) => ({ type: 'BULL_OFF_DART', legIndex, side, x, y }) } : null;
}

/** `clear`: the board is empty, so a visit still open must be finished by hand before the next player throws. */
export function boardTurn(state: TournamentState | undefined, clear: boolean): BoardTurn {
  const bull = bullTurn(state);
  if (bull) return bull.key;
  if (state?.ffa) {
    const view = ffaView(state.ffa);
    if (view.pendingStart || view.winner !== null) return null;
    if (clear && view.visit.length) return 'incomplete';
    const visits = view.legs[view.leg]!;
    return ['ffa', view.leg, visits.length - (view.visit.length ? 1 : 0), view.current].join('/');
  }
  if (!state || state.live?.phase !== 'IN_PROGRESS' || state.live.awaitingNextLeg != null) return null;
  const view = computeMatchView(state);
  const turn = view?.turn;
  if (!turn || view.winner || turn.teamId === botTeamId(state)) return null;
  if (clear && turn.darts.length && turn.maxDarts <= 3) return 'incomplete';
  return [view.match.id, turn.legIndex, turn.visitIndex, turn.playerId].join('/');
}

/** Is this scorer's board the one the admin set to score automatically? */
export const isAutoBoard = (state: TournamentState): boolean =>
  !!state.settings.table.autoBoard && (!state.twoBoards || state.settings.table.autoBoard === (state.viewingBoard ?? 1));

/** The game a scorer's "Manual" choice lasts for: the live match, or the one about to start. */
export const boardGame = (state: TournamentState): string =>
  state.meta?.id + '/' + (state.ffa ? 'ffa' : (state.live?.matchId ?? upNextMatch(state)?.id ?? ''));

// The laptop that ran the automatic board last time offers it again for new events, one-off matches and practice.
const KEY = 'darts-go:auto-board';
export const rememberAutoBoard = (on: boolean) => {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage off: set it again next time */ }
};
export const recallAutoBoard = (): boolean => {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};
/** Give a new event this laptop's choice, unless it already has one (a rematch keeps its own). */
export const withAutoBoard = (state: TournamentState): TournamentState =>
  state.settings.table.autoBoard !== undefined || !recallAutoBoard() ? state
    : { ...state, settings: { ...state.settings, table: { ...state.settings.table, autoBoard: 1 } } };
