import { bestCheckout } from './checkout.ts';
import { dartPoints, evaluateDart, type DartInput, type Multiplier } from './scoring.ts';
import type { CheckoutMode } from './types.ts';

/**
 * Practice opponent: a dart bot with a 3-dart average, a hit rate on doubles and a visit-score spread (SD).
 * Pure: a game is its config, a seed and the darts thrown (yours and the bot's, in order); everything else is
 * replayed from those, so undo is "drop darts". The bot's dart at index i always uses the same random draw.
 *
 * Throw model, per dart aimed at a treble: treble (pT), the single of that number (pS), or a bad miss
 * (neighbour single/treble or off the board). For a given average there is a range of (pT, pS) mixes: many
 * trebles plus many bad misses is a streaky bot, mostly singles is a steady one. That is what the SD picks.
 */
export interface BotSkill {
  /** 3-dart average over whole legs. */
  average: number;
  /** % of darts aimed at a double (or bull for a finish) that hit it. */
  doublePct: number;
  /** Standard deviation of the bot's visit scores (3 darts, scoring phase). */
  sd: number;
}

export const BOT_LEVELS: { name: string; skill: BotSkill }[] = [
  { name: 'Beginner', skill: { average: 30, doublePct: 8, sd: 17 } },
  { name: 'Pub', skill: { average: 40, doublePct: 13, sd: 23 } },
  { name: 'League', skill: { average: 50, doublePct: 18, sd: 27 } },
  { name: 'Club', skill: { average: 60, doublePct: 23, sd: 30 } },
  { name: 'County', skill: { average: 70, doublePct: 28, sd: 33 } },
  { name: 'Semi-pro', skill: { average: 82, doublePct: 34, sd: 36 } },
  { name: 'Pro', skill: { average: 97, doublePct: 40, sd: 39 } },
];

const RING = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const MISS: DartInput = { segment: 0, multiplier: 0 };
const S = (segment: number, multiplier: Multiplier = 1): DartInput => ({ segment, multiplier });
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
function neighbours(n: number): [number, number] {
  const i = RING.indexOf(n);
  return [RING[(i + 19) % 20]!, RING[(i + 1) % 20]!];
}

// Bad miss when aiming T20 (neighbours 1 and 5): 35% each single, 5% each treble, 20% off the board.
const J1 = 0.35 * (1 + 5) + 0.05 * (3 + 15);
const J2 = 0.35 * (1 + 25) + 0.05 * (9 + 225);
/** Scoring-phase average needed for the whole-leg average: finishing darts score less. Fitted by bot.test.ts. */
const scoringAverage = (average: number) => average * 1.07 + 2 + 0.12 * Math.max(0, average - 40);

type Mix = [pT: number, pS: number];
/** The (pT, pS) mixes at the ends of the range for a per-dart mean m; [steadiest, streakiest]. */
function mixRange(m: number): [Mix, Mix] {
  const ends: Mix[] = [];
  const add = (pT: number, pS: number) => pT >= -1e-9 && pS >= -1e-9 && pT + pS <= 1 + 1e-9 && ends.push([Math.max(0, pT), Math.max(0, pS)]);
  add(0, (m - J1) / (20 - J1)); // no trebles
  add((m - J1) / (60 - J1), 0); // no singles
  add((m - 20) / 40, 1 - (m - 20) / 40); // no bad misses
  const sq = ([pT, pS]: Mix) => 3600 * pT + 400 * pS + J2 * (1 - pT - pS);
  ends.sort((a, b) => sq(a) - sq(b));
  return [ends[0]!, ends[ends.length - 1]!];
}
const visitSd = ([pT, pS]: Mix, m: number) => Math.sqrt(3 * Math.max(0, 3600 * pT + 400 * pS + J2 * (1 - pT - pS) - m * m));
const perDartMean = (average: number) => clamp(scoringAverage(average) / 3, J1 + 0.01, 59.99);

/** The visit SDs the model can give a bot with this average (a steady thrower still scatters a little). */
export function sdRange(average: number): [number, number] {
  const m = perDartMean(average);
  const [lo, hi] = mixRange(m);
  return [Math.ceil(visitSd(lo, m)), Math.floor(visitSd(hi, m))];
}

