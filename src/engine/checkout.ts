import { dartLabel, dartPoints, isDoubleDart, isTripleDart, isValidFinishDart, type DartInput } from './scoring.ts';
import { FINISH_TYPES, type CheckoutMode, type FinishType, type SpecialRules } from './types.ts';

/**
 * Checkout solver: the easiest finish for each kind of finishing dart (single, double, treble)
 * that the checkout mode allows.
 */

export interface CheckoutRoute {
  darts: DartInput[];
  labels: string[];
  cost: number;
}

const ALL_DARTS: DartInput[] = [
  ...[1, 2, 3].flatMap((multiplier) =>
    Array.from({ length: 20 }, (_, i) => ({ segment: 20 - i, multiplier: multiplier as 1 | 2 | 3 })),
  ),
  { segment: 25, multiplier: 1 },
  { segment: 50, multiplier: 1 },
];

/**
 * Route cost = sum of -ln(hit probability) for a social-league player, so the
 * "safe" route is the most likely one to come off (singles >> doubles > trebles > bull).
 */
const P_SINGLE = 0.8;
const P_DOUBLE = 0.3;
const P_TREBLE = 0.25;
const P_OUTER_BULL = 0.35;
const P_BULL = 0.12;
/** Favoured finishing doubles (split-friendly) get a small preference. */
const DOUBLE_PREFERENCE: Record<number, number> = { 20: -0.08, 16: -0.12, 8: -0.08, 10: -0.05, 18: -0.03, 12: -0.03, 4: -0.03 };

function dartCost(d: DartInput, finishing: boolean): number {
  if (d.segment === 50) return -Math.log(P_BULL);
  if (d.segment === 25) return -Math.log(P_OUTER_BULL);
  if (d.multiplier === 3) return -Math.log(P_TREBLE);
  if (d.multiplier === 2) return -Math.log(P_DOUBLE) + (finishing ? (DOUBLE_PREFERENCE[d.segment] ?? 0) : 0);
  return -Math.log(P_SINGLE);
}

type FinishFilter = 'ANY' | FinishType;

const cache = new Map<string, CheckoutRoute | null>();

function passesFilter(d: DartInput, filter: FinishFilter): boolean {
  if (filter === 'ANY') return true;
  if (filter === 'SINGLE') return !isDoubleDart(d) && !isTripleDart(d);
  return filter === 'DOUBLE' ? isDoubleDart(d) : isTripleDart(d);
}

/** Cheapest route that finishes exactly `score` within `dartsLeft` darts. */
export function bestCheckout(score: number, dartsLeft: number, mode: CheckoutMode, filter: FinishFilter = 'ANY'): CheckoutRoute | null {
  if (score < 2 && mode !== 'STRAIGHT_OUT' && mode !== 'SINGLE_DOUBLE_OUT') return null;
  if (score < 1 || score > 180 || dartsLeft < 1) return null;
  const key = `${score}|${dartsLeft}|${mode}|${filter}`;
  if (cache.has(key)) return cache.get(key)!;

  let best: CheckoutRoute | null = null;
  const consider = (darts: DartInput[]) => {
    const cost = darts.reduce((sum, d, i) => sum + dartCost(d, i === darts.length - 1), 0) + darts.length * 0.02;
    if (!best || cost < best.cost - 1e-9) best = { darts, labels: darts.map(dartLabel), cost };
  };
  const finishers = (remaining: number) =>
    ALL_DARTS.filter((d) => dartPoints(d) === remaining && isValidFinishDart(d, remaining, mode) && passesFilter(d, filter));

  for (const f of finishers(score)) consider([f]);
  if (dartsLeft >= 2) {
    for (const a of ALL_DARTS) {
      const r1 = score - dartPoints(a);
      if (r1 <= 0) continue;
      for (const f of finishers(r1)) consider([a, f]);
      if (dartsLeft >= 3) {
        for (const b of ALL_DARTS) {
          const r2 = r1 - dartPoints(b);
          if (r2 <= 0) continue;
          for (const f of finishers(r2)) consider([a, b, f]);
        }
      }
    }
  }
  cache.set(key, best);
  return best;
}

export interface CheckoutLine {
  type: FinishType;
  route: CheckoutRoute;
  /** Special-rule points this finish earns (0 = none). */
  bonus: number;
}

/** One line per shown finish type that can still be done this visit. */
export function checkoutLines(score: number, dartsLeft: number, mode: CheckoutMode, special: SpecialRules, shown: readonly FinishType[] = FINISH_TYPES): CheckoutLine[] {
  const points = {
    SINGLE: 0,
    DOUBLE: special.doubleCheckoutBonus.enabled ? special.doubleCheckoutBonus.points : 0,
    TRIPLE: special.tripleCheckoutBonus.enabled ? special.tripleCheckoutBonus.points : 0,
  };
  return FINISH_TYPES.filter((type) => shown.includes(type)).flatMap((type) => {
    const route = bestCheckout(score, dartsLeft, mode, type);
    return route ? [{ type, route, bonus: points[type] }] : [];
  });
}
