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
  /** One dart per target: a random number, a double with `doubleChance` percent, otherwise a treble. */
  | { kind: 'RANDOM'; darts: number; doubleChance: number }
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

export interface DrillView {
  done: boolean;
  /** What to aim at right now, big. */
  prompt: string;
  detail: string;
  /** Darts of the current attempt or visit. */
  thrown: DartInput[];
  /** A route to show on request (checkout drill). */
  hint: string | null;
  result: DrillResult;
}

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
    case 'RANDOM':
      return `Random targets, ${c.darts} darts, ${c.doubleChance}% doubles`;
    case 'LEG':
      return `${c.startingScore} leg`;
  }
}

/** Numbers in [min, max] that can be finished in `darts` darts under `mode`; empty when the range is impossible. */
export const finishableNumbers = (min: number, max: number, darts: number, mode: CheckoutMode): number[] =>
  Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i).filter((n) => bestCheckout(n, darts, mode) !== null);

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

/** Random drill: segment*10+multiplier per dart (e.g. 173 = T17, 92 = D9). */
export function pickRandomTargets(c: Extract<DrillConfig, { kind: 'RANDOM' }>, rng: () => number = Math.random): number[] {
  return Array.from({ length: c.darts }, () => {
    const segment = 1 + Math.floor(rng() * 20);
    return segment * 10 + (rng() * 100 < c.doubleChance ? 2 : 3);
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
    return {
      done,
      prompt: done ? 'Done' : String(remaining),
      detail: done ? `${made} of ${s.targets.length} finished` : `Attempt ${attempt + 1} of ${s.targets.length} · ${dartsLeft} dart${dartsLeft === 1 ? '' : 's'} left`,
      thrown,
      hint: done ? null : (bestCheckout(remaining, dartsLeft, c.mode)?.labels.join('  ') ?? null),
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
    const total = s.targets.length;
    const used = s.darts.slice(0, total);
    const outcomes = used.map((d, i) => {
      const seg = Math.floor(s.targets[i]! / 10);
      const mult = s.targets[i]! % 10;
      return { mult, hit: d.segment === seg && d.multiplier === mult };
    });
    const hits = outcomes.filter((o) => o.hit).length;
    const of = (mult: number) => outcomes.filter((o) => o.mult === mult);
    const done = n >= total;
    const t = s.targets[n];
    const label = t === undefined ? '' : `${t % 10 === 2 ? 'D' : 'T'}${Math.floor(t / 10)}`;
    return {
      done,
      prompt: done ? 'Done' : label,
      detail: done ? `${hits} of ${total} hit` : `Dart ${n + 1} of ${total} · ${hits} hit so far`,
      thrown: [],
      hint: null,
      result: {
        darts: used.length,
        headline: `${hits}/${used.length} hit`,
        stats: [['Hits', `${hits} of ${used.length}`], ['Hit rate', pct(hits, used.length)], ['Doubles', `${of(2).filter((o) => o.hit).length} of ${of(2).length}`], ['Trebles', `${of(3).filter((o) => o.hit).length} of ${of(3).length}`]],
        metric: hits,
        lowerIsBetter: false,
      },
    };
  }
  const p = practiceView({ ...newPractice(c.startingScore, c.mode), darts: s.darts });
  const busts = p.visits.filter((v) => v.bust).length;
  const scored = c.startingScore - p.remaining;
  return {
    done: p.finished,
    prompt: p.finished ? 'Game shot' : String(p.remaining),
    detail: p.finished ? `Finished in ${n} darts` : `${p.visits.length} visits so far`,
    thrown: p.current.darts,
    hint: p.finished ? null : (bestCheckout(p.remaining, 3 - p.current.darts.length, c.mode)?.labels.join('  ') ?? null),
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
