import { describe, expect, it } from 'vitest';
import { ArrayBufferTarget, Muxer } from 'webm-muxer';
import type { Clip } from './replay.ts';
import { clipsOf, joinClips, matchMovie, readFrames, reelClips, spareTrebles } from './replayReel.ts';

const clip = (id: string, at: number, title: string, extra: Partial<Clip> = {}): Clip =>
  ({ id, at, title, tournament: 't', match: 'm', video: new Blob([]), ...extra });
const ids = (clips: Clip[]) => reelClips(clips).map(c => c.id);
const muxer = () => new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'V_VP8', width: 1280, height: 720 }, firstTimestampBehavior: 'offset' });

/** Frames 40 ms apart, a keyframe each second. The first VP8 bit is 0 on keyframes. */
function video(count: number, seed: number) {
  const mux = muxer();
  for (let i = 0; i < count; i++) {
    const data = new Uint8Array(20 + i * 200).fill(seed);
    data[0] = i % 25 ? 1 : 0;
    mux.addVideoChunkRaw(data, i % 25 ? 'delta' : 'key', 5_000_000 + i * 40_000);
  }
  mux.finalize();
  return new Blob([mux.target.buffer]);
}

describe('highlight reel', () => {
  it('plays 180s and checkouts in order, including clips from older versions', () => {
    expect(ids([clip('c', 3, 'Bob · Checkout'), clip('m', 2, 'Highlight'), clip('i', 4, 'Instant replay'), clip('a', 1, 'Ann · 180')])).toEqual(['a', 'c']);
  });

  it('shows a re-entered visit once and respects the host', () => {
    const clips = [clip('a', 1, 'Ann · 180', { moment: 'm/0/0' }), clip('b', 2, 'Ann · 180', { moment: 'm/0/0' }), clip('m', 3, 'Highlight')];
    expect(ids(clips)).toEqual(['a']);
    expect(ids([{ ...clips[0]!, reel: false }, { ...clips[1]!, reel: true }, { ...clips[2]!, reel: true }])).toEqual(['b', 'm']);
  });

  it('keeps the ten best of a match, in order, and everything ticked by hand', () => {
    const visits = [80, 95, 100, 180, 81, 140, 82, 120, 83, 84, 85].map((n, i) => clip('v' + n, i, 'Ann · ' + n));
    const all = [clip('hand', -1, 'Highlight', { reel: true }), ...visits, clip('out', 20, 'Bob · Checkout'), clip('t', 21, 'Bob · T19')];
    expect(matchMovie(all).map(c => c.id)).toEqual(['hand', 'v95', 'v100', 'v180', 'v140', 'v82', 'v120', 'v83', 'v84', 'v85', 'out']);
    expect(matchMovie(visits.slice(0, 1)).map(c => c.id)).toEqual(['v80']);
    expect(matchMovie([])).toEqual([]);
  });

  it('clears out only treble clips nobody picked', () => {
    const all = [clip('t', 1, 'Ann · T20'), clip('kept', 2, 'Ann · T19', { reel: true }), clip('140', 3, 'Ann · 140'), clip('out', 4, 'T20 · Checkout'), clip('h', 5, 'Highlight')];
    expect(spareTrebles(all).map(c => c.id)).toEqual(['t']);
  });

  it('finds the clips of an event on both boards, or of one match', () => {
    const all = [clip('a', 1, 'x', { match: 'm1' }), clip('b', 2, 'x', { match: 'm2', tournament: 't:2' }), clip('c', 3, 'x', { tournament: 't2' })];
    expect(clipsOf(all, 't').map(c => c.id)).toEqual(['a', 'b']);
    expect(clipsOf(all, 't', 'm2').map(c => c.id)).toEqual(['b']);
  });

  it('joins clips back to back with every frame intact', async () => {
    const sources = [video(60, 7), video(30, 9)];
    const mux = muxer();
    await joinClips(sources.map((v, i) => clip('' + i, i, 'x', { video: v })), mux);
    const joined = [...readFrames(new Uint8Array(mux.target.buffer))];
    const originals = await Promise.all(sources.map(async v => [...readFrames(new Uint8Array(await v.arrayBuffer()))]));
    expect(originals.map(o => o.length)).toEqual([60, 30]);
    expect(joined.map(f => f.ms)).toEqual(Array.from({ length: 90 }, (_, i) => i * 40));
    expect(joined.map(f => f.key)).toEqual(originals.flat().map(f => f.key));
    expect(joined.map(f => f.data)).toEqual(originals.flat().map(f => f.data));
  });

  it('adds the close-up after its clip, and leaves it out when it cannot be made', async () => {
    const closeUp = { video: new Blob([]), x: 0.5, y: 0.5 };
    const clips = [clip('a', 1, 'x', { video: video(30, 7), closeUp }), clip('b', 2, 'x', { video: video(25, 9) })];
    const join = async (make?: () => Promise<Blob>) => {
      const mux = muxer();
      await joinClips(clips, mux, make);
      return [...readFrames(new Uint8Array(mux.target.buffer))].map(f => f.data[1]);
    };
    const runs = (seeds: (number | undefined)[]) => seeds.filter((s, i) => s !== seeds[i - 1]);
    expect(runs(await join(async () => video(20, 5)))).toEqual([7, 5, 9]);
    expect(runs(await join(() => Promise.reject(Error('no decoder'))))).toEqual([7, 9]);
    expect(runs(await join())).toEqual([7, 9]);
  });

  it('refuses a damaged clip', async () => {
    const bytes = new Uint8Array(await video(30, 1).arrayBuffer());
    expect(() => [...readFrames(bytes.subarray(0, 5000))]).toThrow('Unreadable');
  });
});
