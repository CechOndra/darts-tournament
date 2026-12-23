import { describe, expect, it } from 'vitest';
import type { EngineAction } from './actions.ts';
import { BOARD_RADII, bullOffWinner, bullOrder } from './bullOff.ts';
import { DEFAULT_RULES, DEFAULT_STRUCTURE } from './defaults.ts';
import { tournamentReducer } from './reducer.ts';
import { upNextMatch } from './selectors.ts';
import type { TournamentState } from './state.ts';
import { buildTournament } from './tournament.ts';

const run = (s: TournamentState, ...actions: EngineAction[]) => actions.reduce(tournamentReducer, s);

function started(): TournamentState {
  const s = buildTournament({
    id: 't',
    name: 'Test',
    createdAt: 1,
    structure: { ...structuredClone(DEFAULT_STRUCTURE), teamCount: 4, groupCount: 1, mode: 'GROUPS_ONLY', groupFormat: 'BO1' },
    rules: { ...structuredClone(DEFAULT_RULES), firstThrowRule: 'CLOSEST_TO_BULL_1P' },
    roster: [],
  });
  return run(s, { type: 'START_MATCH', matchId: upNextMatch(s)!.id, at: 1 });
}
const setup = (s: TournamentState) => s.live!.legSetups[0]!;

describe('bull-off on the drawn board', () => {
  it('closest dart wins; both in the inner bull is a re-throw', () => {
    expect(bullOffWinner({ home: [{ x: 0.2, y: 0 }], away: [{ x: 0, y: 0.05 }] })).toBe('away');
    expect(bullOffWinner({ home: [{ x: 0.01, y: 0 }], away: [{ x: 0, y: BOARD_RADII.innerBull / 2 }] })).toBe('TIE');
    expect(bullOffWinner({ home: [{ x: 0.5, y: 0 }, { x: 0.03, y: 0 }], away: [{ x: 0.1, y: 0 }] })).toBe('home');
  });

  it('decides the starter once both sides entered, then play can begin', () => {
    let s = started();
    s = run(s, { type: 'BULL_OFF_DART', legIndex: 0, side: 'home', x: 0.3, y: 0 });
    expect(setup(s).firstTeam).toBeNull();
    // A second dart for a side that already threw is ignored.
    expect(run(s, { type: 'BULL_OFF_DART', legIndex: 0, side: 'home', x: 0, y: 0 })).toEqual(s);
    s = run(s, { type: 'BULL_OFF_DART', legIndex: 0, side: 'away', x: 0, y: 0.1 }, { type: 'BEGIN_PLAY' });
    expect(setup(s)).toMatchObject({ firstTeam: 'away', resolvedBy: 'BULL_UP' });
    expect(s.live!.phase).toBe('IN_PROGRESS');
  });

  it('a tie clears the darts for a re-throw; undo takes back a dart', () => {
    let s = started();
    s = run(s, { type: 'BULL_OFF_DART', legIndex: 0, side: 'home', x: 0, y: 0 }, { type: 'BULL_OFF_DART', legIndex: 0, side: 'away', x: 0.01, y: 0 });
    expect(setup(s)).toMatchObject({ firstTeam: null, bullOff: {}, bullOffTies: 1 });
    s = run(s, { type: 'BULL_OFF_DART', legIndex: 0, side: 'home', x: 0.2, y: 0.2 }, { type: 'BULL_OFF_UNDO', legIndex: 0, side: 'home' });
    expect(setup(s).bullOff?.home).toEqual([]);
  });
});

describe('free-for-all bull-off', () => {
  const at = (x: number) => ({ x, y: 0 });
  it('orders by distance; level players throw again for their own places only', () => {
    expect(bullOrder(3, []).next).toBe(0);
    expect(bullOrder(3, [at(0.3), at(0.1), at(-0.2)])).toMatchObject({ order: [1, 2, 0], next: null });
    // A and C share the inner bull, B and D are equally far: two rounds more.
    const first = [at(0.01), at(0.2), at(0), at(-0.2)];
    expect(bullOrder(4, first)).toMatchObject({ group: [0, 2], next: 0, place: 1, again: true });
    expect(bullOrder(4, [...first, at(0.5), at(0.4)])).toMatchObject({ order: [2, 0, 1, 3], group: [1, 3], next: 1, place: 3 });
    expect(bullOrder(4, [...first, at(0.5), at(0.4), at(0.6), at(0.1)])).toMatchObject({ order: [2, 0, 3, 1], next: null });
  });
});
