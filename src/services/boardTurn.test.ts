import { describe, expect, it } from 'vitest';
import type { EngineAction } from '../engine/actions.ts';
import { DEFAULT_RULES } from '../engine/defaults.ts';
import { newFfa } from '../engine/ffa.ts';
import { oneOffSetup } from '../engine/oneOff.ts';
import { tournamentReducer } from '../engine/reducer.ts';
import { upNextMatch } from '../engine/selectors.ts';
import { createEmptyState, type TournamentState } from '../engine/state.ts';
import { buildTournament } from '../engine/tournament.ts';
import { boardGame, boardTurn, isAutoBoard } from './boardTurn.ts';

const run = (s: TournamentState, ...actions: EngineAction[]) => actions.reduce(tournamentReducer, s);
const ffa = (segment: number, multiplier: 1 | 2 | 3 = 1): EngineAction => ({ type: 'FFA_THROW', segment, multiplier });

describe('board turns', () => {
  it('follows a free-for-all visit by visit, through a bust, a leg and the end', () => {
    let s: TournamentState = { ...createEmptyState(), ffa: newFfa({ names: ['A', 'B', 'C'], startingScore: 40, mode: 'DOUBLE_OUT', legsToWin: 2 }) };
    expect(boardTurn(s, true)).toBe('ffa/0/0/0');
    s = run(s, ffa(1));
    expect(boardTurn(s, false)).toBe('ffa/0/0/0');
    expect(boardTurn(s, true)).toBe('incomplete');
    s = run(s, ffa(20, 3)); // bust
    expect(boardTurn(s, true)).toBe('ffa/0/1/1');
    s = run(s, ffa(20, 2)); // B wins the leg, B starts the next
    expect(boardTurn(s, true)).toBe('ffa/1/0/1');
    s = run(s, ffa(20, 2));
    expect(boardTurn(s, true)).toBeNull();
  });

  it('waits for a match to start and names its visits', () => {
    const library = ['Ann', 'Bob'].map((name, i) => ({ id: 'p' + i, kind: 'PLAYER' as const, name }));
    let s = buildTournament(oneOffSetup({ id: 't', createdAt: 1, library, rules: DEFAULT_RULES, format: 'BO1', ranked: false, sides: library.map(p => ({ teamId: '', playerIds: [p.id] })) }));
    const id = upNextMatch(s)!.id;
    expect(boardTurn(s, true)).toBeNull();
    const game = boardGame(s);
    s = run(s, { type: 'START_MATCH', matchId: id, at: 1 }, { type: 'SET_LEG_START', legIndex: 0, firstTeam: 'home', resolvedBy: 'MANUAL' }, { type: 'BEGIN_PLAY' });
    expect(boardGame(s)).toBe(game); // choosing Manual before the start still holds
    expect(boardTurn(s, true)).toContain(id + '/0/0/');
  });

  it('starts only the board the admin chose', () => {
    const s = createEmptyState();
    const on = (autoBoard: 0 | 1 | 2) => run(s, { type: 'UPDATE_TABLE_SETTINGS', patch: { autoBoard } });
    expect([s, on(0), on(1)].map(isAutoBoard)).toEqual([false, false, true]);
    const two = { ...on(2), twoBoards: true };
    expect([1, 2].map(n => isAutoBoard({ ...two, viewingBoard: n as 1 | 2 }))).toEqual([false, true]);
  });
});
