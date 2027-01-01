import { describe, expect, it } from 'vitest';
import { closeUpOf, instantReplay, withCloseUps, RATES, readPlayback, readPrefs, replayRate, replayTimeout } from './replayPlayback.ts';

const clip = { id: 'a', tournament: 't', match: 'm', title: 'Ann · 180', at: 1, video: new Blob(['x']) };

describe('replay playback', () => {
  it('accepts the offered speeds and falls back to normal speed', () => {
    for (const rate of RATES) expect(replayRate(rate)).toBe(rate);
    for (const bad of [undefined, null, 0, -1, 2, NaN, Infinity, '0.5', {}]) expect(replayRate(bad)).toBe(1);
  });

  it('allows a full buffer to finish at every speed, and still gives up', () => {
    for (const rate of RATES) {
      expect(replayTimeout(rate)).toBeGreaterThan(22_000 / rate);
      expect(replayTimeout(rate)).toBeLessThanOrEqual(60_000);
    }
  });

  it('plays legacy messages at normal speed', () => {
    expect(readPlayback(clip, 't')).toEqual({ clips: [clip], rate: 1, overlay: true });
  });

  it('reads a reel, and an empty one as stop', () => {
    expect(readPlayback({ tournament: 't', clips: [clip, clip], rate: 0.5, overlay: false }, 't')).toEqual({ clips: [clip, clip], rate: 0.5, overlay: false });
    expect(readPlayback({ tournament: 't', clips: [] }, 't')?.clips).toEqual([]);
    expect(readPlayback({ tournament: 't', clips: [clip], slowUntil: 3.5 }, 't')?.slowUntil).toBe(3.5);
    expect(readPlayback({ tournament: 't', clips: [clip], slowUntil: 'x' }, 't')).not.toHaveProperty('slowUntil');
  });

  it('ignores other boards and malformed messages', () => {
    expect(readPlayback(clip, 't:2')).toBeNull();
    expect(readPlayback({ ...clip, video: 'no' }, 't')).toBeNull();
    expect(readPlayback({ tournament: 't', clips: [clip, null] }, 't')).toBeNull();
    expect(readPlayback(null, 't')).toBeNull();
  });

  it('keeps automatic replays off until the host opts in', () => {
    const defaults = { rate: 1, overlay: true, zoom: true, instant: false, monster: false, off: [], playVisits: 0, seconds: 10, visits: 0, trebles: true, mp4: true };
    for (const saved of [null, {}, 'x', { rate: 9, instant: 'yes', off: 'max', playVisits: 60, seconds: 999, visits: 5 }]) expect(readPrefs(saved)).toEqual(defaults);
    const chosen = { rate: 0.5, overlay: false, zoom: false, instant: true, monster: true, off: ['treble'], playVisits: 100, seconds: 5, visits: 80, trebles: false, mp4: false };
    expect(readPrefs(chosen)).toEqual(chosen);
    expect(readPrefs({ instant: true, moments: ['max', 'checkout'] }).off).toEqual([]); // saved before trebles existed
  });
  it('plays big visits on Stage by themselves when chosen', () => {
    const prefs = readPrefs({ instant: true, playVisits: 80 });
    const visit = (scored: number, kind: 'max' | 'checkout' | 'treble' | null = null) => ({ scored, kind });
    expect(instantReplay(visit(100), prefs, false)).toBe('visit');
    expect(instantReplay(visit(80), prefs, false)).toBe('visit');
    expect(instantReplay(visit(79), prefs, true)).toBeNull();
    expect(instantReplay(visit(100, 'treble'), prefs, true)).toBe('visit'); // once, not the dart as well
    expect(instantReplay(visit(62, 'treble'), prefs, true)).toBe('dart');
    expect(instantReplay(visit(62, 'treble'), prefs, false)).toBeNull();
    expect(instantReplay(visit(0, 'checkout'), prefs, false)).toBe('visit');
    expect(instantReplay(visit(180, 'max'), { ...prefs, off: ['max'] }, true)).toBeNull(); // switched off stays off
    expect(instantReplay(visit(100), { ...prefs, playVisits: 0 }, true)).toBeNull();
    expect(instantReplay(visit(180, 'max'), { ...prefs, instant: false }, true)).toBeNull();
    expect(instantReplay({ ...visit(180, 'max'), monster: true }, prefs, true)).toBeNull(); // never in the monster game…
    expect(instantReplay({ ...visit(180, 'max'), monster: true }, { ...prefs, monster: true }, true)).toBe('visit'); // …unless chosen
  });
  it('plays a close-up right after its clip, unless zoom is off', () => {
    const clip = { id: '1', tournament: 't', match: 'm', title: 'x', at: 1, video: new Blob(['main']) };
    const close = { ...clip, closeUp: { video: new Blob(['close']), x: 0.4, y: 0.6 } };
    expect(closeUpOf(close)).toMatchObject([{ video: close.closeUp.video, zoom: { x: 0.4, y: 0.6 }, closeUp: undefined }]);
    expect(withCloseUps([close, clip], true).map(c => !!c.zoom)).toEqual([false, true, false]);
    expect(withCloseUps([close, clip], false)).toEqual([close, clip]);
  });
});
