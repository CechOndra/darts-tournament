import { describe, expect, it } from 'vitest';
import type { LibraryItem } from './library.ts';
import { MATCH_RULES, oneOffSetup, rematchState, sideName } from './oneOff.ts';
import { tournamentReducer } from './reducer.ts';
import { buildTournament } from './tournament.ts';

const library: LibraryItem[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, kind: 'PLAYER', name: id.toUpperCase(), futPhotoDataUrl: 'data:big' }));
const setup = (sides: string[][], ranked = true) =>
  oneOffSetup({ id: 'm-1', createdAt: 1, sides: sides.map((playerIds) => ({ teamId: '', playerIds })), library, format: 'BO3', rules: MATCH_RULES, ranked });

describe('one-off match', () => {
  it('builds exactly one match between two sides, remembering who played', () => {
    const state = buildTournament(setup([['a', 'b'], ['c', 'd']], false));
    expect(state.meta).toMatchObject({ kind: 'MATCH', ranked: false, name: 'A & B vs C & D' });
    expect(state.matches).toHaveLength(1);
    expect(state.matches[0]).toMatchObject({ format: 'BO3', status: 'SCHEDULED' });
    expect(Object.values(state.players).map((p) => p.libraryId)).toEqual(['a', 'b', 'c', 'd']);
    expect(Object.values(state.players).some((p) => p.futPhotoDataUrl)).toBe(false);
    expect(state.settings.cards.mode).toBe('OFF');
    expect(tournamentReducer(state, { type: 'START_MATCH', matchId: state.matches[0]!.id, at: 2 }).live?.phase).toBe('PRE_MATCH');
  });

  it('uses typed team names and falls back to the player names', () => {
    const sides = [['a', 'b'], ['c', 'd']].map((playerIds) => ({ teamId: '', playerIds }));
    const named = buildTournament(oneOffSetup({ id: 'm-3', createdAt: 1, sides, library, format: 'BO3', rules: MATCH_RULES, ranked: true, teamNames: ['The Bulls', '  '] }));
    expect(named.teams.map((t) => t.name)).toEqual(['The Bulls', 'C & D']);
    expect(sideName(undefined, ['Anna', 'Ben'], ['', 'Benny'])).toBe('Anna & Benny');
    expect(sideName(undefined, ['Alexandra Novotná', 'Bartoloměj Hůlek'])).toHaveLength(30);
  });

  it('rejects empty or doubled seats', () => {
    expect(() => setup([['a'], ['']])).toThrow();
    expect(() => setup([['a'], ['a']])).toThrow();
  });

  it('keeps the four-team minimum for tournaments', () => {
    const { match: _match, ...tournament } = setup([['a'], ['b']]);
    expect(() => buildTournament(tournament)).toThrow(/between 4 and/);
  });

  it('rematch keeps the players and drops the darts', () => {
    const first = buildTournament(setup([['a'], ['b']]));
    const played = tournamentReducer(first, { type: 'START_MATCH', matchId: first.matches[0]!.id, at: 2 });
    const again = rematchState(played, 'm-2', 3);
    expect(again.meta).toMatchObject({ id: 'm-2', kind: 'MATCH', ranked: true });
    expect(again.live).toBeNull();
    expect(again.matches[0]!.status).toBe('SCHEDULED');
    expect(again.players).toEqual(first.players);
  });
});
