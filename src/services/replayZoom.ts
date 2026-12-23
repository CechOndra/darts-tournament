import type { BullDart } from '../engine/bullOff.ts';

/** A place in a camera picture, 0 to 1 from the top left. */
export interface Point { x: number; y: number }

/** Where to click on the board: the outside of the double ring, in this order. */
export const MARKS = ['20', '6', '3', '11'] as const;
export const ZOOM = 2.5;

/** Four usable marks: finite, and going round the board clockwise as any camera in front of it sees them. */
export function validMarks(marks: unknown): marks is Point[] {
  if (!Array.isArray(marks) || marks.length !== 4 || !marks.every(p => Number.isFinite(p?.x) && Number.isFinite(p?.y))) return false;
  return marks.every((a: Point, i) => {
    const b = marks[(i + 1) % 4] as Point, c = marks[(i + 2) % 4] as Point;
    return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 0.001;
  });
}

/** Board position (bullOff.ts units) to its place in the camera picture, perspective included. */
export function boardToPicture([a, b, c, d]: Point[]): (p: BullDart) => Point {
  // The marks are the corners of a square in u and v below, so this is the usual square-to-quad mapping.
  const [p0, p1, p2, p3] = [a!, b!, c!, d!];
  const sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y;
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return ({ x, y }) => {
    const u = (1 + x + y) / 2, v = (1 - x + y) / 2;
    const w = g * u + h * v + 1;
    return {
      x: ((p1.x - p0.x + g * p1.x) * u + (p3.x - p0.x + h * p3.x) * v + p0.x) / w,
      y: ((p1.y - p0.y + g * p1.y) * u + (p3.y - p0.y + h * p3.y) * v + p0.y) / w,
    };
  };
}

/** A circle on the board as the camera sees it. */
export const ring = (marks: Point[], radius: number): Point[] => {
  const at = boardToPicture(marks);
  return Array.from({ length: 48 }, (_, i) => at({ x: radius * Math.cos(i * Math.PI / 24), y: radius * Math.sin(i * Math.PI / 24) }));
};

/** The part of the picture worth recording: the board with a margin, in the shape of the picture. */
export function boardBox(marks: Point[]) {
  const points = ring(marks, 1.1);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const size = Math.min(1, Math.max(right - left, bottom - top));
  const place = (middle: number) => Math.min(1 - size, Math.max(0, middle - size / 2));
  return { x: place((left + right) / 2), y: place((top + bottom) / 2), size };
}

/** CSS that brings a point of the picture to the middle without showing past its edges. */
export function zoomTransform({ x, y }: Point) {
  const reach = 0.5 - 0.5 / ZOOM;
  const shift = (n: number) => (100 * Math.min(reach, Math.max(-reach, 0.5 - n))).toFixed(2) + '%';
  return `scale(${ZOOM}) translate(${shift(x)}, ${shift(y)})`;
}
