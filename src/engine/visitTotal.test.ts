import { describe, expect, it } from 'vitest';
import { dartPoints } from './scoring.ts';
import { visitPlan } from './visitTotal.ts';

const sum = (d: { segment: number; multiplier: 0 | 1 | 2 | 3 }[]) => d.reduce((s, x) => s + dartPoints(x), 0);

const M = { segment: 0, multiplier: 0 };

describe('visitPlan', () => {
  it('splits a normal visit into 3 darts, nothing to ask', () => {
    const p = visitPlan(100, 501, 'DOUBLE_OUT')!;
    expect(p.options).toHaveLength(1);
    expect(p.options[0]!.darts).toHaveLength(3);
    expect(sum(p.options[0]!.darts)).toBe(100);
  });
  it('0 is three misses', () => expect(sum(visitPlan(0, 200, 'DOUBLE_OUT')!.options[0]!.darts)).toBe(0));
  it('finishing from a double: every dart is at the double', () => {
    const p = visitPlan(40, 40, 'DOUBLE_OUT')!;
    expect(p.options.map((o) => o.label)).toEqual(['1 dart · 1 at double', '2 darts · 2 at double', '3 darts · 3 at double']);
    expect(p.options[2]!.darts).toEqual([M, M, { segment: 20, multiplier: 2 }]);
  });
  it('finishing 70 in 2 darts can have wasted darts first', () => {
    const p = visitPlan(70, 70, 'DOUBLE_OUT')!;
    expect(p.options.map((o) => o.label)).toEqual(['2 darts · 1 at double', '3 darts · 1 at double', '3 darts · 2 at double']);
    expect(p.options[1]!.darts[0]).toEqual(M); // wasted dart comes before the route
    expect(p.options[2]!.darts[1]).toEqual(M); // a missed double sits right before the finishing one
    p.options.forEach((o) => expect(sum(o.darts)).toBe(70));
  });
  it('a 3-dart finish has nothing to ask', () => {
    const p = visitPlan(170, 170, 'DOUBLE_OUT')!;
    expect(p.options).toHaveLength(1);
    expect(p.options[0]!.darts[2]).toEqual({ segment: 50, multiplier: 1 });
  });
  it('missing a double asks, and the misses come last', () => {
    const p = visitPlan(60, 100, 'DOUBLE_OUT')!; // leaves 40
    expect(p.options.map((o) => o.label)).toEqual(['0 at double', '1 at double', '2 at double']);
    expect(p.options[2]!.darts).toEqual([{ segment: 20, multiplier: 3 }, M, M]);
    expect(p.options[1]!.darts[0]).toEqual(M);
  });
  it('rejects too high, impossible and dead-score totals', () => {
    expect(visitPlan(60, 40, 'DOUBLE_OUT')).toBeNull();
    expect(visitPlan(179, 501, 'DOUBLE_OUT')).toBeNull();
    expect(visitPlan(39, 40, 'DOUBLE_OUT')).toBeNull(); // leaves 1
    expect(visitPlan(169, 169, 'DOUBLE_OUT')).toBeNull(); // no finish
  });
});
