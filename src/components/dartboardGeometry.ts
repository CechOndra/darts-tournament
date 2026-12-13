/** Dartboard drawing in a 400x400 board space (centre C, double-ring outer radius R). */
export type Pt = [number, number];
export const R = 170;
export const C = 200;
export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
// Ring edges (inner, outer) in the same units as R: bull, outer bull, inner single, triple, outer single, double.
export const RINGS = { bull: [0, 6.35], outerBull: [6.35, 15.9], inner: [15.9, 99], triple: [99, 107], outer: [107, 162], double: [162, 170] } as const;
/** Wedges whose singles are black on a real board. */
export const BLACK = new Set([20, 18, 13, 10, 2, 3, 7, 8, 14, 12]);

export const polar = (r: number, deg: number): Pt => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)];
export function sector(r0: number, r1: number, a0: number, a1: number): string {
  const [x0, y0] = polar(r1, a0), [x1, y1] = polar(r1, a1), [x2, y2] = polar(r0, a1), [x3, y3] = polar(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
}
