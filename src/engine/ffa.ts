import { bossView, type BossRules, type BossView } from './boss.ts';
import { bullOrder, dartSpot, type BullDart } from './bullOff.ts';
import type { BoardItem, ColouredAim, FxEvent, Gear } from './ffaFx.ts';
import { partyView, type FfaGameType, type TennisResult } from './ffaGames.ts';
import type { KillerRules } from './killer.ts';
import { evaluateDart, type DartInput } from './scoring.ts';
import type { CheckoutMode } from './types.ts';

/**
 * Free-for-all: 2-8 players, every one for themselves, first to `legsToWin` legs. Pure and event-sourced like the
 * drills: a game is its config plus the darts thrown, so undo is "drop the last dart" and nothing else is stored.
 */
export const FFA_MAX_PLAYERS = 8;
export const FFA_MAX_LEGS = 7;

export interface FfaConfig {
  /** Missing = X01; the other games live in ffaGames.ts. */
  game?: FfaGameType;
  /** Killer: each player's number, and whether only doubles count. */
  numbers?: number[];
  doublesOnly?: boolean;
  killer?: KillerRules;
  /** The monster game. */
  boss?: BossRules;
  /** Killer and the monster game: where everything random comes from. */
  seed?: number;
  /** Ludo: nobody can send others back before reaching 30, or they can but get no point for it; and the 7th point has to be a double. */
  killFrom30?: boolean;
  houseNoPoint?: boolean;
  lastOnDouble?: boolean;
  /** Ludo: points for sending somebody back with a double or a triple (missing = 1). */
  doublePoints?: number;
  triplePoints?: number;
  /** Tennis: how many darts of a turn only count on the same ring as the double or triple before (missing = 0). */
  respectDarts?: number;
  /** Tennis: sets to win the match (missing = 1); `legsToWin` is then the games to win a set. */
  setsToWin?: number;
  names: string[];
  /** Ludo: the score to reach. */
  startingScore: number;
  mode: CheckoutMode;
  legsToWin: number;
  /** Handicap: a player's own starting score or finish rule (null = like the game). */
  starts?: (number | null)[];
  outs?: (CheckoutMode | null)[];
  /** A leg goes on until this many players have finished (missing = 1). The first one wins the leg. */
  places?: number;
  /** A bust returns to the score before the visit. Missing on games from before this was fixed: they replay as they were played. */
  bustResets?: true;
  /** Library id per player ('' = guest): statistics follow the person, not the typed name. */
  ids?: string[];
  /** Library nicknames per player ('' = none). The screens show the nickname when there is one. */
  nicknames?: string[];
  /** Profile pictures taken from the library when the game started. */
  avatars?: (string | null)[];
  /** Show the pictures on the screens (admin switch). */
  photos?: boolean;
  /** A bull-off decides the throwing order (again on "Play again"). */
  bullStart?: boolean;
  /** Bull-off in progress: the darts so far, in throwing order. Nobody can score until it is done. */
  bullOff?: BullDart[];
  /** The fortune wheel decides the throwing order, one place per spin; nobody can score until it is done. */
  wheel?: boolean;
  /** Seconds one spin takes (default 5). */
  wheelSeconds?: number;
  /** Wheel in progress: players (indexes in `names`) already placed, in order. */
  picked?: number[];
  /** Every place is decided (the wheel, or "assign the rest randomly"). */
  wheelDone?: boolean;
  /** The latest spin: the names that were on the wheel, which one it stopped on, and when (the stage plays it once). */
  spin?: { names: string[]; pos: number; at: number };
}

/** What the screens call each player: the nickname if there is one, else the name. */
export const ffaLabels = (c: FfaConfig): string[] => c.names.map((n, i) => c.nicknames?.[i]?.trim() || n);

export const ffaStart = (c: FfaConfig, i: number): number => c.starts?.[i] ?? c.startingScore;
export const ffaOut = (c: FfaConfig, i: number): CheckoutMode => c.outs?.[i] ?? c.mode;

