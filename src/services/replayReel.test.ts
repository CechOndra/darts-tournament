import { describe, expect, it } from 'vitest';
import { ArrayBufferTarget, Muxer } from 'webm-muxer';
import type { Clip } from './replay.ts';
import { joinClips, readFrames, reelClips } from './replayReel.ts';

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

  it('refuses a damaged clip', async () => {
    const bytes = new Uint8Array(await video(30, 1).arrayBuffer());
    expect(() => [...readFrames(bytes.subarray(0, 5000))]).toThrow('Unreadable');
  });
});
