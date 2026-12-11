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
