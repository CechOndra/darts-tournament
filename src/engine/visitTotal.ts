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
  /** The ways the visit can have gone. One entry = nothing to ask. `short` is for the button, so the question fits on a phone. */
  options: { label: string; short: string; darts: DartInput[] }[];
}

const dartsLabel = (n: number) => `${n} dart${n > 1 ? 's' : ''}`;

/**
 * Darts for a visit typed as just its sum, so the normal dart engine keeps working (null: impossible, or it would bust;
 * a bust is entered as 0). The player is asked what decides the checkout %: on a finish, how many darts the visit took
 * and how many went at the double (darts before reaching it are wasted misses); when the visit ends on a double that was
 * missed, how many darts went at it.
 * shortcut: the split is highest-first, not what was really thrown, so only the sum and the darts at a double are real.
 */
export function visitPlan(total: number, remaining: number, mode: CheckoutMode): VisitPlan | null {
  if (!Number.isInteger(total) || total < 0 || total > 180 || total > remaining) return null;
  if (total === remaining) {
    const route = [1, 2, 3].map((n) => bestCheckout(total, n, mode)).find(Boolean)?.darts; // fewest darts, not the cheapest route
    if (!route) return null;
    const m = route.length;
    const options: VisitPlan['options'] = [];
    for (let n = m; n <= 3; n++)
      for (let k = 1; k <= n - m + 1; k++) {
        const wasted = n - m + 1 - k;
        if (wasted && oneDartFinish(remaining, mode)) continue; // already on a double: every dart is at it
        options.push({ label: `${dartsLabel(n)} · ${k} at double`, short: `${n} / ${k}`, darts: [...misses(wasted), ...route.slice(0, -1), ...misses(k - 1), route[m - 1]!] });
      }
    return { options };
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
  return { options: ask ? Array.from({ length: 4 - s }, (_, k) => ({ label: `${k} at double`, short: `${k}`, darts: darts(k) })) : [{ label: '', short: '', darts: darts(0) }] };
}
