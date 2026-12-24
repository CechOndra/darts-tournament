import type { Muxer } from 'webm-muxer';
import type { Clip } from './replay.ts';

/** Automatic highlights end in what was scored: "Ann · 140", "Ann · Checkout". */
const SCORED = / · (\d+|Checkout)$/;

/** Which clips the reel shows, oldest first. The host's own choice always wins. */
export function reelClips(clips: Clip[]): Clip[] {
  const moments = new Set<string>();
  return [...clips].sort((a, b) => a.at - b.at).filter(clip => {
    // Titles identify highlights saved by older versions too.
    const highlight = SCORED.test(clip.title);
    // An undone and re-entered visit saves the same moment twice. Keep the first, which has the throw in it.
    const repeat = !!clip.moment && moments.has(clip.moment);
    if (clip.moment) moments.add(clip.moment);
    return clip.reel ?? (highlight && !repeat);
  });
}

export const MOVIE_CLIPS = 10;

/** One match's highlights, oldest first: checkouts, then the highest visits. Clips ticked by hand always stay. */
export function matchMovie(clips: Clip[]): Clip[] {
  const reel = reelClips(clips);
  const worth = (clip: Clip) => {
    const what = SCORED.exec(clip.title)?.[1];
    return what === 'Checkout' ? Infinity : Number(what ?? 0);
  };
  const best = new Set([...reel].sort((a, b) => worth(b) > worth(a) ? 1 : worth(b) < worth(a) ? -1 : 0).slice(0, MOVIE_CLIPS));
  return reel.filter(clip => clip.reel || best.has(clip));
}

/** Clips saved only for their last dart. One the host ticked for the reel is wanted. */
export const spareTrebles = (clips: Clip[]): Clip[] => clips.filter(c => / · T(17|18|19|20)$/.test(c.title) && !c.reel);

/** The clips of one event, on either board, or of one of its matches. */
export const clipsOf = (clips: Clip[], event: string, match?: string): Clip[] =>
  clips.filter(c => (c.tournament === event || c.tournament === event + ':2') && (match === undefined || c.match === match));

/** Read the VP8 frames out of a WebM written by our own recorder. Not a general WebM parser. */
export function* readFrames(file: Uint8Array): Generator<{ ms: number; key: boolean; data: Uint8Array }> {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let pos = 0;
  let cluster = 0;
  while (pos < file.length) {
    const idLength = Math.clz32(file[pos]!) - 23;
    let id = 0;
    for (let i = 0; i < idLength; i++) id = id * 256 + file[pos++]!;
    const sizeLength = Math.clz32(file[pos]!) - 23;
    let size = file[pos++]! & (0xff >> sizeLength);
    for (let i = 1; i < sizeLength; i++) size = size * 256 + file[pos++]!;
    // Segment, Cluster and BlockGroup hold what we need, so step inside them.
    if (id === 0x18538067 || id === 0x1f43b675 || id === 0xa0) continue;
    const end = pos + size;
    if (idLength > 4 || sizeLength > 8 || end > file.length) throw Error('Unreadable clip.');
    if (id === 0xe7) {
      cluster = 0;
      for (let i = pos; i < end; i++) cluster = cluster * 256 + file[i]!;
    }
    if (id === 0xa3 || id === 0xa1) {
      const data = file.subarray(pos + 4, end);
      yield { ms: cluster + view.getInt16(pos + 1), key: (data[0]! & 1) === 0, data };
    }
    pos = end;
  }
}

/** Append clips one after another without re-encoding, holding one clip in memory at a time. `closeUp` makes the video to add after a clip that has one. */
export async function joinClips(clips: Clip[], mux: Pick<Muxer<any>, 'addVideoChunkRaw' | 'finalize'>, closeUp?: (of: NonNullable<Clip['closeUp']>) => Promise<Blob>) {
  let start = 0;
  const add = async (video: Blob) => {
    let last = 0;
    for (const { ms, key, data } of readFrames(new Uint8Array(await video.arrayBuffer()))) {
      mux.addVideoChunkRaw(data, key ? 'key' : 'delta', (start + ms) * 1000);
      last = ms;
    }
    start += last + 40;
  };
  for (const clip of clips) {
    await add(clip.video);
    // A close-up that cannot be made must not cost the highlight itself.
    const extra = clip.closeUp && await closeUp?.(clip.closeUp).catch(() => null);
    if (extra) await add(extra);
  }
  mux.finalize();
}
