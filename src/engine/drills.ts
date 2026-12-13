import { bestCheckout } from './checkout.ts';
import { newPractice, practiceView } from './practice.ts';
import { dartPoints, evaluateDart, type DartInput } from './scoring.ts';
import type { CheckoutMode } from './types.ts';

/**
 * Practice drills: pure, so the same scoring rules apply as in matches. A session is its config plus the
 * darts thrown; everything shown (target, progress, result) is derived from those, so undo is just "drop a dart".
 */
export type DrillConfig =
  | { kind: 'CLOCK' }
  | { kind: 'CHECKOUT'; min: number; max: number; darts: number; mode: CheckoutMode; attempts: number }
  | { kind: 'SCORING'; target: number | 'TREBLES'; visits: number }
  /**
   * `darts` random targets: a double with `doubleChance` %, a treble with `tripleChance` %, otherwise a single.
   * `perTarget` darts at each (1 when missing, and tripleChance missing = all the rest: older saved drills).
   * `trebleMin`: lowest treble asked for (missing = T1, older drills).
   * `anyRing`: a double or treble of the number also hits a single target, and scores points (S 1, D 2, T 3).
   */
  | { kind: 'RANDOM'; darts: number; doubleChance: number; tripleChance?: number; perTarget?: number; trebleMin?: number; anyRing?: boolean }
  | { kind: 'LEG'; startingScore: number; mode: CheckoutMode };

export interface DrillSession {
  config: DrillConfig;
  /** Checkout drill: the number to finish in each attempt; random drill: segment*10+multiplier per dart. Chosen when the session starts. */
  targets: number[];
  darts: DartInput[];
}

export interface DrillResult {
  /** Darts thrown. */
  darts: number;
  /** One line for the history ("37 darts", "7/10 finished"). */
  headline: string;
  stats: [string, string][];
  /** For "best result" comparisons within the same drill setup. */
  metric: number;
  lowerIsBetter: boolean;
}

/** What to aim at: ring 0 = any part of the number; segment 25 with ring 0 = the whole bull. */
export interface Aim {
  segment: number;
  ring: 0 | 1 | 2 | 3;
}

export interface DrillView {
  done: boolean;
  /** What to aim at right now, big. */
  prompt: string;
  detail: string;
  /** Darts of the current attempt or visit. */
  thrown: DartInput[];
  /** A route to show on request (checkout drill). */
  hint: string | null;
  /** Where to aim now (for the dartboard picture); a checkout route's next dart only counts once the hint is shown. */
  aim: Aim[];
  /** Random drill: hit or miss for each dart at the current target. */
  marks?: boolean[];
  /** Random drill: every dart so far, with the target it was thrown at. */
  history?: { target: string; hit: boolean }[];
  result: DrillResult;
}

/** The exact bed a dart lands in, as an aim (bull: 25 outer, 50 inner). */
export const exact = (d: DartInput): Aim => ({ segment: d.segment, ring: d.segment >= 25 ? 1 : (d.multiplier as 1 | 2 | 3) });

export const CLOCK_ORDER = [...Array.from({ length: 20 }, (_, i) => i + 1), 25];
const CHECKOUT_MODE_LABEL: Partial<Record<CheckoutMode, string>> = { DOUBLE_OUT: 'double out', SINGLE_DOUBLE_OUT: 'single or double out', STRAIGHT_OUT: 'straight out', MASTER_OUT: 'master out' };
const pct = (n: number, of: number) => (of ? `${Math.round((100 * n) / of)}%` : '0%');

/** Same drill with the same settings = comparable; used to pick "best" and to name the drill. */
export function drillLabel(c: DrillConfig): string {
  switch (c.kind) {
    case 'CLOCK':
      return 'Around the clock';
    case 'CHECKOUT':
      return `Checkout ${c.min}-${c.max}, ${c.darts} dart${c.darts > 1 ? 's' : ''}, ${CHECKOUT_MODE_LABEL[c.mode] ?? c.mode.toLowerCase()}`;
    case 'SCORING':
      return `${c.target === 'TREBLES' ? 'Trebles' : `${c.target}s`}, ${c.visits} visits`;
    case 'RANDOM': {
      if (c.tripleChance === undefined && !c.perTarget) return `Random targets, ${c.darts} darts, ${c.doubleChance}% doubles`;
      const [s, d, t] = randomMix(c);
      const mix = [s && `${s}% singles`, d && `${d}% doubles`, t && `${t}% trebles`].filter(Boolean).join(' / ');
      const low = t && (c.trebleMin ?? 1) > 1 ? `, T${c.trebleMin}+ only` : '';
      const any = s && c.anyRing ? ', any ring on singles' : '';
      return `Random targets, ${c.darts} x ${c.perTarget ?? 1} dart${(c.perTarget ?? 1) > 1 ? 's' : ''}, ${mix}${low}${any}`;
    }
    case 'LEG':
      return `${c.startingScore} leg`;
  }
}

