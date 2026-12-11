import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyState, type TournamentState } from '../../engine/state.ts';
import { ALL, readSeat, writeSeat } from './RemoteSeat.tsx';

const store = new Map<string, string>();
globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } as Storage;

const match = (id: string, names: [string, string]): TournamentState =>
  ({ ...createEmptyState(), meta: { id, name: '', createdAt: 0, kind: 'MATCH', remote: true }, teams: names.map((name, i) => ({ id: `t${i}`, name })) }) as unknown as TournamentState;

describe('remote seat memory', () => {
  beforeEach(() => store.clear());
  it('keeps the side for the same match and for a rematch of the same players', () => {
    writeSeat(match('m1', ['Alfa', 'Beta']), 't1');
    expect(readSeat(match('m1', ['Alfa', 'Beta']))).toBe('t1');
    expect(readSeat(match('m2', ['Alfa', 'Beta']))).toBe('t1');
  });
  it('asks again in a new match with other players', () => {
    writeSeat(match('m1', ['Alfa', 'Beta']), 't1');
    expect(readSeat(match('m3', ['Alfa', 'Gama']))).toBeNull();
    writeSeat(match('m1', ['Alfa', 'Beta']), ALL);
    expect(readSeat(match('m3', ['Alfa', 'Gama']))).toBeNull();
  });
});
