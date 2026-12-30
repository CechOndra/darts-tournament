import { matchTeams } from './standings.ts';
import type { TournamentState } from './state.ts';
import type { LiveMatch, Match } from './types.ts';

export type Board = 1 | 2;

// Only the canonical state is stored. Existing match logic always operates
// on "live", so swap the two slots on entry and again on return.
export function swapBoards(state: TournamentState): TournamentState {
  return { ...state, live: state.secondLive ?? null, secondLive: state.live };
}

function overlaps(state: TournamentState, match: Match, other: LiveMatch) {
  const { home, away } = matchTeams(state, match);
  if (!home || !away || match.id === other.matchId) return true;
  const occupied = [other.homeTeamId, other.awayTeamId];
  if (occupied.includes(home) || occupied.includes(away)) return true;
  // A checkout can still be undone until Continue. Do not seed a playoff
  // from provisional standings or a provisional winner.
  if (other.phase === 'POST_MATCH') {
    const source = state.matches.find(m => m.id === other.matchId);
    return [match.home, match.away].some(slot =>
      (slot.kind === 'GROUP_RANK' && source?.stage === 'GROUP' && source.groupIndex === slot.groupIndex) ||
      ((slot.kind === 'MATCH_WINNER' || slot.kind === 'MATCH_LOSER') && slot.matchId === other.matchId));
  }
  return false;
}

export function eligible(state: TournamentState, match: Match) {
  const { home, away } = matchTeams(state, match);
  return match.status === 'SCHEDULED' && !!home && !!away && home !== away &&
    (!state.secondLive || !overlaps(state, match, state.secondLive));
}

/** Only affects new starts. A live match stays on its current board. */
export function allowedOnSecond(state: TournamentState, match: Match) {
  if (match.stage !== 'PLAYOFF') return true;
  switch (state.boardOneOnlyFrom) {
    case 'PLAYOFFS': return false;
    case 'SF': return match.playoffRound === 'QF' || match.playoffRound === 'QUALIFIER' ||
      (match.playoffRound === 'NOT_LAST' && state.settings.structure.playoff.notLastMatch === 'START');
    case 'FINAL': return match.playoffRound !== 'FINAL';
    default: return true;
  }
}

export function nextOnBoard(state: TournamentState, queue: Match[], board: Board) {
  const free = queue.filter(m => eligible(state, m) && (board === 1 || allowedOnSecond(state, m)));
  const first = free[0];
  if (!first || state.secondLive || board === 1) return first ?? null;
  // Before either board starts, offer a disjoint second match.
  const { home, away } = matchTeams(state, first);
  return free.find(m => {
    const teams = matchTeams(state, m);
    return ![home, away].includes(teams.home) && ![home, away].includes(teams.away);
  }) ?? null;
}