const OUT_NAME: Partial<Record<CheckoutMode, string>> = { DOUBLE_OUT: 'double out', SINGLE_DOUBLE_OUT: 'single or double out', STRAIGHT_OUT: 'single out' };
/** Who plays by other rules than the game, for the screens: "Tom 401, double out · Eva 201". Empty without handicaps. */
export const ffaHandicaps = (c: FfaConfig): string =>
  ffaLabels(c).flatMap((name, i) => {
    const own = [ffaStart(c, i) !== c.startingScore && ffaStart(c, i), ffaOut(c, i) !== c.mode && OUT_NAME[ffaOut(c, i)]].filter(Boolean);
    return own.length ? [`${name} ${own.join(', ')}`] : [];
  }).join(' · ');

export const WHEEL_SECONDS_DEFAULT = 5;
export const wheelSeconds = (c: FfaConfig): number => Math.min(30, Math.max(2, c.wheelSeconds ?? WHEEL_SECONDS_DEFAULT));

/** `x` and `y`: where it landed (board units, see bullOff.ts). Only AutoDarts knows. */
export interface FfaDart extends DartInput {
  x?: number;
  y?: number;
}

export interface FfaGame {
  config: FfaConfig;
  darts: FfaDart[];
  /** Scorer's choices, as the number of darts thrown when made: stop the leg here, or go on for one more place. */
  ended?: number[];
  playedOn?: number[];
}

/** One visit; shaped like the match engine's visits so memes, caller and sounds can read it. */
export interface FfaVisit {
  legIndex: number;
  visitIndex: number;
  player: number;
  /** The player's index as text (the meme rules compare players by this). */
  playerId: string;
  darts: FfaDart[];
  scoreBefore: number;
  scored: number;
  bust: boolean;
  checkout: boolean;
  complete: boolean;
  /** Checkouts only: the place it earned in the leg, if it won the match, and if it gets the win song (else the short leg sound). */
  place?: number;
  matchShot?: boolean;
  song?: boolean;
  /** Not X01: the leg ended here, whoever won it, and what the caller says instead of the score ('' = nothing). */
  ends?: boolean;
  call?: string;
  /** Ludo: the latest dart (1-3) that sent somebody back to 0. */
  sentBack?: number;
  /** Tennis, finished visits: the ball was hit, or how the point was lost. */
  tennis?: TennisResult;
  /** Killer and the monster game: the big moments, in order. */
  events?: FxEvent[];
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
  /** Set once the game is over. */
  winner: number | null;
  /** Who won the match; the others may still be playing for places. */
  champion: number | null;
  /** Players who finished each leg, in order. */
  finishers: number[][];
  /** The ones of the leg on the screen. */
  finished: number[];
  /** The leg just ended and can go on for this place; null when it cannot. */
  playOn: number | null;
  stats: FfaPlayerStats[];
  /** Every visit of every leg, in order (the last one may still be open). */
  legs: FfaVisit[][];
  /** The visit the latest dart belongs to, and that dart. */
  latest: { dart: DartInput; visit: FfaVisit; leg: FfaVisit[] } | null;
  /** The wheel or the bull-off has not decided the order yet. */
  pendingStart: boolean;
  /** Not X01: what each card shows, the badge by the name (Killer's number, Ludo's points), what to do now, and where to aim. */
  scores?: (string | number)[];
  badges?: { text: string; skull: boolean; label: string }[];
  hint?: string;
  /** Ludo: what sends each player back to 0, or that they are safe. Null for the thrower, and when getting there would win anyway. */
  targets?: ({ points: number; oneDart: boolean } | 'SAFE' | null)[];
  aims?: ColouredAim[];
  /** Killer and the monster game: what lies on which number, and what each player carries. */
  items?: BoardItem[];
  gear?: Gear[][];
  /** The monster game: darts of this turn (a curse leaves two). Missing = 3. */
  slots?: number;
  boss?: BossView;
  /** Tennis: who serves, and the sets won when there is more than one to win (`legsWon` is then the games of this set). */
  server?: number;
  sets?: number[];
  /** The most recent finished visit with its leg (what memes and the caller react to). */
  lastCompleted: { visit: FfaVisit; leg: FfaVisit[] } | null;
}

