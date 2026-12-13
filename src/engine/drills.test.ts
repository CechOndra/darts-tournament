import { describe, expect, it } from 'vitest';
import { bestRecords, drillLabel, randomMix, pickRandomTargets, drillThrow, drillUndo, drillView, finishableNumbers, newDrill, pickTargets, type DrillConfig, type DrillSession } from './drills.ts';
import type { DartInput } from './scoring.ts';

const S = (segment: number, multiplier: 0 | 1 | 2 | 3 = 1): DartInput => ({ segment, multiplier });
const play = (s: DrillSession, ...d: DartInput[]) => d.reduce(drillThrow, s);

describe('around the clock', () => {
  it('moves on only when the target is hit, bull last (outer or inner), and counts darts', () => {
    let s = newDrill({ kind: 'CLOCK' });
    s = play(s, S(1), S(5), S(2, 3)); // 1 hit, miss, 2 (treble counts)
    expect(drillView(s).prompt).toBe('3');
    expect(drillView(s).detail).toBe('2 of 21 hit');
    for (let t = 3; t <= 20; t++) s = play(s, S(t));
    expect(drillView(s).prompt).toBe('Bull');
    s = play(s, S(50));
    const v = drillView(s);
    expect(v.done).toBe(true);
    expect(v.result).toMatchObject({ darts: 22, headline: '22 darts', lowerIsBetter: true });
    expect(drillThrow(s, S(1))).toBe(s);
  });
});

describe('checkout practice', () => {
  const cfg: DrillConfig = { kind: 'CHECKOUT', min: 20, max: 50, darts: 3, mode: 'DOUBLE_OUT', attempts: 3 };
  it('only picks numbers that can be finished, inside the range, never twice in a row', () => {
    const t = pickTargets(cfg as Extract<DrillConfig, { kind: 'CHECKOUT' }>);
    expect(t).toHaveLength(3);
    expect(t.every((n) => n >= 20 && n <= 50)).toBe(true);
    expect(t[0]).not.toBe(t[1]);
    // 169 cannot be finished in 2 darts or 1 dart, so the range gives nothing
    expect(finishableNumbers(169, 169, 3, 'DOUBLE_OUT')).toEqual([]);
    expect(finishableNumbers(170, 170, 1, 'DOUBLE_OUT')).toEqual([]);
    expect(finishableNumbers(40, 40, 1, 'DOUBLE_OUT')).toEqual([40]);
    expect(finishableNumbers(41, 41, 1, 'SINGLE_DOUBLE_OUT')).toEqual([]);
  });
  it('counts finishes, a bust or running out of darts as a miss, and tracks the streak', () => {
    const s0: DrillSession = { config: cfg, targets: [40, 32, 16], darts: [] };
    let s = play(s0, S(20, 2)); // 40 out with D20
    expect(drillView(s).prompt).toBe('32');
    s = play(s, S(20), S(20)); // 32: 20 leaves 12, the next 20 busts, which ends the attempt as a miss
    expect(drillView(s).prompt).toBe('16');
    s = play(s, S(8, 2));
    const v = drillView(s);
    expect(v.done).toBe(true);
    expect(v.result.headline).toBe('2/3 finished');
    expect(v.result.stats).toContainEqual(['Best streak', '1']);
  });
  it('single out also finishes on a single', () => {
    const s = play({ config: { ...cfg, mode: 'SINGLE_DOUBLE_OUT' }, targets: [20], darts: [] }, S(20));
    expect(drillView(s).result.headline).toBe('1/1 finished');
  });
  it('undo takes the last dart back, also across an attempt', () => {
    let s: DrillSession = { config: cfg, targets: [40, 32, 16], darts: [] };
    s = play(s, S(20, 2));
    expect(drillView(s).prompt).toBe('32');
    s = drillUndo(s);
    expect(drillView(s).prompt).toBe('40');
  });
  it('counts a dart limit of 1', () => {
    const s = play({ config: { ...cfg, darts: 1 }, targets: [40, 36], darts: [] }, S(20), S(18, 2));
    expect(drillView(s).result.headline).toBe('1/2 finished');
  });
});

describe('random target drill', () => {
  it('follows the double chance: never at 0, always at 100, and needs the exact ring', () => {
    const ring = (chance: number) => pickRandomTargets({ kind: 'RANDOM', darts: 200, doubleChance: chance }).map((t) => t % 10);
    expect(ring(0).every((m) => m === 3)).toBe(true);
    expect(ring(100).every((m) => m === 2)).toBe(true);
    const mixed = ring(25).filter((m) => m === 2).length;
    expect(mixed).toBeGreaterThan(20);
    expect(mixed).toBeLessThan(90);
    const s: DrillSession = { config: { kind: 'RANDOM', darts: 3, doubleChance: 50 }, targets: [173, 92, 203], darts: [] };
    expect(drillView(s).prompt).toBe('T17');
    const done = play(s, S(17, 3), S(9), S(20, 2));
    expect(drillView(done).done).toBe(true);
    expect(drillView(done).result.headline).toBe('1/3 hit');
    expect(drillView(done).result.stats).toContainEqual(['Doubles', '0 of 1']);
    expect(drillView(done).result.stats).toContainEqual(['Trebles', '1 of 2']);
  });
});

describe('best records', () => {
  const rec = (label: string, metric: number, lowerIsBetter: boolean) => ({ playerId: 'p', playerName: 'P', config: { kind: 'CLOCK' } as const, label, finishedAt: 1, headline: '', stats: [], metric, lowerIsBetter });
  it('keeps the best per setup, lower or higher depending on the drill', () => {
    const best = bestRecords([rec('clock', 40, true), rec('clock', 31, true), rec('co', 0.4, false), rec('co', 0.7, false), rec('co', 0.5, false)]);
    expect(best.map((b) => [b.label, b.metric])).toEqual([['clock', 31], ['co', 0.7]]);
  });
});