interface Model {
  pT: number;
  pS: number;
  pD: number;
  p1: number;
}
function model(skill: BotSkill): Model {
  const m = perDartMean(skill.average);
  const [lo, hi] = mixRange(m);
  const [a, b] = [visitSd(lo, m) ** 2, visitSd(hi, m) ** 2];
  const t = b > a ? clamp((skill.sd ** 2 - a) / (b - a), 0, 1) : 0; // variance is linear along the range
  return {
    pT: lo[0] + t * (hi[0] - lo[0]),
    pS: lo[1] + t * (hi[1] - lo[1]),
    pD: clamp(skill.doublePct / 100, 0.01, 0.95),
    p1: clamp(0.6 + skill.average / 300, 0.6, 0.95),
  };
}

/** Where a dart aimed at `aim` can land, with probabilities (sum 1). */
function outcomes(aim: DartInput, k: Model): [DartInput, number][] {
  const anySingle = (p: number) => RING.map((s): [DartInput, number] => [S(s), p / 20]);
  if (aim.segment === 50) {
    const hit = k.pD * 0.7;
    return [[aim, hit], [S(25), (1 - hit) * 0.5], ...anySingle((1 - hit) * 0.5)];
  }
  if (aim.segment === 25) {
    const hit = k.p1 * 0.6;
    return [[aim, hit], [S(50), (1 - hit) * 0.15], ...anySingle((1 - hit) * 0.85)];
  }
  const n = aim.segment;
  const [a, b] = neighbours(n);
  if (aim.multiplier === 3) {
    const j = Math.max(0, 1 - k.pT - k.pS);
    return [[aim, k.pT], [S(n), k.pS], [S(a), j * 0.35], [S(b), j * 0.35], [S(a, 3), j * 0.05], [S(b, 3), j * 0.05], [MISS, j * 0.2]];
  }
  if (aim.multiplier === 2) {
    const q = 1 - k.pD;
    return [[aim, k.pD], [S(n), q * 0.45], [MISS, q * 0.45], [S(a), q * 0.05], [S(b), q * 0.05]];
  }
  const q = 1 - k.p1;
  return [[aim, k.p1], [S(a), q * 0.35], [S(b), q * 0.35], [S(n, 3), q * 0.1], [S(n, 2), q * 0.1], [MISS, q * 0.1]];
}

const AIMS: DartInput[] = [...[1, 2, 3].flatMap((m) => RING.map((s) => S(s, m as Multiplier))), S(25), S(50)];
const T20 = S(20, 3);
/** A score left after the visit is worth this much of its next-visit finish chance (the opponent may win first). */
const NEXT_VISIT = 0.5;
const planners = new Map<string, (r: number, dartsLeft: number) => DartInput>();

/**
 * Picks the aim with the best chance to finish this visit, using the bot's own hit rates and misses
 * (at 40 with 3 darts a good bot goes D20, since a miss into S20 still leaves a finish). A score left
 * over counts at NEXT_VISIT of its one-visit finish chance, so with no finish on it sets up a good one.
 * shortcut: a bust counts as worth 0 (no look at the score it falls back to), fine for a practice bot.
 */