export const newFfa = (config: FfaConfig): FfaGame => ({ config: { ...config, bustResets: true, bullOff: config.bullStart ? [] : undefined }, darts: [] });

export const ordinal = (n: number): string => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;

export function ffaView({ config, darts, ended, playedOn }: FfaGame): FfaView {
  if (config.game === 'BOSS') return bossView({ config, darts }, ffaLabels(config));
  if (config.game) return partyView({ config, darts }, ffaLabels(config));
  const n = config.names.length;
  const stats: FfaPlayerStats[] = config.names.map(() => ({ legs: 0, darts: 0, points: 0, average: 0, highestVisit: 0 }));
  const legWinners: number[] = [];
  const legs: FfaVisit[][] = [[]];
  let leg = 0;
  let remaining = config.names.map((_, i) => ffaStart(config, i));
  let lastVisit: FfaView['lastVisit'] = Array.from({ length: n }, () => null);
  let current = 0;
  let open: FfaVisit | null = null;
  let winner: number | null = null;
  let latest: FfaView['latest'] = null;
  const legsWon = Array.from({ length: n }, () => 0);
  const finishers: number[][] = [[]];
  let champion: number | null = null;
  const after = (p: number) => {
    do p = (p + 1) % n; while (finishers[leg]!.includes(p));
    return p;
  };
  const closeLeg = () => {
    // Ended by hand in the middle of a visit: its darts still count for the average.
    if (open) stats[open.player]!.points += open.scoreBefore - remaining[open.player]!;
    open = null;
    if (champion !== null) {
      winner = champion;
      return;
    }
    leg++;
    legs.push([]);
    finishers.push([]);
    remaining = remaining.map((_, i) => ffaStart(config, i));
    lastVisit = lastVisit.map(() => null);
    current = leg % n; // the starter rotates each leg
  };

  for (const [k, d] of darts.entries()) {
    if (winner !== null) break;
    const p = current;
    const visits = legs[leg]!;
    if (!open) {
      open = { legIndex: leg, visitIndex: visits.length, player: p, playerId: String(p), darts: [], scoreBefore: remaining[p]!, scored: 0, bust: false, checkout: false, complete: false };
      visits.push(open);
    }
    const r = evaluateDart(d, remaining[p]!, ffaOut(config, p));
    open.darts.push(d);
    stats[p]!.darts++;
    if (r.outcome !== 'BUST') remaining[p] = r.remaining;
    else if (config.bustResets) remaining[p] = open.scoreBefore;
    latest = { dart: d, visit: open, leg: visits };
    if (r.outcome === 'SCORE' && open.darts.length < 3) {
      if (ended?.includes(k + 1) && finishers[leg]!.length) closeLeg();
      continue;
    }
    open.complete = true;
    open.bust = r.outcome === 'BUST';
    open.checkout = r.outcome === 'CHECKOUT';
    open.scored = open.bust ? 0 : open.scoreBefore - remaining[p]!;
    stats[p]!.points += open.scored;
    stats[p]!.highestVisit = Math.max(stats[p]!.highestVisit, open.scored);
    lastVisit[p] = { scored: open.scored, bust: open.bust };
    const done = open;
    open = null;
    let stop = !!ended?.includes(k + 1) && finishers[leg]!.length > 0;
    if (r.outcome === 'CHECKOUT') {
      const place = finishers[leg]!.push(p);
      if (place === 1) {
        legsWon[p]!++;
        legWinners.push(p);
        if (legsWon[p]! >= config.legsToWin) champion = p;
      }
      done.place = place;
      done.matchShot = place === 1 && champion === p;
      done.song = done.matchShot || place > 1 || (config.places ?? 1) > 1;
      // The last player left has nobody to play against.
      stop ||= !!ended?.includes(k + 1) || n - place <= 1 || (place >= (config.places ?? 1) && !playedOn?.includes(k + 1));
    }
    if (stop) closeLeg();
    else current = after(p);
  }
  // Darts count as soon as they are thrown, so their points must too: the average would dip during every visit.
  if (open) stats[open.player]!.points += open.scoreBefore - remaining[open.player]!;
  for (const [i, s] of stats.entries()) {
    s.legs = legsWon[i]!;
    s.average = s.darts ? Math.round((s.points / s.darts) * 300) / 100 : 0;
  }
  let lastCompleted: FfaView['lastCompleted'] = null;
  for (let l = legs.length - 1; l >= 0 && !lastCompleted; l--) {
    const v = [...legs[l]!].reverse().find((x) => x.complete);
    if (v) lastCompleted = { visit: v, leg: legs[l]! };
  }
  const lastLeg = winner !== null ? leg : legs[leg]!.length ? -1 : leg - 1;
  const placed = finishers[lastLeg]?.length ?? n;
  return { champion, finishers, finished: finishers[leg]!, playOn: placed <= n - 2 ? placed + 1 : null, leg, remaining, legsWon, current: winner ?? current, visit: open?.darts ?? [], lastVisit, legWinners, winner, stats, legs, latest, lastCompleted, pendingStart: (!!config.wheel && !config.wheelDone) || !!config.bullOff };
}

