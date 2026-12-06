import { describe, expect, it } from 'vitest';
import { filterRecords, headToHead, playerTotals, summarize, trashPlan, type MatchRecord } from './history.ts';
import { MATCH_RULES, oneOffSetup } from './oneOff.ts';
import { simulateMatches } from './simulate.ts';
import { buildTournament } from './tournament.ts';

const library = ['a', 'b'].map((id) => ({ id, kind: 'PLAYER' as const, name: id.toUpperCase() }));
const fresh = () => {
  const s = buildTournament(
    oneOffSetup({ id: 'm', createdAt: 1000, sides: [{ teamId: '', playerIds: ['a'] }, { teamId: '', playerIds: ['b'] }], library, format: 'BO3', rules: MATCH_RULES, ranked: true }),
  );
  s.meta!.isTest = true;
  return s;
};

describe('match history', () => {
  it('summarizes only finished matches, by library player', () => {
    expect(summarize(fresh())).toEqual([]);
    const r = summarize(simulateMatches(fresh(), 1))[0]!;
    expect(r.players.map((p) => p.id)).toEqual(['a', 'b']);
    expect(Math.max(...r.legs)).toBe(2);
    expect(r.legs[r.winner]).toBe(2);
    // Whoever won two 501 legs scored at least 1002 points.
    expect(r.players[r.winner]!.points).toBeGreaterThanOrEqual(1002);
    expect(r).toMatchObject({ ranked: true, power: false, startingScore: 501, perSide: 1 });
    // Every leg was won with a checkout, so the winner has chances at doubles and a best leg in 1v1.
    const w = r.players[r.winner]!;
    expect(w.checkouts).toBe(r.legs[r.winner]);
    expect(w.doubleDarts).toBeGreaterThanOrEqual(w.checkouts);
    expect(w.bestLeg).toBeGreaterThanOrEqual(9);
    expect(filterRecords([r], { days: 0, type: 'ALL', power: false, startingScore: 301 }, 2000)).toEqual([]);
  });

  it('counts tournament games as ranked, but never test tournaments', () => {
    const setup = oneOffSetup({ id: 't', createdAt: 1000, sides: [{ teamId: '', playerIds: ['a'] }, { teamId: '', playerIds: ['b'] }], library, format: 'BO3', rules: MATCH_RULES, ranked: false });
    const { match: _oneOff, ...tournament } = setup;
    const s = buildTournament({ ...tournament, structure: { ...setup.structure, teamCount: 4, mode: 'GROUPS_ONLY' } });
    s.meta!.isTest = true;
    const played = simulateMatches(s, 2);
    expect(summarize(played)).toEqual([]);
    delete played.meta!.isTest;
    const records = summarize(played);
    expect(records).toHaveLength(2);
    expect(new Set(records.map((r) => r.id)).size).toBe(2);
    expect(records[0]).toMatchObject({ ranked: true, tournament: { id: 't' } });
    const all = { days: 0, type: 'ALL', power: false } as const;
    expect(filterRecords(records, { ...all, source: 'MATCHES' }, 1000)).toEqual([]);
    expect(filterRecords(records, { ...all, source: 'TOURNAMENTS' }, 1000)).toHaveLength(2);
    expect(filterRecords(records, { ...all, excluded: ['t'] }, 1000)).toEqual([]);
  });

  const line = (id: string, side: 0 | 1, points: number) => ({ id, name: id, side, darts: 30, points, highestVisit: 100, maximums: 0, highestCheckout: 40, doubleDarts: 0, checkouts: 0, bestLeg: null });
  const record = (patch: Partial<MatchRecord>): MatchRecord => ({
    id: 'x', name: 'x', at: 0, ranked: true, power: false, startingScore: 501, perSide: 1, legs: [2, 1], winner: 0, players: [line('a', 0, 600), line('b', 1, 300)], ...patch,
  });

  it('keeps power, fun and old matches out of the numbers', () => {
    const day = 86_400_000;
    const all = [record({ id: '1', at: 100 * day }), record({ id: '2', power: true }), record({ id: '3', ranked: false, at: 100 * day }), record({ id: '4', at: 0 })];
    const ids = (f: Parameters<typeof filterRecords>[1]) => filterRecords(all, f, 100 * day).map((r) => r.id);
    expect(ids({ days: 0, type: 'RANKED', power: false })).toEqual(['1', '4']);
    expect(ids({ days: 30, type: 'ALL', power: false })).toEqual(['1', '3']);
    expect(ids({ days: 0, type: 'RANKED', power: true })).toEqual(['2']);
  });

  it('totals and head-to-head ignore matches where the two were partners', () => {
    const partners = record({ id: 'p', players: [line('a', 0, 300), line('b', 0, 300), line('c', 1, 300)] });
    const records = [record({}), record({ winner: 1 }), partners];
    expect(playerTotals(records).find((t) => t.id === 'a')).toMatchObject({ matches: 3, wins: 2, average: 50 });
    const h = headToHead(records, 'a', 'b');
    expect(h.matches).toBe(2);
    expect([h.a!.wins, h.b!.wins]).toEqual([1, 1]);
    expect(h.a!.average).toBe(60);
  });

  it('auto-trashes only old fun matches and purges only after 30 days', () => {
    const day = 86_400_000;
    const m = (id: string, patch: object) => ({ id, isMatch: true, ranked: false, createdAt: 0, ...patch });
    const items = [m('fun', {}), m('ranked', { ranked: true }), m('live', {}), m('tournament', { isMatch: false }), m('recent', { trashedAt: 99 * day }), m('expired', { trashedAt: day })];
    const plan = trashPlan(items, 100 * day, 90, 'live');
    expect(plan.toTrash.map((i) => i.id)).toEqual(['fun']);
    expect(plan.toPurge.map((i) => i.id)).toEqual(['expired']);
    expect(trashPlan(items, 100 * day, 0, null).toTrash).toEqual([]);
  });
});
