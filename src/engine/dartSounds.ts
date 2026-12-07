import type { DartSoundKind } from './types.ts';

export const DART_SOUND_LABEL: Record<DartSoundKind, { name: string; description: string }> = {
  HOT: { name: 'Treble 20 and treble 19', description: 'The big scoring trebles: a bright double ding.' },
  TREBLE: { name: 'Other trebles', description: 'A single bell.' },
  DOUBLE: { name: 'Doubles', description: 'A short wooden knock (can get a lot on a finish).' },
  BULL: { name: 'Bull and outer bull', description: 'A low thud with a ding.' },
  HIGH: { name: 'Single 20, 19 and 18', description: 'A dart thudding into the board. Off unless you switch it on.' },
  MISS: { name: 'Misses', description: 'A swoosh, like an arrow flying past your ear.' },
};

/** One sound per dart, most special first (T20 is a treble, but it gets the T20 sound). Null = silent. */
export function dartSoundKind(d: { segment: number; multiplier: number }): DartSoundKind | null {
  if (d.segment === 0 || d.multiplier === 0) return 'MISS';
  if (d.segment === 25 || d.segment === 50) return 'BULL';
  if (d.multiplier === 3) return d.segment === 20 || d.segment === 19 ? 'HOT' : 'TREBLE';
  if (d.multiplier === 2) return 'DOUBLE';
  return d.segment >= 18 ? 'HIGH' : null;
}
