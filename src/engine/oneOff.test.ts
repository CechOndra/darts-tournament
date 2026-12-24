import { describe, expect, it } from 'vitest';
import type { LibraryItem } from './library.ts';
import { computeMatchView } from './match.ts';
import { MATCH_RULES, oneOffSetup, rematchState, sideName } from './oneOff.ts';
import { tournamentReducer } from './reducer.ts';
import { buildTournament } from './tournament.ts';

const library: LibraryItem[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => ({ id, kind: 'PLAYER', name: id.toUpperCase(), futPhotoDataUrl: 'data:big' }));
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

  it('uneven sides take turns, each with its own rotation, and never count as ranked', () => {
    let state = buildTournament(setup([['a', 'b', 'c'], ['d', 'e', 'f', 'g']]));
    expect(state.teams.map((t) => t.playerIds.length)).toEqual([3, 4]);
    expect(state.meta!.ranked).toBe(false);
    const matchId = state.matches[0]!.id;
    state = tournamentReducer(state, { type: 'START_MATCH', matchId, at: 2 });
    state = tournamentReducer(state, { type: 'SET_LEG_START', legIndex: 0, firstTeam: 'home', resolvedBy: 'MANUAL' });
    state = tournamentReducer(state, { type: 'BEGIN_PLAY' });
    const order = Array.from({ length: 10 }, () => {
      const { playerId } = computeMatchView(state)!.turn!;
      for (let i = 0; i < 3; i++) state = tournamentReducer(state, { type: 'THROW_DART', id: `d${state.throws.length}`, segment: 1, multiplier: 1, at: 4 });
      return state.players[playerId]!.name;
    });
    expect(order.join('')).toBe('ADBECFAGBD');
    expect(rematchState(state, 'm-9', 5).teams.map((t) => t.playerIds.length)).toEqual([3, 4]);
    expect(buildTournament(setup([['a', 'b', 'c', 'd'], ['e']])).teams.map((t) => t.playerIds.length)).toEqual([4, 1]);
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