/** Numbers in [min, max] that can be finished in `darts` darts under `mode`; empty when the range is impossible. */
export const finishableNumbers = (min: number, max: number, darts: number, mode: CheckoutMode): number[] =>
  // With 4+ darts every score up to 170 can be finished (bogey numbers too), as long as it is not a dead 1.
  Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i).filter((n) => bestCheckout(n, Math.min(darts, 3), mode) !== null || (darts > 3 && n >= 2));

/** [singles, doubles, trebles] % of a random drill. */
export function randomMix(c: Extract<DrillConfig, { kind: 'RANDOM' }>): [number, number, number] {
  const d = Math.min(100, Math.max(0, c.doubleChance));
  const t = Math.min(100 - d, Math.max(0, c.tripleChance ?? 100 - d));
  return [100 - d - t, d, t];
}

/** `attempts` targets from the range, never the same number twice in a row (when there is a choice). */
export function pickTargets(c: Extract<DrillConfig, { kind: 'CHECKOUT' }>, rng: () => number = Math.random): number[] {
  const pool = finishableNumbers(c.min, c.max, c.darts, c.mode);
  const out: number[] = [];
  for (let i = 0; i < c.attempts && pool.length; i++) {
    const options = pool.length > 1 ? pool.filter((n) => n !== out[i - 1]) : pool;
    out.push(options[Math.floor(rng() * options.length)]!);
  }
  return out;
}

/** Trebles below this are worth no more than a single 20 or less (T6 = 18 = S18), so a single does the same job. */
export const MEANINGFUL_TREBLE = 7;
const ringLabel = (t: number) => `${['', 'S', 'D', 'T'][t % 10]}${Math.floor(t / 10)}`;

/** Random drill: segment*10+multiplier per target (e.g. 173 = T17, 92 = D9, 51 = S5). */
export function pickRandomTargets(c: Extract<DrillConfig, { kind: 'RANDOM' }>, rng: () => number = Math.random): number[] {
  const [, d, t] = randomMix(c);
  const low = Math.min(20, Math.max(1, c.trebleMin ?? 1));
  return Array.from({ length: c.darts }, () => {
    const u = rng();
    const r = rng() * 100;
    const mult = r < d ? 2 : r < d + t ? 3 : 1;
    const segment = mult === 3 ? low + Math.floor(u * (21 - low)) : 1 + Math.floor(u * 20);
    return segment * 10 + mult;
  });
}

export function newDrill(config: DrillConfig, rng?: () => number): DrillSession {
  const targets = config.kind === 'CHECKOUT' ? pickTargets(config, rng) : config.kind === 'RANDOM' ? pickRandomTargets(config, rng) : [];
  return { config, targets, darts: [] };
}