export const ffaThrow = (g: FfaGame, { segment, multiplier, x, y }: FfaDart): FfaGame => {
  const v = ffaView(g);
  const d: FfaDart = { segment, multiplier, ...dartSpot({ x, y }) };
  return v.winner === null && !v.pendingStart ? { ...g, darts: [...g.darts, d] } : g;
};

/** Killer and the monster game: every big moment so far, in order. */
export const ffaEvents = (g: FfaGame): FxEvent[] => ffaView(g).legs.flatMap((visits) => visits.flatMap((v) => v.events ?? []));

/** What a player's card shows: the points left, or the place once finished. */
export const ffaScore = (v: FfaView, i: number): string | number => v.scores?.[i] ?? (v.finished.includes(i) ? ordinal(v.finished.indexOf(i) + 1) : v.remaining[i]!);

/** Everyone from first to last: the winner, then legs won, better places in the legs, and average. */
export function ffaRanking(v: FfaView): number[] {
  const n = v.remaining.length;
  const places = (p: number) => v.finishers.reduce((sum, leg) => sum + (leg.includes(p) ? leg.indexOf(p) : n), 0);
  const average = (p: number) => v.stats[p]!.points / (v.stats[p]!.darts || 1);
  return v.stats.map((_, i) => i).sort((a, b) =>
    Number(b === v.champion) - Number(a === v.champion) || v.legsWon[b]! - v.legsWon[a]! || places(a) - places(b) || average(b) - average(a));
}

const without = (list: number[] | undefined, at: number) => list?.filter((x) => x !== at);

/** The leg just ended: go on until one more player has finished. */
export function ffaPlayOn(g: FfaGame): FfaGame {
  const at = g.darts.length;
  if (ffaView(g).playOn === null) return g;
  return g.ended?.includes(at) ? { ...g, ended: without(g.ended, at) } : { ...g, playedOn: [...(g.playedOn ?? []), at] };
}

/** Stop a leg that goes on for places. Only once somebody has won it. */
export function ffaEndLeg(g: FfaGame): FfaGame {
  const at = g.darts.length;
  const v = ffaView(g);
  if (v.winner !== null || !v.finished.length) return g;
  return g.playedOn?.includes(at) ? { ...g, playedOn: without(g.playedOn, at) } : { ...g, ended: [...(g.ended ?? []), at] };
}

/** Players the wheel has not placed yet (indexes in `names`). */
export const wheelRemaining = (c: FfaConfig): number[] => c.names.map((_, i) => i).filter((i) => !c.picked?.includes(i));

