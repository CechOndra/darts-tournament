import { expect, it } from 'vitest';
import { ffaThrow, ffaView, newFfa, type FfaConfig } from './ffa.ts';
import type { DartInput } from './scoring.ts';
import { averageReturns, tennisStats } from './tennisStats.ts';

const config: FfaConfig = { game: 'TENNIS', names: ['A', 'B'], startingScore: 0, mode: 'DOUBLE_OUT', legsToWin: 1, setsToWin: 2 };
const S = (segment: number): DartInput => ({ segment, multiplier: 1 });
const miss = Array.from({ length: 3 }, () => ({ segment: 0, multiplier: 0 }) as DartInput);
const ace = [S(17), ...miss];
/** Served, returned, and back again: the third ball is missed by the receiver, so the server wins it after 2 returns. */
const rally = [S(17), S(17), S(18), ...miss];
const stats = (...darts: DartInput[]) => tennisStats(config, ffaView(darts.reduce(ffaThrow, newFfa(config))));

it('counts aces, faults, points on the serve, breaks and darts on target for each player', () => {
  // A serves: ace, rally, fault, ace, ace. Then B serves and loses all four points: a break, and the match.
  const s = stats(...ace, ...rally, ...miss, ...ace, ...ace, ...miss, ...miss, ...miss, ...miss);
  expect(s.players[0]).toEqual({ points: 8, served: 5, servedWon: 4, aces: 3, faults: 1, breaks: 1, darts: 8, hits: 5 });
  expect(s.players[1]).toEqual({ points: 1, served: 4, servedWon: 0, aces: 0, faults: 4, breaks: 0, darts: 25, hits: 1 });
  expect(s.longest).toEqual({ returns: 2, winner: 0 });
  // One game is a set here.
  expect(s.games).toEqual([{ set: 0, points: 5, returns: 2 }, { set: 1, points: 4, returns: 0 }]);
  expect([averageReturns(s.games.slice(0, 1)), averageReturns(s.games.slice(1)), averageReturns(s.games)]).toEqual([0.4, 0, 2 / 9]);
});

it('a point that is still being played does not count yet', () => {
  expect(stats(S(17), S(17), S(18))).toMatchObject({ games: [], longest: null, players: [{ points: 0, hits: 2 }, { points: 0, hits: 1 }] });
  expect(averageReturns([])).toBe(0);
});