function planner(k: Model, mode: CheckoutMode) {
  const key = `${k.pT}|${k.pS}|${k.pD}|${k.p1}|${mode}`;
  const cached = planners.get(key);
  if (cached) return cached;
  const table = (terminal: (r: number) => number) => {
    const memo = new Map<number, { p: number; aim: DartInput }>();
    const f = (r: number, d: number): { p: number; aim: DartInput } => {
      if (d === 0) return { p: terminal(r), aim: T20 };
      const id = r * 4 + d;
      const hit = memo.get(id);
      if (hit) return hit;
      let best = { p: -1, aim: T20 };
      for (const aim of AIMS) {
        let p = 0;
        for (const [dart, q] of outcomes(aim, k)) {
          const e = evaluateDart(dart, r, mode);
          p += q * (e.outcome === 'CHECKOUT' ? 1 : e.outcome === 'BUST' ? 0 : f(e.remaining, d - 1).p);
        }
        if (p > best.p + 1e-12) best = { p, aim };
      }
      memo.set(id, best);
      return best;
    };
    return f;
  };
  const oneVisit = table(() => 0);
  const plan = table((r) => (r <= 180 ? NEXT_VISIT * oneVisit(r, 3).p : 0));
  const choose = (r: number, dartsLeft: number) => (r > 180 ? T20 : plan(r, dartsLeft).aim);
  planners.set(key, choose);
  return choose;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One bot dart from `remaining` with `dartsLeft` in the visit; `r` is a uniform [0, 1) draw. */
export function botDart(skill: BotSkill, mode: CheckoutMode, remaining: number, dartsLeft: number, r: number): DartInput {
  const k = model(skill);
  const list = outcomes(planner(k, mode)(remaining, dartsLeft), k);
  for (const [dart, p] of list) {
    if (r < p) return dart;
    r -= p;
  }
  return list[list.length - 1]![0];
}

// ---------------------------------------------------------------- the game

export interface BotConfig {
  kind: 'BOT';
  /** Index into BOT_LEVELS, or null for a custom bot. */
  level: number | null;
  skill: BotSkill;
  startingScore: number;
  mode: CheckoutMode;
  /** Legs needed to win the match. */
  firstTo: number;
  botStarts: boolean;
  /** A coin toss decides who starts (botStarts is then set by newBotGame). */
  tossed?: boolean;
  /** How long the bot takes per dart, as a multiple of the normal pause (missing = 1). */
  pace?: number;
}

/** Bot speed steps for the slider: multiple of the normal pause between its darts. */
export const BOT_PACES: { pace: number; label: string }[] = [
  { pace: 0.5, label: 'Very fast' },
  { pace: 0.75, label: 'Fast' },
  { pace: 1, label: 'Normal' },
  { pace: 1.5, label: 'Relaxed' },
  { pace: 2.5, label: 'Slow' },
  { pace: 4, label: 'Like a real throw' },
];

export interface BotGame {
  config: BotConfig;
  seed: number;
  darts: DartInput[];
}

export interface BotSide {
  legs: number;
  remaining: number;
  points: number;
  darts: number;
  /** Darts thrown while one dart could finish (2-40 even or bull in double out). */
  atFinish: number;
  finishes: number;
  bestLeg: number | null;
  highFinish: number;
  /** The last finished visit, for display. */
  last: { darts: DartInput[]; scored: number; bust: boolean } | null;
}

export interface BotGameView {
  /** [you, bot] */
  sides: [BotSide, BotSide];
  turn: 0 | 1;
  /** Darts of the visit in progress. */
  current: DartInput[];
  leg: number;
  done: boolean;
  winner: 0 | 1 | null;
  /** Who threw each dart (0 you, 1 bot). */
  owners: (0 | 1)[];
}

export const newBotGame = (config: BotConfig, seed = Math.floor(Math.random() * 2 ** 31)): BotGame => ({
  config: config.tossed ? { ...config, botStarts: mulberry32(seed)() < 0.5 } : config,
  seed,
  darts: [],
});
export const oneDartFinish = (r: number, mode: CheckoutMode) => r <= 60 && bestCheckout(r, 1, mode) !== null;

export function botGameView(g: BotGame): BotGameView {
  const { startingScore, mode, firstTo, botStarts } = g.config;
  const side = (): BotSide => ({ legs: 0, remaining: startingScore, points: 0, darts: 0, atFinish: 0, finishes: 0, bestLeg: null, highFinish: 0, last: null });
  const sides: [BotSide, BotSide] = [side(), side()];
  const owners: (0 | 1)[] = [];
  let starter: 0 | 1 = botStarts ? 1 : 0;
  let turn = starter;
  let leg = 1;
  let legDarts = [0, 0];
  let visit: DartInput[] = [];
  let winner: 0 | 1 | null = null;
  for (const d of g.darts) {
    if (winner !== null) break;
    const s = sides[turn];
    owners.push(turn);
    const before = s.remaining;
    const visitStart = before + visit.reduce((sum, v) => sum + dartPoints(v), 0);
    visit.push(d);
    s.darts++;
    legDarts[turn]!++;
    if (oneDartFinish(before, mode)) s.atFinish++;
    const e = evaluateDart(d, before, mode);
    s.remaining = e.outcome === 'BUST' ? visitStart : e.remaining;
    if (e.outcome === 'BUST') s.points -= visitStart - before;
    else s.points += dartPoints(d);
    if (e.outcome === 'CHECKOUT') {
      s.finishes++;
      s.legs++;
      s.highFinish = Math.max(s.highFinish, visitStart);
      s.bestLeg = Math.min(s.bestLeg ?? Infinity, legDarts[turn]!);
      s.last = { darts: visit, scored: visitStart, bust: false };
      if (s.legs >= firstTo) {
        winner = turn;
        visit = [];
        break;
      }
      leg++;
      starter = starter === 0 ? 1 : 0;
      turn = starter;
      legDarts = [0, 0];
      sides[0].remaining = sides[1].remaining = startingScore;
      visit = [];
    } else if (e.outcome === 'BUST' || visit.length === 3) {
      s.last = { darts: visit, scored: e.outcome === 'BUST' ? 0 : visitStart - s.remaining, bust: e.outcome === 'BUST' };
      turn = turn === 0 ? 1 : 0;
      visit = [];
    }
  }
  return { sides, turn, current: visit, leg, done: winner !== null, winner, owners };
}

/** The bot throws its next dart (no-op when it is not the bot's turn). */
export function botThrow(g: BotGame): BotGame {
  const v = botGameView(g);
  if (v.done || v.turn !== 1) return g;
  const r = mulberry32(g.seed ^ Math.imul(g.darts.length + 1, 0x9e3779b1))();
  const d = botDart(g.config.skill, g.config.mode, v.sides[1].remaining, 3 - v.current.length, r);
  return { ...g, darts: [...g.darts, d] };
}

export function playerThrow(g: BotGame, d: DartInput): BotGame {
  const v = botGameView(g);
  return v.done || v.turn !== 0 ? g : { ...g, darts: [...g.darts, d] };
}

/** Takes back your last dart, and every bot dart thrown after it. */
export function playerUndo(g: BotGame): BotGame {
  const i = botGameView(g).owners.lastIndexOf(0);
  return i < 0 ? g : { ...g, darts: g.darts.slice(0, i) };
}

export const avg3 = (points: number, darts: number) => (darts ? (points / darts) * 3 : 0);

export function botLabel(c: BotConfig): string {
  const who = c.level === null ? `Custom bot (${c.skill.average} avg)` : `${BOT_LEVELS[c.level]!.name} bot`;
  const out = c.mode === 'DOUBLE_OUT' ? 'double out' : c.mode === 'SINGLE_DOUBLE_OUT' ? 'single or double out' : 'single out';
  return `vs ${who}, ${c.startingScore} ${out}, first to ${c.firstTo}`;
}

/** What a finished bot match stores, so totals can be added up across matches and levels. */
export interface BotRecord {
  level: number | null;
  mode: CheckoutMode;
  won: boolean;
  legsFor: number;
  legsAgainst: number;
  points: number;
  darts: number;
  atFinish: number;
  finishes: number;
  botPoints: number;
  botDarts: number;
}

export function botRecord(g: BotGame): BotRecord {
  const v = botGameView(g);
  const [you, bot] = v.sides;
  return {
    level: g.config.level,
    mode: g.config.mode,
    won: v.winner === 0,
    legsFor: you.legs,
    legsAgainst: bot.legs,
    points: you.points,
    darts: you.darts,
    atFinish: you.atFinish,
    finishes: you.finishes,
    botPoints: bot.points,
    botDarts: bot.darts,
  };
}

export interface BotTotals {
  matches: number;
  wins: number;
  legsFor: number;
  legsAgainst: number;
  average: number;
  /** Your checkout % (finishes / darts at a finish), null with no darts at a finish. */
  checkoutPct: number | null;
}

export function botTotals(records: BotRecord[]): BotTotals {
  const sum = (f: (r: BotRecord) => number) => records.reduce((s, r) => s + f(r), 0);
  const atFinish = sum((r) => r.atFinish);
  return {
    matches: records.length,
    wins: records.filter((r) => r.won).length,
    legsFor: sum((r) => r.legsFor),
    legsAgainst: sum((r) => r.legsAgainst),
    average: avg3(sum((r) => r.points), sum((r) => r.darts)),
    checkoutPct: atFinish ? (100 * sum((r) => r.finishes)) / atFinish : null,
  };
}