describe('scoring drill and free leg', () => {
  it('counts hits and points, treble mode counts only trebles, and ends after the visits', () => {
    let s = newDrill({ kind: 'SCORING', target: 20, visits: 2 });
    s = play(s, S(20, 3), S(20), S(5), S(1), S(20, 2), S(19));
    const v = drillView(s);
    expect(v.done).toBe(true);
    expect(v.result.headline).toBe('3/6 hits, 145 pts');
    let t = newDrill({ kind: 'SCORING', target: 'TREBLES', visits: 1 });
    t = play(t, S(20, 3), S(19, 3), S(5));
    expect(drillView(t).result.stats).toContainEqual(['Hits', '2 of 3']);
  });
  it('a free leg finishes on a double and reports the average', () => {
    let s = newDrill({ kind: 'LEG', startingScore: 101, mode: 'DOUBLE_OUT' });
    s = play(s, S(20, 3), S(11, 3), S(4, 2)); // 60 + 33 + 8 = 101
    const v = drillView(s);
    expect(v.done).toBe(true);
    expect(v.result).toMatchObject({ headline: '3 darts', metric: 3 });
  });
  it('names each setup', () => {
    expect(drillLabel({ kind: 'CHECKOUT', min: 50, max: 100, darts: 2, mode: 'SINGLE_DOUBLE_OUT', attempts: 10 })).toBe('Checkout 50-100, 2 darts, single or double out');
  });
});

describe('random targets, several darts each', () => {
  const cfg = { kind: 'RANDOM' as const, darts: 2, doubleChance: 0, tripleChance: 0, perTarget: 3 };
  it('keeps the target for 3 darts, marks each hit or miss, then moves on', () => {
    const s: DrillSession = { config: cfg, targets: [51, 202], darts: [] };
    expect(drillView(s)).toMatchObject({ prompt: 'S5', aim: [{ segment: 5, ring: 1 }], marks: [] });
    const two = play(s, S(5), S(5, 3));
    expect(drillView(two)).toMatchObject({ prompt: 'S5', marks: [true, false] });
    const next = play(two, S(5));
    expect(drillView(next)).toMatchObject({ prompt: 'D20', marks: [], detail: 'Target 2 of 2 · 2 hit so far' });
    const done = play(next, S(20, 2), S(0, 0), S(20, 2));
    expect(drillView(done).result.headline).toBe('4/6 hit');
    expect(drillView(done).result.stats).toContainEqual(['Singles', '2 of 3']);
  });
  it('mixes rings by the chances: singles only, and doubles plus trebles', () => {
    expect(pickRandomTargets({ ...cfg, darts: 50 }).every((t) => t % 10 === 1)).toBe(true);
    expect(randomMix({ ...cfg, doubleChance: 30, tripleChance: 50 })).toEqual([20, 30, 50]);
    expect(randomMix({ kind: 'RANDOM', darts: 1, doubleChance: 25 })).toEqual([0, 25, 75]); // older saved drill
    expect(drillLabel({ ...cfg, doubleChance: 30, tripleChance: 50 })).toBe('Random targets, 2 x 3 darts, 20% singles / 30% doubles / 50% trebles');
  });
  it('asks only for trebles from T7 up when set, doubles and singles stay 1-20', () => {
    const t = pickRandomTargets({ ...cfg, darts: 300, doubleChance: 30, tripleChance: 50, trebleMin: 7 });
    const seg = (m: number) => t.filter((x) => x % 10 === m).map((x) => Math.floor(x / 10));
    expect(Math.min(...seg(3))).toBe(7);
    expect(Math.max(...seg(3))).toBe(20);
    expect(Math.min(...seg(2))).toBe(1);
    expect(drillLabel({ ...cfg, tripleChance: 50, trebleMin: 7 })).toContain('T7+ only');
  });
  it('counts streaks, and with any ring a treble on a single target hits for 3 points', () => {
    const t = { config: { ...cfg, perTarget: 1 }, targets: [51, 61, 71, 81], darts: [] };
    expect(drillView(play(t, S(5), S(6))).detail).toContain('2 in a row');
    const plain = play(t, S(5), S(6), S(7, 3));
    expect(drillView(plain).detail).not.toContain('in a row');
    expect(drillView(play(plain, S(8))).result.stats).toContainEqual(['Best streak', '2']);
    const any = play({ ...t, config: { ...t.config, anyRing: true } }, S(5), S(6), S(7, 3), S(8, 2));
    expect(drillView(any).result).toMatchObject({ headline: '4/4 hit, 7 pts', metric: 7 });
    expect(drillView(any).result.stats).toContainEqual(['Best streak', '4']);
  });
  it('keeps every dart with its target for the 1-dart strip', () => {
    const s = play({ config: { ...cfg, perTarget: 1 }, targets: [51, 202], darts: [] }, S(5), S(1));
    expect(drillView(s).history).toEqual([{ target: 'S5', hit: true }, { target: 'D20', hit: false }]);
  });
});

it('with 4+ darts a checkout drill may give bogey numbers like 169', () => {
  expect(finishableNumbers(165, 170, 3, 'DOUBLE_OUT')).toEqual([167, 170]);
  expect(finishableNumbers(165, 170, 6, 'DOUBLE_OUT')).toEqual([165, 166, 167, 168, 169, 170]);
});
