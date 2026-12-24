import { describe, expect, it } from 'vitest';
import type { TournamentState } from './state.ts';
import { ffaBull, ffaEndLeg, ffaHandicaps, ffaPlayOn, ffaRanking, ffaReorder, ffaRestart, ffaThrow, ffaUndo, ffaView, newFfa, type FfaConfig, type FfaGame } from './ffa.ts';
import type { DartInput } from './scoring.ts';
import { detectMeme } from './memes.ts';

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

  it('handicaps: own start and finish, kept through legs, a new order and play again', () => {
    const S20 = { segment: 20, multiplier: 1 } as const;
    const g = newFfa({ ...config, names: ['Tom', 'Eva'], startingScore: 20, mode: 'STRAIGHT_OUT', starts: [40, null], outs: ['DOUBLE_OUT', null] });
    expect(ffaHandicaps(g.config)).toBe('Tom 40, double out');
    expect(ffaHandicaps(config)).toBe('');
    // Tom may not finish on a single, Eva may.
    const v = ffaView(play(g, S20, S20, S20));
    expect([v.lastCompleted!.visit.player, v.legWinners, v.remaining]).toEqual([1, [1], [40, 20]]);
    expect(ffaView(play(g, S20, S20)).lastVisit[0]).toEqual({ scored: 0, bust: true });
    expect(ffaView(ffaReorder(ffaRestart(g), [1, 0])).remaining).toEqual([20, 40]);
    expect(ffaView(play(ffaReorder(g, [1, 0]), S20)).legWinners).toEqual([0]);
  });

  describe('playing for places', () => {
    const four = { ...config, names: ['A', 'B', 'C', 'D'], startingScore: 40, legsToWin: 1 };
    const M = { segment: 0, multiplier: 0 } as const;

    it('plays on until the chosen number has finished, skipping who is done', () => {
      const one = play(newFfa({ ...four, places: 3 }), D20);
      expect(ffaView(one)).toMatchObject({ winner: null, champion: 0, finished: [0], current: 1, playOn: null });
      const round = play(one, M, M, M, D20, M, M, M); // B misses, C finishes, D misses, back to B (A is done)
      expect(ffaView(round)).toMatchObject({ winner: null, finished: [0, 2], current: 1 });
      const done = ffaView(play(round, D20));
      expect(done).toMatchObject({ winner: 0, finished: [0, 2, 1], playOn: null, legsWon: [1, 0, 0, 0] });
      expect(ffaRanking(done)).toEqual([0, 2, 1, 3]);
      expect(done.legs.flat().filter((v) => v.checkout).map((v) => [v.place, v.matchShot, v.song])).toEqual([[1, true, true], [2, false, true], [3, false, true]]);
    });

    it('the scorer plays on or ends it, and either can be taken back', () => {
      const won = play(newFfa(four), D20);
      expect(ffaView(won)).toMatchObject({ winner: 0, playOn: 2 });
      expect(ffaEndLeg(won)).toBe(won);
      const on = ffaPlayOn(won);
      expect(ffaView(on)).toMatchObject({ winner: null, champion: 0, current: 1 });
      expect(ffaView(ffaEndLeg(on)).winner).toBe(0);
      expect(ffaView(play(on, D20))).toMatchObject({ winner: 0, finished: [0, 1], playOn: 3 });
      // In the middle of a visit, and back.
      const mid = play(on, S1);
      const stopped = ffaEndLeg(mid);
      expect(ffaView(stopped)).toMatchObject({ winner: 0, visit: [], playOn: 2 });
      expect(ffaView(stopped).stats[1]!.points).toBe(1);
      expect(ffaView(ffaPlayOn(stopped))).toEqual(ffaView(mid));
      expect(ffaView(ffaUndo(stopped))).toEqual(ffaView(on));
      expect(ffaView(ffaUndo(ffaUndo(mid)))).toMatchObject({ winner: null, champion: null, current: 0 });
      expect(ffaRestart(stopped).ended).toBeUndefined();
    });

    it('between legs: ends early, starts the next leg, or goes back to play on', () => {
      const g = play(newFfa({ ...four, legsToWin: 2, places: 3 }), D20, M, M, M);
      const next = ffaEndLeg(g);
      expect(ffaView(next)).toMatchObject({ leg: 1, current: 1, finished: [], playOn: 2, remaining: [40, 40, 40, 40] });
      expect(ffaView(play(next, D20))).toMatchObject({ leg: 1, legsWon: [1, 1, 0, 0], playOn: null });
      expect(ffaView(ffaPlayOn(next))).toEqual(ffaView(g));
    });

    it('nobody is left to play against with two players', () => {
      expect(ffaView(play(newFfa({ ...four, names: ['A', 'B'], places: 3 }), D20))).toMatchObject({ winner: 0, playOn: null });
    });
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
  it('remote Ready: sides toggle in and out, and Play again clears them', async () => {
    const { tournamentReducer } = await import('./reducer.ts');
    const { createEmptyState } = await import('./state.ts');
    let s: TournamentState = { ...createEmptyState(), ffa: newFfa(config) };
    s = tournamentReducer(s, { type: 'SET_READY', side: 'A', ready: true });
    s = tournamentReducer(s, { type: 'SET_READY', side: 'B', ready: true });
    s = tournamentReducer(s, { type: 'SET_READY', side: 'A', ready: true });
    expect(s.ready).toEqual(['B', 'A']);
    s = tournamentReducer(s, { type: 'SET_READY', side: 'B', ready: false });
    expect(s.ready).toEqual(['A']);
    expect(tournamentReducer(s, { type: 'FFA_RESTART' }).ready).toBeUndefined();
  });
});