export function drillView(s: DrillSession): DrillView {
  const c = s.config;
  const n = s.darts.length;
  if (c.kind === 'CLOCK') {
    let idx = 0;
    let hits = 0;
    for (const d of s.darts) {
      if (idx >= CLOCK_ORDER.length) break;
      const target = CLOCK_ORDER[idx]!;
      if (d.segment === target || (target === 25 && d.segment === 50)) {
        idx++;
        hits++;
      }
    }
    const done = idx >= CLOCK_ORDER.length;
    const target = CLOCK_ORDER[idx];
    return {
      done,
      prompt: done ? 'Done' : target === 25 ? 'Bull' : String(target),
      aim: done ? [] : [{ segment: target!, ring: 0 }],
      detail: done ? `All 21 targets in ${n} darts` : `${idx} of ${CLOCK_ORDER.length} hit`,
      thrown: n % 3 ? s.darts.slice(-(n % 3)) : [],
      hint: null,
      result: { darts: n, headline: `${n} darts`, stats: [['Targets hit', `${hits}`], ['Accuracy', pct(hits, n)]], metric: n, lowerIsBetter: true },
    };
  }
  if (c.kind === 'CHECKOUT') {
    let attempt = 0;
    let remaining = s.targets[0] ?? 0;
    let thrown: DartInput[] = [];
    let made = 0;
    let streak = 0;
    let best = 0;
    let dartsToFinish = 0;
    for (const d of s.darts) {
      if (attempt >= s.targets.length) break;
      thrown = [...thrown, d];
      const r = evaluateDart(d, remaining, c.mode);
      const finished = r.outcome === 'CHECKOUT';
      if (r.outcome === 'SCORE') remaining = r.remaining;
      if (finished || r.outcome === 'BUST' || thrown.length >= c.darts) {
        if (finished) {
          made++;
          streak++;
          best = Math.max(best, streak);
          dartsToFinish += thrown.length;
        } else streak = 0;
        attempt++;
        thrown = [];
        remaining = s.targets[attempt] ?? 0;
      }
    }
    const done = attempt >= s.targets.length;
    const dartsLeft = c.darts - thrown.length;
    const route = done ? null : bestCheckout(remaining, dartsLeft, c.mode);
    return {
      done,
      prompt: done ? 'Done' : String(remaining),
      detail: done ? `${made} of ${s.targets.length} finished` : `Attempt ${attempt + 1} of ${s.targets.length} · ${dartsLeft} dart${dartsLeft === 1 ? '' : 's'} left`,
      thrown,
      hint: route?.labels.join('  ') ?? null,
      aim: route ? [exact(route.darts[0]!)] : [],
      result: {
        darts: n,
        headline: `${made}/${s.targets.length} finished`,
        stats: [['Finished', `${made} of ${attempt}`], ['Success rate', pct(made, attempt)], ['Best streak', `${best}`], ['Darts per finish', made ? (dartsToFinish / made).toFixed(1) : '-']],
        metric: attempt ? made / attempt : 0,
        lowerIsBetter: false,
      },
    };
  }
  if (c.kind === 'SCORING') {
    const total = c.visits * 3;
    const used = s.darts.slice(0, total);
    const hit = (d: DartInput) => (c.target === 'TREBLES' ? d.multiplier === 3 : d.segment === c.target);
    const hits = used.filter(hit).length;
    const points = used.reduce((sum, d) => sum + dartPoints(d), 0);
    const done = n >= total;
    const visit = Math.floor(Math.min(n, total - 1) / 3) + 1;
    return {
      done,
      prompt: done ? 'Done' : c.target === 'TREBLES' ? 'Any treble' : String(c.target),
      aim: done ? [] : c.target === 'TREBLES' ? Array.from({ length: 20 }, (_, i) => ({ segment: i + 1, ring: 3 as const })) : [{ segment: c.target, ring: 0 }],
      detail: done ? `${hits} hits, ${points} points` : `Visit ${visit} of ${c.visits} · ${hits} hits so far`,
      thrown: done ? [] : n % 3 ? s.darts.slice(-(n % 3)) : [],
      hint: null,
      result: {
        darts: used.length,
        headline: `${hits}/${used.length} hits, ${points} pts`,
        stats: [['Hits', `${hits} of ${used.length}`], ['Hit rate', pct(hits, used.length)], ['Points', `${points}`], ['3-dart average', used.length ? ((points / used.length) * 3).toFixed(1) : '0']],
        metric: points,
        lowerIsBetter: false,
      },
    };
  }
  if (c.kind === 'RANDOM') {
    const per = c.perTarget ?? 1;
    const total = s.targets.length * per;
    const used = s.darts.slice(0, total);
    const outcomes = used.map((d, i) => {
      const t = s.targets[Math.floor(i / per)]!;
      const mult = t % 10;
      const hit = d.segment === Math.floor(t / 10) && (d.multiplier === mult || (!!c.anyRing && mult === 1 && d.multiplier > 1));
      return { mult, target: ringLabel(t), hit, points: hit ? d.multiplier : 0 };
    });
    const hits = outcomes.filter((o) => o.hit).length;
    const points = outcomes.reduce((sum, o) => sum + o.points, 0);
    let streak = 0;
    let bestStreak = 0;
    for (const o of outcomes) {
      streak = o.hit ? streak + 1 : 0;
      bestStreak = Math.max(bestStreak, streak);
    }
    const done = n >= total;
    const at = Math.floor(n / per);
    const t = s.targets[at];
    const seg = t === undefined ? 0 : Math.floor(t / 10);
    const label = t === undefined ? '' : ringLabel(t);
    const ringStat = (mult: number, name: string): [string, string][] => {
      const of = outcomes.filter((o) => o.mult === mult);
      return of.length ? [[name, `${of.filter((o) => o.hit).length} of ${of.length}`]] : [];
    };
    return {
      done,
      prompt: done ? 'Done' : label,
      detail: done ? `${hits} of ${total} hit` : `Target ${at + 1} of ${s.targets.length} · ${hits} hit so far${streak > 1 ? ` · ${streak} in a row` : ''}`,
      thrown: done ? [] : s.darts.slice(at * per),
      marks: done ? [] : outcomes.slice(at * per).map((o) => o.hit),
      history: outcomes.map(({ target, hit }) => ({ target, hit })),
      hint: null,
      aim: done || t === undefined ? [] : [{ segment: seg, ring: (t % 10) as 1 | 2 | 3 }],
      result: {
        darts: used.length,
        headline: c.anyRing ? `${hits}/${used.length} hit, ${points} pts` : `${hits}/${used.length} hit`,
        stats: [['Hits', `${hits} of ${used.length}`], ['Hit rate', pct(hits, used.length)], ['Best streak', `${bestStreak}`], ...(c.anyRing ? [['Points', `${points}`] as [string, string]] : []), ...ringStat(1, 'Singles'), ...ringStat(2, 'Doubles'), ...ringStat(3, 'Trebles')],
        metric: c.anyRing ? points : hits,
        lowerIsBetter: false,
      },
    };
  }
  const p = practiceView({ ...newPractice(c.startingScore, c.mode), darts: s.darts });
  const busts = p.visits.filter((v) => v.bust).length;
  const scored = c.startingScore - p.remaining;
  const legRoute = p.finished || p.remaining > 170 ? null : bestCheckout(p.remaining, 3 - p.current.darts.length, c.mode);
  return {
    done: p.finished,
    prompt: p.finished ? 'Game shot' : String(p.remaining),
    detail: p.finished ? `Finished in ${n} darts` : `${p.visits.length} visits so far`,
    thrown: p.current.darts,
    hint: legRoute?.labels.join('  ') ?? null,
    aim: legRoute ? [exact(legRoute.darts[0]!)] : [],
    result: {
      darts: n,
      headline: p.finished ? `${n} darts` : `${n} darts, not finished`,
      stats: [['Visits', `${p.visits.length}`], ['3-dart average', n ? ((scored / n) * 3).toFixed(1) : '0'], ['Busts', `${busts}`]],
      metric: p.finished ? n : Number.POSITIVE_INFINITY,
      lowerIsBetter: true,
    },
  };
}

export const drillThrow = (s: DrillSession, d: DartInput): DrillSession => (drillView(s).done ? s : { ...s, darts: [...s.darts, d] });
export const drillUndo = (s: DrillSession): DrillSession => ({ ...s, darts: s.darts.slice(0, -1) });
/** A finished, saved drill (stored in the player library like presets; no database change). */
export interface PracticeRecord {
  playerId: string;
  playerName: string;
  config: DrillConfig | import('./bot.ts').BotConfig;
  label: string;
  finishedAt: number;
  headline: string;
  stats: [string, string][];
  metric: number;
  lowerIsBetter: boolean;
  /** A match against the practice bot (kept out of "best results"; added up by level instead). */
  bot?: import('./bot.ts').BotRecord;
}

/** The best record of each drill setup, so "best" always compares like with like. */
export function bestRecords(records: PracticeRecord[]): PracticeRecord[] {
  const best = new Map<string, PracticeRecord>();
  for (const r of records) {
    const b = best.get(r.label);
    if (!b || (r.lowerIsBetter ? r.metric < b.metric : r.metric > b.metric)) best.set(r.label, r);
  }
  return [...best.values()];
}
