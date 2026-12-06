import { evaluateDart, type DartInput } from './scoring.ts';
import type { CheckoutMode } from './types.ts';

/**
 * Free-for-all: 2-4 players, every one for themselves, first to `legsToWin` legs. Pure and event-sourced like the
 * drills: a game is its config plus the darts thrown, so undo is "drop the last dart" and nothing is stored.
 */
export const FFA_MAX_PLAYERS = 4;
export const FFA_MAX_LEGS = 7;

export interface FfaConfig {
  names: string[];
  startingScore: number;
  mode: CheckoutMode;
  legsToWin: number;
}

export interface FfaGame {
  config: FfaConfig;
  darts: DartInput[];
}

export interface FfaPlayerStats {
  legs: number;
  darts: number;
  points: number;
  /** 3-dart average over all legs. */
  average: number;
  highestVisit: number;
}

export interface FfaView {
  /** Index of the leg in play (0-based). */
  leg: number;
  remaining: number[];
  legsWon: number[];
  /** Whose turn it is (or the winner, once done). */
  current: number;
  /** Darts of the visit in progress. */
  visit: DartInput[];
  /** Last completed visit per player in this leg, for the scoreboard ("45", "BUST"). */
  lastVisit: ({ scored: number; bust: boolean } | null)[];
  /** Who won each finished leg. */
  legWinners: number[];
  winner: number | null;
  stats: FfaPlayerStats[];
}

export const newFfa = (config: FfaConfig): FfaGame => ({ config, darts: [] });

export function ffaView({ config, darts }: FfaGame): FfaView {
  const n = config.names.length;
  const zeros = () => Array.from({ length: n }, () => 0);
  const stats: FfaPlayerStats[] = config.names.map(() => ({ legs: 0, darts: 0, points: 0, average: 0, highestVisit: 0 }));
  const legWinners: number[] = [];
  let leg = 0;
  let remaining = Array.from({ length: n }, () => config.startingScore);
  let lastVisit: FfaView['lastVisit'] = Array.from({ length: n }, () => null);
  let current = 0;
  let visit: DartInput[] = [];
  let visitStart = config.startingScore;
  let winner: number | null = null;
  const legsWon = zeros();

  for (const d of darts) {
    if (winner !== null) break;
    const p = current;
    const r = evaluateDart(d, remaining[p]!, config.mode);
    visit.push(d);
    stats[p]!.darts++;
    if (r.outcome !== 'BUST') remaining[p] = r.remaining;
    const done = r.outcome !== 'SCORE' || visit.length === 3;
    if (!done) continue;
    const bust = r.outcome === 'BUST';
    const scored = bust ? 0 : visitStart - remaining[p]!;
    stats[p]!.points += scored;
    stats[p]!.highestVisit = Math.max(stats[p]!.highestVisit, scored);
    lastVisit[p] = { scored, bust };
    visit = [];
    if (r.outcome === 'CHECKOUT') {
      legsWon[p]!++;
      legWinners.push(p);
      if (legsWon[p]! >= config.legsToWin) {
        winner = p;
        break;
      }
      leg++;
      remaining = remaining.map(() => config.startingScore);
      lastVisit = lastVisit.map(() => null);
      current = leg % n; // the starter rotates each leg
    } else {
      current = (p + 1) % n;
    }
    visitStart = remaining[current]!;
  }
  for (const [i, s] of stats.entries()) {
    s.legs = legsWon[i]!;
    s.average = s.darts ? Math.round((s.points / s.darts) * 300) / 100 : 0;
  }
  return { leg, remaining, legsWon, current: winner ?? current, visit, lastVisit, legWinners, winner, stats };
}

export const ffaThrow = (g: FfaGame, d: DartInput): FfaGame => (ffaView(g).winner === null ? { ...g, darts: [...g.darts, d] } : g);
export const ffaUndo = (g: FfaGame): FfaGame => ({ ...g, darts: g.darts.slice(0, -1) });
