import { BOARD_RADII as R } from './bullOff.ts';
import type { FfaDart } from './ffa.ts';

/** The monster game: an attack that hurts more the further a dart is from the bull, or from a thin ring. Used by boss.ts. */
export type RingAim = 'BULL' | 'TRIPLE' | 'DOUBLE';
export interface RingBand { /** The furthest it reaches, in board units (see bullOff.ts). */ to: number; damage: number; color: string }
export interface RingAttack { name: string; at: RingAim; bands: RingBand[]; /** What a dart off the board leaves you. */ left: number }

export const RING_AIM: Record<RingAim, { label: string; /** How far from the middle of the board. */ r: number }> = {
  BULL: { label: 'the bull', r: 0 },
  TRIPLE: { label: 'the triple ring', r: (R.trebleIn + R.trebleOut) / 2 },
  DOUBLE: { label: 'the double ring', r: (R.doubleIn + 1) / 2 },
};
const THIN = [(R.trebleOut - R.trebleIn) / 2, 0.12, 0.22, 0.32, 0.42, 1];
const STEPS: Record<RingAim, number[]> = { BULL: [R.outerBull, 0.25, 0.42, R.trebleIn, 0.8, 1], TRIPLE: THIN, DOUBLE: THIN };
/** What the bands take, the best one first. */
const DAMAGE = {
  hp: { 1: [0, 5, 10, 15, 20, 25], 2: [0, 10, 20, 30, 40, 50], 3: [10, 20, 30, 40, 50, 60] },
  hearts: { 1: [0, 0, 0, 1, 1, 1], 2: [0, 0, 1, 1, 2, 2], 3: [0, 1, 1, 2, 2, 2] },
};
const COLORS = { hp: ['#22c55e', '#a3e635', '#fde047', '#fbbf24', '#f97316', '#ef4444'], hearts: ['#22c55e', '#facc15', '#ef4444'] };

export function ringAttack({ name, at }: Pick<RingAttack, 'name' | 'at'>, level: 1 | 2 | 3, hp: boolean, left: number): RingAttack {
  const damage = DAMAGE[hp ? 'hp' : 'hearts'][level];
  const bands = STEPS[at].map((to, i) => ({ to, damage: damage[i]!, color: hp ? COLORS.hp[i]! : COLORS.hearts[damage[i]!]! }));
  return { name, at, left, bands: bands.filter((b, i) => b.damage !== bands[i + 1]?.damage) };
}

/** The rings on the board, from the inside out: around a thin ring every band is there twice. */
export function ringZones({ at, bands }: RingAttack): { from: number; to: number; band: RingBand }[] {
  const { r } = RING_AIM[at];
  return bands.flatMap((band, i) => {
    const inner = bands[i - 1]?.to ?? 0;
    const sides = !r ? [[inner, band.to]] : i ? [[r - band.to, r - inner], [r + inner, r + band.to]] : [[r - band.to, r + band.to]];
    return sides.map(([from, to]) => ({ from: Math.max(0, from!), to: Math.min(1, to!), band })).filter((z) => z.to - z.from > 0.001);
  }).sort((a, b) => a.from - b.from);
}

/** The band a dart is in; none off the board. A dart typed by hand has no position: a single is then somewhere in the middle. */
export function bandAt({ at, bands }: RingAttack, { segment, multiplier, x, y }: FfaDart): RingBand | undefined {
  if (!segment) return undefined;
  if (at === 'BULL' ? segment >= 25 : multiplier === (at === 'TRIPLE' ? 3 : 2)) return bands[0];
  const r = x !== undefined && y !== undefined ? Math.hypot(x, y) : segment >= 25 ? 0 : multiplier === 3 ? RING_AIM.TRIPLE.r : multiplier === 2 ? RING_AIM.DOUBLE.r : undefined;
  if (r === undefined) return bands[Math.floor(bands.length / 2)];
  return bands.find((b) => Math.abs(r - RING_AIM[at].r) <= b.to) ?? bands.at(-1);
}
