import { describe, expect, it } from 'vitest';
import { dartPoints } from './scoring.ts';
import { visitPlan } from './visitTotal.ts';

const sum = (d: { segment: number; multiplier: 0 | 1 | 2 | 3 }[]) => d.reduce((s, x) => s + dartPoints(x), 0);

describe('visitPlan', () => {
  it('splits a normal visit into 3 darts, nothing to ask', () => {
    const p = visitPlan(100, 501, 'DOUBLE_OUT')!;
    expect(p.doubles).toEqual([0]);
    expect(p.darts(0)).toHaveLength(3);
    expect(sum(p.darts(0))).toBe(100);
  });
  it('0 is three misses', () => expect(sum(visitPlan(0, 200, 'DOUBLE_OUT')!.darts(0))).toBe(0));
  it('a finish asks how many darts went at the double', () => {
    const p = visitPlan(40, 40, 'DOUBLE_OUT')!;
    expect(p.doubles).toEqual([1, 2, 3]);
    expect(p.darts(3)).toHaveLength(3);
    expect(sum(p.darts(3))).toBe(40);
    expect(p.darts(3)[2]).toEqual({ segment: 20, multiplier: 2 });
  });
  it('a 3-dart finish has nothing to ask', () => {
    const p = visitPlan(170, 170, 'DOUBLE_OUT')!;
    expect(p.doubles).toEqual([1]);
    expect(p.darts(1)[2]).toEqual({ segment: 50, multiplier: 1 });
  });
  it('missing a double asks, and the misses come last', () => {
    const p = visitPlan(60, 100, 'DOUBLE_OUT')!; // leaves 40
    expect(p.doubles).toEqual([0, 1, 2]);
    expect(p.darts(2)).toEqual([{ segment: 20, multiplier: 3 }, { segment: 0, multiplier: 0 }, { segment: 0, multiplier: 0 }]);
    expect(p.darts(1)[0]).toEqual({ segment: 0, multiplier: 0 });
  });
  it('rejects too high, impossible and dead-score totals', () => {
    expect(visitPlan(60, 40, 'DOUBLE_OUT')).toBeNull();
    expect(visitPlan(179, 501, 'DOUBLE_OUT')).toBeNull();
    expect(visitPlan(39, 40, 'DOUBLE_OUT')).toBeNull(); // leaves 1
    expect(visitPlan(169, 169, 'DOUBLE_OUT')).toBeNull(); // no finish
  });
});