describe('free-for-all bust and average', () => {
  const S = (segment: number) => ({ segment, multiplier: 1 as const });
  const two = { ...config, names: ['A', 'B'], startingScore: 100 };

  it('a bust puts the score back to the start of the visit', () => {
    const g = play(newFfa(two), T20, S(20), S(20));
    const v = ffaView(g);
    expect(v.remaining).toEqual([100, 100]);
    expect(v.lastVisit[0]).toEqual({ scored: 0, bust: true });
    expect(v.current).toBe(1);
    // The next visit starts from the restored score.
    const next = ffaView(play(g, S(1), S(1), S(1), S(20)));
    expect(next.remaining).toEqual([80, 97]);
    expect(next.stats[0]!.average).toBe(15); // 20 points, 4 darts
  });

  it('games stored before the fix keep their result', () => {
    const g = { config: two, darts: [T20, S(20), S(20), S1, S1, S1, S(20), D20] };
    expect(ffaView({ ...g, config: { ...two, startingScore: 100 } }).remaining[0]).toBe(20);
  });

  it('the average counts the darts of an open visit with their points', () => {
    const g = play(newFfa({ ...two, startingScore: 501 }), T20, T20, S(20), S(1), S(1), S(1));
    expect(ffaView(g).stats[0]!.average).toBe(140);
    expect(ffaView(play(g, S(20))).stats[0]!.average).toBe(120); // 160 points, 4 darts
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
    expect(ffaCallerLines(createEmptyState(), g, v.lastCompleted!.visit)).toHaveProperty('0', 'One hundred and eighty!');
    const low = play(newFfa({ ...config, startingScore: 100 }), T(20), { segment: 0, multiplier: 0 }, { segment: 0, multiplier: 0 });
    expect(ffaCallerLines(createEmptyState(), low, ffaView(low).lastCompleted!.visit)).toEqual(['60', 'B, you require 100']);
  });
});

