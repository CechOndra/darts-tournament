import type { LegDecision, Side } from './types.ts';

/**
 * Bull-off on a drawn board. Positions are in board units: the centre is 0,0 and 1 is the outer edge
 * of the double ring (170 mm on a regulation board), y grows downwards like the screen.
 */
export interface BullDart {
  x: number;
  y: number;
}

/** Regulation radii (mm / 170). */
export const BOARD_RADII = {
  innerBull: 6.35 / 170,
  outerBull: 15.9 / 170,
  trebleIn: 99 / 170,
  trebleOut: 107 / 170,
  doubleIn: 162 / 170,
} as const;

export const isBullDecision = (d: LegDecision | null | undefined): boolean => d === 'CLOSEST_TO_BULL_1P' || d === 'CLOSEST_TO_BULL_2P';

/** Darts each side throws: one, or one per player (at most two) for the two-player rule. */
export const bullDartsNeeded = (decision: LegDecision | null | undefined, players: number): number =>
  decision === 'CLOSEST_TO_BULL_2P' ? Math.max(1, Math.min(2, players)) : 1;

/** Where a scored dart landed, ready to store; empty when unknown. Three decimals is a fifth of a millimetre and keeps the saved game small. */
export const dartSpot = ({ x, y }: Partial<BullDart>): Partial<BullDart> =>
  Number.isFinite(x) && Number.isFinite(y) && Math.hypot(x!, y!) <= 2 ? { x: Math.round(x! * 1000) / 1000, y: Math.round(y! * 1000) / 1000 } : {};

export const bullDistance = (d: BullDart): number => Math.hypot(d.x, d.y);

/**
 * Closest dart wins (a side's best dart counts). Both best darts in the inner bull, or exactly
 * as close, is a tie: everybody throws again.
 */
export function bullOffWinner(darts: Record<Side, BullDart[]>): Side | 'TIE' {
  const best = (s: Side) => Math.min(...darts[s].map(bullDistance));
  const home = best('home');
  const away = best('away');
  if ((home <= BOARD_RADII.innerBull && away <= BOARD_RADII.innerBull) || home === away) return 'TIE';
  return home < away ? 'home' : 'away';
}

/**
 * Free-for-all bull-off: everyone throws one dart, the closest throws first, the next closest second, and so on.
 * Players level with each other (or all in the inner bull) throw again for their places. `darts` are in throwing order.
 */
export function bullOrder(players: number, darts: BullDart[]) {
  const groups = [Array.from({ length: players }, (_, i) => i)];
  let used = 0;
  for (;;) {
    const at = groups.findIndex((g) => g.length > 1);
    // `group`: who throws in this round, for the places from `place` on. `next` is null once everyone has a place.
    const group = groups[at] ?? [];
    const thrown = darts.slice(used, used + group.length);
    if (at === -1 || thrown.length < group.length) {
      return { order: groups.flat(), group, thrown, next: group[thrown.length] ?? null, place: groups.slice(0, Math.max(at, 0)).length + 1, again: used > 0 };
    }
    used += group.length;
    const distance = thrown.map((d) => Math.max(bullDistance(d), BOARD_RADII.innerBull));
    const places = [...new Set(distance)].sort((a, b) => a - b);
    groups.splice(at, 1, ...places.map((d) => group.filter((_, i) => distance[i] === d)));
  }
}
