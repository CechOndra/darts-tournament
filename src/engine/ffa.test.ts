import { describe, expect, it } from 'vitest';
import type { TournamentState } from './state.ts';
import { ffaThrow, ffaUndo, ffaView, newFfa, type FfaConfig, type FfaGame } from './ffa.ts';
import type { DartInput } from './scoring.ts';

const config: FfaConfig = { names: ['A', 'B', 'C'], startingScore: 101, mode: 'DOUBLE_OUT', legsToWin: 2 };
const play = (g: FfaGame, ...darts: DartInput[]) => darts.reduce(ffaThrow, g);
const T20 = { segment: 20, multiplier: 3 } as const;
const S1 = { segment: 1, multiplier: 1 } as const;
const D20 = { segment: 20, multiplier: 2 } as const;
const BULL = { segment: 50, multiplier: 1 } as const;

describe('free-for-all', () => {
  it('rotates through the players after three darts', () => {
    const v = ffaView(play(newFfa(config), T20, S1, S1));
    expect(v.remaining).toEqual([101 - 62, 101, 101]);
    expect(v.current).toBe(1);
    expect(v.lastVisit[0]).toEqual({ scored: 62, bust: false });
  });

  it('a bust keeps the score and passes the turn at once', () => {
    const v = ffaView(play(newFfa({ ...config, startingScore: 40 }), T20));
    expect(v.remaining[0]).toBe(40);
    expect(v.current).toBe(1);
    expect(v.lastVisit[0]).toEqual({ scored: 0, bust: true });
  });

  it('checkout wins the leg, resets everyone and rotates the starter', () => {
    const g = newFfa({ ...config, startingScore: 40 });
    const v = ffaView(play(g, D20));
    expect(v.legsWon).toEqual([1, 0, 0]);
    expect(v.leg).toBe(1);
    expect(v.remaining).toEqual([40, 40, 40]);
    expect(v.current).toBe(1);
    expect(v.legWinners).toEqual([0]);
  });

  it('first to the leg target wins and no more darts are taken', () => {
    const g = newFfa({ ...config, startingScore: 40, legsToWin: 2 });
    // A wins leg 1, B starts leg 2 and wins it, then C starts leg 3 and wins it.
    const done = play(g, D20, D20, D20);
    const v = ffaView(done);
    expect(v.legsWon).toEqual([1, 1, 1]);
    const fin = play(done, D20); // leg 4 starts with A
    expect(ffaView(fin).winner).toBe(0);
    expect(ffaThrow(fin, S1)).toBe(fin);
  });

  it('undo drops the last dart, even across a finished leg', () => {
    const g = play(newFfa({ ...config, startingScore: 40 }), D20);
    expect(ffaView(ffaUndo(g)).legsWon).toEqual([0, 0, 0]);
  });

  it('counts a bull checkout on straight out and averages per 3 darts', () => {
    const g = play(newFfa({ ...config, startingScore: 50, mode: 'STRAIGHT_OUT', legsToWin: 1 }), BULL);
    const v = ffaView(g);
    expect(v.winner).toBe(0);
    expect(v.stats[0]).toMatchObject({ legs: 1, darts: 1, points: 50, average: 150, highestVisit: 50 });
  });
});

describe('free-for-all in the shared state', () => {
  it('the reducer applies throws, undo and restart, and ignores invalid darts', async () => {
    const { tournamentReducer } = await import('./reducer.ts');
    const { createEmptyState } = await import('./state.ts');
    let s: TournamentState = { ...createEmptyState(), ffa: newFfa(config) };
    s = tournamentReducer(s, { type: 'FFA_THROW', segment: 20, multiplier: 3 });
    expect(ffaView(s.ffa!).visit).toHaveLength(1);
    expect(tournamentReducer(s, { type: 'FFA_THROW', segment: 21, multiplier: 1 })).toBe(s);
    s = tournamentReducer(s, { type: 'FFA_UNDO' });
    expect(s.ffa!.darts).toHaveLength(0);
    s = tournamentReducer(tournamentReducer(s, { type: 'FFA_THROW', segment: 1, multiplier: 1 }), { type: 'FFA_RESTART' });
    expect(s.ffa!.darts).toHaveLength(0);
  });
});

describe('free-for-all history, memes and caller', () => {
  const small: FfaConfig = { names: ['Ann', 'Bob'], startingScore: 100, mode: 'DOUBLE_OUT', legsToWin: 1, ids: ['lib-a', ''] };
  const T = (n: number) => ({ segment: n, multiplier: 3 }) as const;

  it('summarizes a finished game: places, 180s, tons, best checkout; guests are kept out of the totals', async () => {
    const { summarizeFfa, ffaTotals, filterFfa } = await import('./ffaHistory.ts');
    const { createEmptyState } = await import('./state.ts');
    const base = { ...createEmptyState(), meta: { id: 'm1', name: 'x', createdAt: 1000, kind: 'FFA' as const, ranked: true }, ffa: newFfa(small) };
    expect(summarizeFfa(base)).toBeNull(); // not finished yet
    const win = { ...base, ffa: play(newFfa({ ...small, startingScore: 40 }), D20) };
    const rec = summarizeFfa(win)!;
    expect(rec.players.map((p) => [p.name, p.place, p.guest])).toEqual([['Ann', 1, false], ['Bob', 2, true]]);
    expect(rec.players[0]).toMatchObject({ legs: 1, highestCheckout: 40, darts: 1 });
    expect(ffaTotals([rec]).map((t) => t.name)).toEqual(['Ann']);
    const f = { days: 0, type: 'ALL', size: 0, startingScore: 0, mode: 'ANY', playerId: '' } as const;
    expect(filterFfa([rec], { ...f, size: 3 }, 2000)).toHaveLength(0);
    expect(filterFfa([rec], { ...f, startingScore: 100 }, 2000)).toHaveLength(0);
    expect(filterFfa([rec], { ...f, playerId: 'lib-a', type: 'RANKED' }, 2000)).toHaveLength(1);
  });

  it('feeds the meme rules and the caller', async () => {
    const { detectMeme } = await import('./memes.ts');
    const { ffaCallerLines } = await import('./caller.ts');
    const { createEmptyState } = await import('./state.ts');
    const g = play(newFfa({ ...config, startingScore: 501 }), T(20), T(20), T(20));
    const v = ffaView(g);
    expect(v.lastCompleted!.visit.scored).toBe(180);
    expect(detectMeme({ visits: v.lastCompleted!.leg }, v.lastCompleted!.visit)).toBe('MAXIMUM');
    expect(ffaCallerLines(createEmptyState(), g, v.lastCompleted!.visit)).toEqual(['One hundred and eighty!']);
    const low = play(newFfa({ ...config, startingScore: 100 }), T(20), { segment: 0, multiplier: 0 }, { segment: 0, multiplier: 0 });
    expect(ffaCallerLines(createEmptyState(), low, ffaView(low).lastCompleted!.visit)).toEqual(['60', 'B, you require 100']);
  });
});