/** The players in a new order (`order[i]` = the old index of the player now in seat i). */
function seated(c: FfaConfig, order: number[]): FfaConfig {
  const by = <T,>(list: T[] | undefined) => list && order.map((i) => list[i]!);
  return { ...c, names: by(c.names)!, ids: by(c.ids), nicknames: by(c.nicknames), avatars: by(c.avatars), starts: by(c.starts), outs: by(c.outs), numbers: by(c.numbers) };
}

/** One bull-off dart of the player whose turn it is. The last one puts everybody in order. */
export function ffaBull(g: FfaGame, { x, y }: BullDart): FfaGame {
  if (!g.config.bullOff || !Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(x, y) > 2) return g;
  const bullOff = [...g.config.bullOff, { x, y }];
  const { next, order } = bullOrder(g.config.names.length, bullOff);
  return { ...g, config: next === null ? { ...seated(g.config, order), bullOff: undefined } : { ...g.config, bullOff } };
}

/** Everyone placed: the players take their picked seats and the game can start. */
function finishWheel(g: FfaGame, picked: number[], spin: FfaConfig['spin']): FfaGame {
  return { ...g, config: { ...seated(g.config, picked), picked: undefined, wheelDone: true, spin } };
}

/** One spin: `pick` (index in `names`) gets the next place. The last player left is placed without a spin. */
export function ffaSpin(g: FfaGame, pick: number, at: number): FfaGame {
  const left = wheelRemaining(g.config);
  if (!g.config.wheel || g.config.wheelDone || g.darts.length || !left.includes(pick)) return g;
  const labels = ffaLabels(g.config);
  const spin = { names: left.map((i) => labels[i]!), pos: left.indexOf(pick), at };
  const picked = [...(g.config.picked ?? []), pick];
  const rest = left.filter((i) => i !== pick);
  if (rest.length === 1) return finishWheel(g, [...picked, rest[0]!], spin);
  return { ...g, config: { ...g.config, picked, spin } };
}

/** "Skip the spins": the players not placed yet get their places in the random order `rest`, like spinning would. */
export function ffaSkipWheel(g: FfaGame, rest: number[]): FfaGame {
  const left = wheelRemaining(g.config);
  const ok = rest.length === left.length && left.every((i) => rest.includes(i)) && new Set(rest).size === rest.length;
  if (!g.config.wheel || g.config.wheelDone || g.darts.length || !g.config.picked?.length || !ok) return g;
  return finishWheel(g, [...g.config.picked, ...rest], undefined);
}

/** Players in a new order (`order[i]` = the old index of the player now in seat i). Only before the first dart, never while the wheel runs. Ends a bull-off. */
export function ffaReorder(g: FfaGame, order: number[]): FfaGame {
  const n = g.config.names.length;
  if (g.darts.length || (g.config.wheel && !g.config.wheelDone) || order.length !== n || new Set(order).size !== n || order.some((i) => !Number.isInteger(i) || i < 0 || i >= n)) return g;
  return { ...g, config: { ...seated(g.config, order), bullOff: undefined } };
}

/** A fresh game with the same players; a wheel game spins again. */
export function ffaRestart({ config }: FfaGame): FfaGame {
  // The next game is a new one: other items, another monster.
  const next = config.seed === undefined ? config : { ...config, seed: config.seed + 1 };
  return newFfa(next.wheel ? { ...next, picked: [], wheelDone: false, spin: undefined } : next);
}

/** Random order (Fisher-Yates). */
export function shuffled(n: number, rng: () => number = Math.random): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}
export const ffaUndo = (g: FfaGame): FfaGame =>
  g.config.bullOff ? { ...g, config: { ...g.config, bullOff: g.config.bullOff.slice(0, -1) } } : {
    ...g,
    darts: g.darts.slice(0, -1),
    // Choices made after that dart go with it.
    ended: without(g.ended, g.darts.length),
    playedOn: without(g.playedOn, g.darts.length),
  };
