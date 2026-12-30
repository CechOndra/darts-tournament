import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, DEFAULT_STRUCTURE } from './defaults.ts';
import { computeMatchView } from './match.ts';
import { tournamentReducer as reduce } from './reducer.ts';
import { upNextMatch } from './selectors.ts';
import { matchTeams, groupStandings } from './standings.ts';
import { buildTournament } from './tournament.ts';
import { allowedOnSecond, swapBoards, type Board } from './boards.ts';
import type { TournamentState } from './state.ts';
import { canRebase } from '../services/boardTransport.ts';

function setup(playoffs = false) {
  const state = buildTournament({
    id: 'two', name: 'Two boards', createdAt: 1, cards: { mode: 'OFF' }, roster: [],
    structure: { ...DEFAULT_STRUCTURE, teamCount: 4, playersPerTeam: 1, groupCount: 1,
      mode: playoffs ? 'PLAYOFFS_ONLY' : 'GROUPS_ONLY', groupFormat: 'BO1',
      playoff: { ...DEFAULT_STRUCTURE.playoff, formats: { ...DEFAULT_STRUCTURE.playoff.formats, SF: 'BO1' } } },
    rules: { ...DEFAULT_RULES, startingScore: 301, checkoutMode: 'DOUBLE_OUT' },
  });
  return reduce(state, { type: 'SET_TWO_BOARDS', enabled: true });
}

function start(s: TournamentState, board: Board) {
  const scoped = board === 1 ? s : swapBoards(s);
  const matchId = upNextMatch({ ...scoped, viewingBoard: board })!.id;
  s = reduce(s, { type: 'START_MATCH', matchId, board, at: 1 });
  s = reduce(s, { type: 'SET_LEG_START', legIndex: 0, firstTeam: 'home', resolvedBy: 'MANUAL', board });
  return reduce(s, { type: 'BEGIN_PLAY', board });
}

let id = 0;
function dart(s: TournamentState, board: Board, segment: number, multiplier: 0 | 1 | 2 | 3) {
  return reduce(s, { type: 'THROW_DART', id: String(++id), board, at: id, segment, multiplier });
}
function finish(s: TournamentState, board: Board) {
  for (let i = 0; i < 3; i++) s = dart(s, board, 20, 3);
  for (let i = 0; i < 3; i++) s = dart(s, board, 0, 0);
  return dart(dart(dart(s, board, 20, 3), board, 11, 3), board, 14, 2);
}

