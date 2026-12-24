import { describe, expect, it } from 'vitest';
import { dartMarkers } from './ffaMarkers.ts';

describe('dart markers', () => {
  it('puts an AutoDarts dart exactly where it landed', () => {
    expect(dartMarkers([{ segment: 20, multiplier: 3, x: 0.1, y: -0.6 }])).toEqual([{ n: 1, at: [217, 98], exact: true }]);
    expect(dartMarkers([{ segment: 0, multiplier: 0, x: 1.1, y: 0 }])).toHaveLength(1);
    expect(dartMarkers([{ segment: 0, multiplier: 0, x: 1.5, y: 0 }])).toEqual([]);
  });
  it('puts keypad darts in their bed, apart from each other, and skips a miss', () => {
    const [a, b, c] = dartMarkers([{ segment: 20, multiplier: 1 }, { segment: 0, multiplier: 0 }, { segment: 20, multiplier: 1 }]);
    expect(a).toEqual({ n: 1, at: [200, 66], exact: false });
    expect(b).toMatchObject({ n: 3, exact: false });
    expect(b!.at[0]).toBeLessThan(190);
    expect(c).toBeUndefined();
  });
});
