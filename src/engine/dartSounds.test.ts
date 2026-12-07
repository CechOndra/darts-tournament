import { describe, expect, it } from 'vitest';
import { dartSoundKind } from './dartSounds.ts';

describe('dart sound kind', () => {
  it('picks the most special sound for each dart', () => {
    expect(dartSoundKind({ segment: 20, multiplier: 3 })).toBe('HOT');
    expect(dartSoundKind({ segment: 19, multiplier: 3 })).toBe('HOT');
    expect(dartSoundKind({ segment: 18, multiplier: 3 })).toBe('TREBLE');
    expect(dartSoundKind({ segment: 20, multiplier: 2 })).toBe('DOUBLE');
    expect(dartSoundKind({ segment: 50, multiplier: 2 })).toBe('BULL');
    expect(dartSoundKind({ segment: 25, multiplier: 1 })).toBe('BULL');
    expect(dartSoundKind({ segment: 0, multiplier: 0 })).toBe('MISS');
    expect(dartSoundKind({ segment: 20, multiplier: 1 })).toBe('HIGH');
    expect(dartSoundKind({ segment: 17, multiplier: 1 })).toBeNull();
  });
});