describe('two boards in one tournament', () => {
  it('can reserve later rounds without moving a live match, then reopen board two', () => {
    const s = setup(true);
    const second = upNextMatch({ ...s, viewingBoard: 2 })!;
    const cutoff = reduce(s, { type: 'SET_BOARD_CUTOFF', from: 'SF' });
    expect(upNextMatch({ ...cutoff, viewingBoard: 2 })).toBeNull();
    expect(reduce(cutoff, { type: 'START_MATCH', board: 2, matchId: second.id, at: 2 })).toBe(cutoff);
    expect(allowedOnSecond(cutoff, { ...second, playoffRound: 'QF' })).toBe(true);
    expect(allowedOnSecond(cutoff, { ...second, playoffRound: 'QUALIFIER' })).toBe(true);
    expect(allowedOnSecond(cutoff, { ...second, playoffRound: 'THIRD_PLACE' })).toBe(false);
    // "Who is not last" belongs to the semifinals onward unless it opens the playoffs.
    expect(allowedOnSecond(cutoff, { ...second, playoffRound: 'NOT_LAST' })).toBe(false);
    const { structure } = cutoff.settings;
    const opening = { ...cutoff, settings: { ...cutoff.settings, structure: { ...structure, playoff: { ...structure.playoff, notLastMatch: 'START' as const } } } };
    expect(allowedOnSecond(opening, { ...second, playoffRound: 'NOT_LAST' })).toBe(true);
    expect(allowedOnSecond({ ...cutoff, boardOneOnlyFrom: 'PLAYOFFS' }, { ...second, playoffRound: 'QF' })).toBe(false);
    const open = reduce(cutoff, { type: 'SET_BOARD_CUTOFF', from: 'FINAL' });
    const running = start(open, 2);
    const changed = reduce(running, { type: 'SET_BOARD_CUTOFF', from: 'PLAYOFFS' });
    expect(changed.secondLive).toEqual(running.secondLive);
    expect(dart(changed, 2, 20, 1).throws).toHaveLength(1);
    expect(start(cutoff, 1).live).toBeTruthy();
  });

  it('allocates distinct teams in either start order and refuses a conflicting assignment', () => {
    const s = setup();
    const first = upNextMatch(s)!;
    const second = start(s, 2);
    expect(upNextMatch(second)?.id).toBe(first.id);
    const busy = second.secondLive!;
    for (const match of s.matches.filter(m => Object.values(matchTeams(s, m)).includes(busy.homeTeamId))) {
      expect(reduce(second, { type: 'START_MATCH', matchId: match.id, at: 2 })).toBe(second);
    }
    const both = start(second, 1);
    expect(both.live!.matchId).not.toBe(busy.matchId);
    expect(reduce(both, { type: 'SET_TWO_BOARDS', enabled: false })).toBe(both);
  });
  it('isolates darts, undo, restart and pause, and rejects commands for a previous match', () => {
    const s = start(start(setup(), 1), 2);
    const a = dart(s, 1, 20, 3);
    const b = dart(a, 2, 1, 1);
    expect(computeMatchView(b)?.turn?.remaining).toBe(241);
    expect(computeMatchView(swapBoards(b))?.turn?.remaining).toBe(300);
    expect(canRebase(s, a, { type: 'UNDO_DART', board: 2 })).toBe(true);
    expect(canRebase(s, b, { type: 'UNDO_DART', board: 2 })).toBe(false);
    expect(reduce(b, { type: 'UNDO_DART', board: 2, expectedMatch: 'old' })).toBe(b);
    expect(reduce(b, { type: 'UNDO_DART', board: 2 }).throws).toEqual(a.throws);
    expect(reduce(b, { type: 'RESTART_MATCH', board: 2, at: 3 }).throws).toEqual(a.throws);
    const paused = reduce(b, { type: 'SUSPEND_MATCH', board: 2, at: 4 });
    expect(paused.live).toEqual(a.live);
    expect(paused.secondLive).toBeNull();
    expect(paused.matches.find(m => m.id === b.secondLive!.matchId)?.suspended).toBeTruthy();
  });
  it('combines both results in the same standings and can reopen one checkout', () => {
    let state = finish(finish(start(start(setup(), 1), 2), 2), 1);
    expect(state.completedOrder).toEqual([state.secondLive!.matchId, state.live!.matchId]);
    expect(groupStandings(state, 0).map(r => r.played)).toEqual([1, 1, 1, 1]);
    state = reduce(state, { type: 'UNDO_DART', board: 2 });
    expect(state.live?.phase).toBe('POST_MATCH');
    expect(state.secondLive?.phase).toBe('IN_PROGRESS');
    expect(state.completedOrder).toEqual([state.live!.matchId]);
  });
  it('advances both semifinal winners only after the results are released', () => {
    let state = finish(finish(start(start(setup(true), 1), 2), 1), 2);
    const winners = [state.live!.homeTeamId, state.secondLive!.homeTeamId];
    state = reduce(state, { type: 'CONTINUE_TO_NEXT' });
    expect(upNextMatch(state)).toBeNull();
    state = reduce(state, { type: 'CONTINUE_TO_NEXT', board: 2 });
    const final = upNextMatch(state)!;
    expect(Object.values(matchTeams(state, final)).sort()).toEqual(winners.sort());
    expect(upNextMatch({ ...state, viewingBoard: 2 })).toBeNull();
  });
});