describe('free-for-all order and wheel', () => {
  it('the wheel places one player per spin; the last one is placed automatically; nobody scores meanwhile', async () => {
    const { ffaSpin, wheelRemaining } = await import('./ffa.ts');
    const wheel = newFfa({ ...config, startingScore: 40, wheel: true, ids: ['a', 'b', 'c'] });
    expect(ffaView(wheel).pendingStart).toBe(true);
    expect(ffaThrow(wheel, D20)).toBe(wheel);
    const one = ffaSpin(wheel, 2, 1000); // C is number 1
    expect(one.config.picked).toEqual([2]);
    expect(one.config.spin).toEqual({ names: ['A', 'B', 'C'], pos: 2, at: 1000 });
    expect(wheelRemaining(one.config)).toEqual([0, 1]);
    expect(ffaSpin(one, 2, 2000)).toBe(one); // already placed
    const done = ffaSpin(one, 1, 2000); // B is number 2, A is left: number 3
    expect(done.config.names).toEqual(['C', 'B', 'A']);
    expect(done.config.ids).toEqual(['c', 'b', 'a']);
    expect(done.config.wheelDone).toBe(true);
    expect(ffaView(done).pendingStart).toBe(false);
    expect(ffaView(play(done, D20)).legWinners).toEqual([0]); // C throws first
    expect(ffaSpin(done, 0, 3000)).toBe(done);
  });

  it('skipping places the rest in the given random order, only after the first spin', async () => {
    const { ffaSpin, ffaSkipWheel } = await import('./ffa.ts');
    const g = newFfa({ ...config, wheel: true, names: ['A', 'B', 'C', 'D'] });
    expect(ffaSkipWheel(g, [3, 2, 1, 0])).toBe(g); // nobody placed yet
    const one = ffaSpin(g, 1, 1); // B first
    expect(ffaSkipWheel(one, [0, 2])).toBe(one); // wrong length
    const skipped = ffaSkipWheel(one, [3, 0, 2]);
    expect(skipped.config.names).toEqual(['B', 'D', 'A', 'C']);
    expect(skipped.config.wheelDone).toBe(true);
    expect(skipped.config.spin).toBeUndefined();
  });

  it('a wheel game spins again on restart; reordering works only before the first dart and not during the wheel', async () => {
    const { ffaSpin, ffaRestart, ffaReorder, shuffled } = await import('./ffa.ts');
    const spun = ffaSpin(ffaSpin(newFfa({ ...config, wheel: true }), 0, 1), 1, 2);
    expect(ffaView(ffaRestart(play(spun, S1))).pendingStart).toBe(true);
    expect(ffaReorder(newFfa({ ...config, wheel: true }), [2, 1, 0]).config.names).toEqual(['A', 'B', 'C']);
    const r = ffaReorder(spun, [2, 0, 1]);
    expect(r.config.names).toEqual(['C', 'A', 'B']);
    expect(ffaReorder(spun, [0, 0, 1])).toBe(spun);
    const played = play(spun, S1);
    expect(ffaReorder(played, [2, 0, 1])).toBe(played);
    expect(shuffled(8, () => 0).sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('free-for-all nicknames', () => {
  it('the screens use the nickname when there is one, and it follows the player through the wheel and reorders', async () => {
    const { ffaLabels, ffaSpin, ffaReorder } = await import('./ffa.ts');
    const g = newFfa({ ...config, nicknames: ['', 'Bobby', ''], wheel: true });
    expect(ffaLabels(g.config)).toEqual(['A', 'Bobby', 'C']);
    const one = ffaSpin(g, 1, 1);
    expect(one.config.spin!.names).toEqual(['A', 'Bobby', 'C']);
    const done = ffaSpin(one, 0, 2); // Bobby, A, C
    expect(done.config.names).toEqual(['B', 'A', 'C']);
    expect(ffaLabels(done.config)).toEqual(['Bobby', 'A', 'C']);
    expect(ffaLabels(ffaReorder(done, [2, 1, 0]).config)).toEqual(['C', 'A', 'Bobby']);
  });
});

describe('bed and breakfast', () => {
  const visit = (darts: [number, number][]) => ({ visitIndex: 0, playerId: '0', darts: darts.map(([segment, multiplier]) => ({ segment, multiplier })), scoreBefore: 501, scored: darts.reduce((a, [s, m]) => a + s * m, 0), bust: false, checkout: false, complete: true });
  const meme = (darts: [number, number][]) => { const v = visit(darts); return detectMeme({ visits: [v] }, v); };
  it('needs single 1, 5 and 20 in any order', () => {
    expect(meme([[5, 1], [20, 1], [1, 1]])).toBe('BED_AND_BREAKFAST');
    expect(meme([[13, 1], [13, 1], [0, 0]])).not.toBe('BED_AND_BREAKFAST');
    expect(meme([[10, 2], [5, 1], [1, 1]])).not.toBe('BED_AND_BREAKFAST');
  });
});

describe('memes on a checkout', () => {
  const meme = (darts: [number, number][]) => {
    const scored = darts.reduce((a, [s, m]) => a + s * m, 0);
    const v = { visitIndex: 0, playerId: '0', darts: darts.map(([segment, multiplier]) => ({ segment, multiplier })), scoreBefore: scored, scored, bust: false, checkout: true, complete: true };
    return detectMeme({ visits: [v] }, v);
  };
  it('only a special finish brings one', () => {
    expect(meme([[20, 3], [20, 3], [50, 1]])).toBe('BIG_FISH');
    expect(meme([[20, 3], [20, 3], [20, 2]])).toBe('BIG_CHECKOUT');
    expect(meme([[1, 1], [50, 1]])).toBe('BULL_FINISH');
    expect(meme([[1, 1], [1, 2]])).toBe('MADHOUSE');
    expect(meme([[17, 1], [18, 1], [16, 2]])).toBeNull(); // 67
    expect(meme([[8, 1], [8, 1], [8, 2]])).toBeNull(); // three of a kind
  });
});

describe('checkout rate and best leg', () => {
  it('counts darts thrown at a double, the winning dart included, and the fewest darts in a won leg', async () => {
    const { summarizeFfa, ffaTotals } = await import('./ffaHistory.ts');
    const { createEmptyState } = await import('./state.ts');
    const M = { segment: 0, multiplier: 0 } as const;
    const cfg: FfaConfig = { names: ['Ann', 'Bob'], startingScore: 40, mode: 'DOUBLE_OUT', legsToWin: 1, ids: ['a', 'b'] };
    const state = { ...createEmptyState(), meta: { id: 'm', name: 'x', createdAt: 1, kind: 'FFA' as const, ranked: true }, ffa: play(newFfa(cfg), M, M, M, M, M, M, D20) };
    const [ann] = summarizeFfa(state)!.players;
    expect(ann).toMatchObject({ doubleDarts: 4, checkouts: 1, bestLeg: 4 });
    expect(ffaTotals([summarizeFfa(state)!])[0]).toMatchObject({ checkoutPct: 25 });
    const single = { ...state, ffa: play(newFfa({ ...cfg, mode: 'STRAIGHT_OUT' }), M, M, M, M, M, M, D20) };
    expect(summarizeFfa(single)!.players[0]).toMatchObject({ doubleDarts: 0 });
  });
});

describe('caller names the next player', () => {
  it('says who is next unless "you require" already does, and can be switched off', async () => {
    const { ffaCallerLines } = await import('./caller.ts');
    const { createEmptyState } = await import('./state.ts');
    const g = play(newFfa({ ...config, startingScore: 501 }), T20, S1, S1);
    const visit = ffaView(g).lastCompleted!.visit;
    const base = createEmptyState();
    expect(ffaCallerLines(base, g, visit)).toEqual(['62', 'B, your throw']);
    const off = { ...base, settings: { ...base.settings, visibility: { ...base.settings.visibility, callNext: false } } };
    expect(ffaCallerLines(off, g, visit)).toEqual(['62']);
    const finish = play(newFfa({ ...config, startingScore: 100 }), T20, S1, S1);
    expect(ffaCallerLines(base, finish, ffaView(finish).lastCompleted!.visit)[1]).toBe('B, you require 100');
  });
});

describe('free-for-all bull-off', () => {
  it('holds the scoring, seats everyone by distance, can be undone or skipped, and comes back on Play again', () => {
    const start = newFfa({ ...config, bullStart: true, ids: ['a', 'b', 'c'] });
    expect(ffaView(start).pendingStart).toBe(true);
    expect(ffaThrow(start, T20)).toBe(start);
    const two = ffaBull(ffaBull(start, { x: 0.3, y: 0 }), { x: 0.2, y: 0 });
    expect(ffaUndo(two).config.bullOff).toHaveLength(1);
    expect(ffaBull(two, { x: NaN, y: 0 })).toBe(two);
    const done = ffaBull(two, { x: 0, y: 0.1 });
    expect(done.config).toMatchObject({ names: ['C', 'B', 'A'], ids: ['c', 'b', 'a'] });
    expect(ffaView(done).pendingStart).toBe(false);
    expect(ffaBull(done, { x: 0, y: 0 })).toBe(done);
    expect(ffaView(ffaReorder(two, [0, 1, 2]))).toMatchObject({ pendingStart: false, current: 0 });
    expect(ffaRestart(ffaThrow(done, T20)).config).toMatchObject({ names: ['C', 'B', 'A'], bullOff: [] });
  });

  it('keeps where an AutoDarts dart landed, and drops a position that makes no sense', () => {
    const g = newFfa({ ...config, startingScore: 501 });
    expect(ffaThrow(g, { segment: 20, multiplier: 3, x: 0.01234, y: -0.6 }).darts).toEqual([{ segment: 20, multiplier: 3, x: 0.012, y: -0.6 }]);
    expect(ffaThrow(g, { segment: 20, multiplier: 1, x: NaN, y: 0 }).darts).toEqual([{ segment: 20, multiplier: 1 }]);
    expect(ffaThrow(g, { segment: 0, multiplier: 0, x: 9, y: 0 }).darts).toEqual([{ segment: 0, multiplier: 0 }]);
  });
});
