import { ORDER, polar, R, C, type Pt } from '../components/dartboardGeometry.ts';
import type { FfaDart } from '../engine/ffa.ts';

export interface DartMarker { n: number; at: Pt; exact: boolean }

/** Where to draw a visit's darts on the board. Keypad darts have no position, so they go in the middle of their bed, side by side. */
export function dartMarkers(darts: FfaDart[]): DartMarker[] {
  return darts.flatMap((d, i): DartMarker[] => {
    if (d.x !== undefined && d.y !== undefined) {
      // Further out than the drawn board there is nothing to point at.
      return Math.hypot(d.x, d.y) > 1.16 ? [] : [{ n: i + 1, at: [C + d.x * R, C + d.y * R], exact: true }];
    }
    if (!d.multiplier) return [];
    const same = darts.slice(0, i).filter((o) => o.x === undefined && o.segment === d.segment && o.multiplier === d.multiplier).length;
    const side = [0, -1, 1][same] ?? 0;
    if (d.segment >= 25) return [{ n: i + 1, at: [C + (d.segment === 25 ? 11 : 0) + side * 18, C], exact: false }];
    const r = d.multiplier === 1 ? 134 : d.multiplier === 2 ? 166 : 103;
    return [{ n: i + 1, at: polar(r, ORDER.indexOf(d.segment) * 18 + side * 7), exact: false }];
  });
}
