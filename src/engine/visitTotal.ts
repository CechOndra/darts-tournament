import { oneDartFinish } from './bot.ts';
import { bestCheckout } from './checkout.ts';
import { dartPoints, evaluateDart, type DartInput } from './scoring.ts';
import type { CheckoutMode } from './types.ts';

const BEDS: DartInput[] = [
  ...([3, 2, 1] as const).flatMap((multiplier) => Array.from({ length: 20 }, (_, i): DartInput => ({ segment: 20 - i, multiplier }))),
  { segment: 50, multiplier: 1 },
  { segment: 25, multiplier: 1 },
  { segment: 0, multiplier: 0 },
];
const POOL = BEDS.sort((a, b) => dartPoints(b) - dartPoints(a));
const MISS: DartInput = { segment: 0, multiplier: 0 };
const misses = (n: number) => Array.from({ length: n }, () => MISS);

/** Exactly `n` darts that add up to `total`, highest first (null when none do). */
function split(total: number, n: number): DartInput[] | null {
  if (n === 0) return total === 0 ? [] : null;
  for (const d of POOL) {
    if (dartPoints(d) > total) continue;
    const rest = split(total - dartPoints(d), n - 1);
    if (rest) return [d, ...rest];
  }
  return null;
}

export interface VisitPlan {
  /** Counts of darts thrown at a double that fit the total. One entry = nothing to ask. */
  doubles: number[];
  /** The visit's darts when `atDouble` of them were thrown at a double (a finishing dart counts). */
  darts: (atDouble: number) => DartInput[];
}

/**
 * Darts for a visit typed as just its sum, so the normal dart engine keeps working (null: impossible, or it would bust;
 * a bust is entered as 0). The player is asked how many darts went at a double when that decides the checkout %:
 * on a finish, or when the visit ends on a double and the double was missed.
 * shortcut: the split is highest-first, not what was really thrown, so only the sum and the darts at a double are real.
 */
export function visitPlan(total: number, remaining: number, mode: CheckoutMode): VisitPlan | null {
  if (!Number.isInteger(total) || total < 0 || total > 180 || total > remaining) return null;
  if (total === remaining) {
    const route = bestCheckout(total, 3, mode)?.darts;
    if (!route) return null;
    const m = route.length;
    return { doubles: Array.from({ length: 4 - m }, (_, i) => i + 1), darts: (k) => [...route.slice(0, -1), ...misses(k - 1), route[m - 1]!] };
  }
  const s = [0, 1, 2, 3].find((n) => split(total, n));
  if (s === undefined) return null; // e.g. 179: no 3 darts make it
  const ask = !oneDartFinish(remaining, mode) && oneDartFinish(remaining - total, mode) && s < 3;
  const darts = (k: number) => (ask ? [...misses(3 - s - k), ...split(total, s)!, ...misses(k)] : split(total, 3)!);
  let r = remaining;
  for (const d of darts(0)) {
    const e = evaluateDart(d, r, mode);
    if (e.outcome === 'BUST') return null; // leaves a dead score: the player enters 0 for a bust instead
    r = e.remaining;
  }
  return { doubles: ask ? Array.from({ length: 4 - s }, (_, i) => i) : [0], darts };
}
