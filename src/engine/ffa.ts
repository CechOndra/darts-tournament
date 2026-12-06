import { evaluateDart, type DartInput } from './scoring.ts';
import type { CheckoutMode } from './types.ts';

/**
 * Free-for-all: 2-8 players, every one for themselves, first to `legsToWin` legs. Pure and event-sourced like the
 * drills: a game is its config plus the darts thrown, so undo is "drop the last dart" and nothing else is stored.
 */
export const FFA_MAX_PLAYERS = 8;
export const FFA_MAX_LEGS = 7;

export interface FfaConfig {
  names: string[];
  startingScore: number;
  mode: CheckoutMode;
  legsToWin: number;
  /** Library id per player ('' = guest): statistics follow the person, not the typed name. */
  ids?: string[];
  /** Profile pictures taken from the library when the game started. */
  avatars?: (string | null)[];
  /** Show the pictures on the screens (admin switch). */
  photos?: boolean;
  /** The fortune wheel picks who throws first; nobody can score until it was spun. */
  wheel?: boolean;
  /** Who throws first in leg 1 (index in `names`); the rest follow in list order. Unset = the first in the list. */
  starter?: number;
  /** When the wheel was spun (ms), so the stage can play the spin once. */
  spunAt?: number;
}

export interface FfaGame {
  config: FfaConfig;
  darts: DartInput[];
}

/** One visit; shaped like the match engine's visits so memes, caller and sounds can read it. */
export interface FfaVisit {
  legIndex: number;
  visitIndex: number;
  player: number;
  /** The player's index as text (the meme rules compare players by this). */
  playerId: string;
  darts: DartInput[];
  scoreBefore: number;
  scored: number;
  bust: boolean;
  checkout: boolean;
  complete: boolean;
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
  /** Every visit of every leg, in order (the last one may still be open). */
  legs: FfaVisit[][];
  /** The visit the latest dart belongs to, and that dart. */
  latest: { dart: DartInput; visit: FfaVisit; leg: FfaVisit[] } | null;
  /** The wheel is on but has not been spun yet. */
  pendingStart: boolean;
  /** The most recent finished visit with its leg (what memes and the caller react to). */
  lastCompleted: { visit: FfaVisit; leg: FfaVisit[] } | null;
}

export const newFfa = (config: FfaConfig): FfaGame => ({ config, darts: [] });

export function ffaView({ config, darts }: FfaGame): FfaView {
  const n = config.names.length;
  const stats: FfaPlayerStats[] = config.names.map(() => ({ legs: 0, darts: 0, points: 0, average: 0, highestVisit: 0 }));
  const legWinners: number[] = [];
  const legs: FfaVisit[][] = [[]];
  let leg = 0;
  let remaining = Array.from({ length: n }, () => config.startingScore);
  let lastVisit: FfaView['lastVisit'] = Array.from({ length: n }, () => null);
  const start = config.starter ?? 0;
  let current = start;
  let open: FfaVisit | null = null;
  let winner: number | null = null;
  let latest: FfaView['latest'] = null;
  const legsWon = Array.from({ length: n }, () => 0);

  for (const d of darts) {
    if (winner !== null) break;
    const p = current;
    const visits = legs[leg]!;
    if (!open) {
      open = { legIndex: leg, visitIndex: visits.length, player: p, playerId: String(p), darts: [], scoreBefore: remaining[p]!, scored: 0, bust: false, checkout: false, complete: false };
      visits.push(open);
    }
    const r = evaluateDart(d, remaining[p]!, config.mode);
    open.darts.push(d);
    stats[p]!.darts++;
    if (r.outcome !== 'BUST') remaining[p] = r.remaining;
    latest = { dart: d, visit: open, leg: visits };
    if (r.outcome === 'SCORE' && open.darts.length < 3) continue;
    open.complete = true;
    open.bust = r.outcome === 'BUST';
    open.checkout = r.outcome === 'CHECKOUT';
    open.scored = open.bust ? 0 : open.scoreBefore - remaining[p]!;
    stats[p]!.points += open.scored;
    stats[p]!.highestVisit = Math.max(stats[p]!.highestVisit, open.scored);
    lastVisit[p] = { scored: open.scored, bust: open.bust };
    open = null;
    if (r.outcome === 'CHECKOUT') {
      legsWon[p]!++;
      legWinners.push(p);
      if (legsWon[p]! >= config.legsToWin) {
        winner = p;
        break;
      }
      leg++;
      legs.push([]);
      remaining = remaining.map(() => config.startingScore);
      lastVisit = lastVisit.map(() => null);
      current = (start + leg) % n; // the starter rotates each leg
    } else {
      current = (p + 1) % n;
    }
  }
  for (const [i, s] of stats.entries()) {
    s.legs = legsWon[i]!;
    s.average = s.darts ? Math.round((s.points / s.darts) * 300) / 100 : 0;
  }
  let lastCompleted: FfaView['lastCompleted'] = null;
  for (let l = legs.length - 1; l >= 0 && !lastCompleted; l--) {
    const v = [...legs[l]!].reverse().find((x) => x.complete);
    if (v) lastCompleted = { visit: v, leg: legs[l]! };
  }
  return { leg, remaining, legsWon, current: winner ?? current, visit: open?.darts ?? [], lastVisit, legWinners, winner, stats, legs, latest, lastCompleted, pendingStart: !!config.wheel && config.starter === undefined };
}

export const ffaThrow = (g: FfaGame, d: DartInput): FfaGame => {
  const v = ffaView(g);
  return v.winner === null && !v.pendingStart ? { ...g, darts: [...g.darts, d] } : g;
};

/** The wheel's result: who starts (the stage plays the spin from `at`). */
export const ffaSpin = (g: FfaGame, pick: number, at: number): FfaGame =>
  g.config.wheel && g.config.starter === undefined && pick >= 0 && pick < g.config.names.length ? { ...g, config: { ...g.config, starter: pick, spunAt: at } } : g;

/** Players in a new order (`order[i]` = the old index of the player now in seat i). Only before the first dart. */
export function ffaReorder(g: FfaGame, order: number[]): FfaGame {
  const n = g.config.names.length;
  if (g.darts.length || order.length !== n || new Set(order).size !== n || order.some((i) => !Number.isInteger(i) || i < 0 || i >= n)) return g;
  const by = <T,>(list: T[] | undefined) => list && order.map((i) => list[i]!);
  const { starter } = g.config;
  return { ...g, config: { ...g.config, names: by(g.config.names)!, ids: by(g.config.ids), avatars: by(g.config.avatars), starter: starter === undefined ? undefined : order.indexOf(starter) } };
}

/** A fresh game with the same players; a wheel game spins again. */
export const ffaRestart = (g: FfaGame): FfaGame => newFfa(g.config.wheel ? { ...g.config, starter: undefined, spunAt: undefined } : g.config);

/** Random order (Fisher-Yates). */
export function shuffled(n: number, rng: () => number = Math.random): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}
export const ffaUndo = (g: FfaGame): FfaGame => ({ ...g, darts: g.darts.slice(0, -1) });
