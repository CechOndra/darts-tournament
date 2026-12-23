import { describe, expect, it } from 'vitest';
import { boardBox, boardToPicture, validMarks, zoomRect, zoomTransform, type Point } from './replayZoom.ts';

/** A pinhole camera above the board looking down at it, like the AutoDarts ones. */
function camera({ x, y }: Point): Point {
  const tilt = 0.9, away = 2.4;
  const depth = away - y * Math.sin(tilt);
  return { x: 0.5 + 0.7 * x / depth, y: 0.45 + 1.2 * y * Math.cos(tilt) / depth };
}
const marks = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }].map(camera);

describe('dart zoom', () => {
  it('finds any board position in a tilted camera picture from the four marks', () => {
    const at = boardToPicture(marks);
    for (const p of [{ x: 0, y: 0 }, { x: 0, y: -0.61 }, { x: -0.2, y: -0.67 }, { x: 0.55, y: 0.4 }]) {
      expect(at(p).x).toBeCloseTo(camera(p).x, 6);
      expect(at(p).y).toBeCloseTo(camera(p).y, 6);
    }
  });
  it('accepts the marks upside down but not in the wrong order, on one spot or incomplete', () => {
    expect(validMarks(marks)).toBe(true);
    expect(validMarks(marks.map(p => ({ x: 1 - p.x, y: 1 - p.y })))).toBe(true);
    for (const bad of [[...marks].reverse(), marks.slice(1), Array(4).fill(marks[0]), [marks[0], marks[2], marks[1], marks[3]], null]) expect(validMarks(bad)).toBe(false);
  });
  it('records the whole board inside the picture and never zooms past the edge', () => {
    const box = boardBox(marks);
    for (const p of marks) {
      expect(p.x > box.x && p.x < box.x + box.size).toBe(true);
      expect(p.y > box.y && p.y < box.y + box.size).toBe(true);
    }
    expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(0);
    expect(Math.max(box.x, box.y) + box.size).toBeLessThanOrEqual(1);
    expect(zoomTransform({ x: 0.5, y: 0 })).toBe('scale(2.5) translate(0.00%, 30.00%)');
  });
  it('starts a video file on the whole board and ends with the dart in the middle', () => {
    const dart = { x: 0.4, y: 0.6 };
    expect(zoomRect(dart, 0, 1280, 720)).toEqual({ x: 0, y: 0, w: 1280, h: 720 });
    const end = zoomRect(dart, 5000, 1280, 720);
    expect(end.x + dart.x * end.w).toBeCloseTo(640);
    expect(end.y + dart.y * end.h).toBeCloseTo(360);
    const corner = zoomRect({ x: 0, y: 1 }, 5000, 1280, 720);
    expect([corner.x, corner.y + corner.h]).toEqual([0, 720].map(n => expect.closeTo(n)));
  });
});
