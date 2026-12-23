import { ArrayBufferTarget, FileSystemWritableFileStreamTarget, Muxer } from 'webm-muxer';
import { paintReplay, type Corner, type Layout } from './replayLayout.ts';
import { BOARD } from './autodarts.ts';
import type { ClipInfo } from './replayMoment.ts';
import { joinClips } from './replayReel.ts';

const WIDTH = 1280, HEIGHT = 720;

export interface Clip {
  id: string;
  tournament: string;
  match: string;
  title: string;
  at: number;
  video: Blob;
  /** Missing on clips saved by older versions, and on clips saved before the first dart. */
  info?: ClipInfo;
  /** The visit an automatic highlight belongs to. */
  moment?: string;
  /** The host's choice for the reel. Unset follows the default. */
  reel?: boolean;
}

/** Write clips into one WebM on disk. */
export async function exportReel(clips: Clip[], stream: FileSystemWritableFileStream) {
  try {
    await joinClips(clips, new Muxer({ target: new FileSystemWritableFileStreamTarget(stream), video: { codec: 'V_VP8', width: WIDTH, height: HEIGHT } }));
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => undefined);
    throw error;
  }
}

export async function clipStore(action: 'list' | 'save' | 'remove', tournament: string, clip?: Clip): Promise<Clip[]> {
  const request = indexedDB.open('darts-go-replays', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('clips', { keyPath: 'id' }).createIndex('tournament', 'tournament');
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('clips', action === 'list' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('clips');
      if (action === 'save' && clip) store.put(clip);
      if (action === 'remove' && clip) store.delete(clip.id);
      const all = store.index('tournament').getAll(tournament);
      tx.oncomplete = () => resolve((all.result as Clip[]).sort((a, b) => b.at - a.at));
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

type Player = { id: string; video: HTMLVideoElement; track: MediaStreamTrack };
type Angle = { id: string; image: HTMLImageElement };

export interface ReplaySources {
  player: string;
  board: string;
  track?: MediaStreamTrack;
}

function releasePlayer(player?: Player) {
  if (!player) return;
  player.track.onended = null;
  player.track.stop();
  player.video.srcObject = null;
}

function releaseAngle(angle?: Angle) {
  if (!angle) return;
  angle.image.onerror = null;
  angle.image.removeAttribute('src');
}

async function openPlayer(id: string): Promise<Player> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
    deviceId: { exact: id }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 },
  } });
  const video = document.createElement('video');
  const track = stream.getVideoTracks()[0]!;
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await video.play();
    if (track.readyState !== 'live') throw Error('Player camera disconnected.');
    return { id, video, track };
  } catch (error) {
    releasePlayer({ id, video, track });
    throw error;
  }
}

async function openAngle(id: string): Promise<Angle> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  let failed = false;
  image.onerror = () => { failed = true; };
  image.src = BOARD + '/api/streams/cams/' + id;
  // A continuous MJPEG response need not finish loading. Wait for its first frame.
  const deadline = performance.now() + 6000;
  while (!image.naturalWidth && !failed && performance.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (failed || !image.naturalWidth) {
    releaseAngle({ id, image });
    throw Error('No board picture. Check AutoDarts detection and local network access.');
  }
  return { id, image };
}

// The encoder and keyframe history survive camera and composition changes.
export async function recordReplay(playerId: string, board: string, onError: (message: string) => void,
  onChange: (sources: ReplaySources, warning?: string) => void = () => {}) {
  if (!window.VideoEncoder) throw Error('Use Chrome or Edge on localhost or HTTPS.');
  const canvas = document.createElement('canvas');
  const width = canvas.width = WIDTH;
  const height = canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const chunks: EncodedVideoChunk[] = [];
  let interval: number | undefined;
  let closed = false;
  let switching = false;
  let lastKey = -Infinity;
  let player: Player | undefined;
  let angle: Angle | undefined;
  let layout: Layout = 'playerMain';
  let corner: Corner = 'BR';
  let rotatedAngles: readonly string[] = [];
  const encoder = new VideoEncoder({
    output(chunk) {
      chunks.push(chunk);
      while (chunks.length && chunk.timestamp - chunks[0]!.timestamp > 21_000_000) chunks.shift();
    },
    error: () => fail('Video encoding stopped. Scoring is unaffected.'),
  });
  function stop() {
    closed = true;
    clearInterval(interval);
    releaseAngle(angle);
    releasePlayer(player);
    if (encoder.state !== 'closed') encoder.close();
    chunks.length = 0;
  }
  function fail(message: string) {
    if (closed) return;
    stop();
    onError(message);
  }
  function changed(warning?: string) {
    lastKey = -Infinity;
    onChange({ player: player?.id ?? '', board: angle?.id ?? '', track: player?.track }, warning);
  }
  function lost(source: 'player' | 'board') {
    if (closed) return;
    if (source === 'player') { releasePlayer(player); player = undefined; }
    else { releaseAngle(angle); angle = undefined; }
    const message = source === 'player' ? 'Player camera disconnected.' : 'Board preview disconnected.';
    if (!player && !angle) fail(message);
    else changed(message + ' Recording continues on the remaining camera.');
  }
  async function switchSources(nextPlayer: string, nextBoard: string) {
    if (!nextPlayer && !nextBoard) throw Error('Keep one camera on or stop the buffer.');
    if (closed || switching) throw Error('Camera switch unavailable.');
    switching = true;
    let incomingPlayer: Player | undefined;
    let incomingAngle: Angle | undefined;
    try {
      // Open replacements first. A failed request must leave the live feeds alone.
      if (nextPlayer && nextPlayer !== player?.id) incomingPlayer = await openPlayer(nextPlayer);
      if (nextBoard && nextBoard !== angle?.id) incomingAngle = await openAngle(nextBoard);
      if (closed) throw Error('Recording stopped.');
      if ((nextPlayer && !(incomingPlayer ?? player)) || (nextBoard && !(incomingAngle ?? angle))) {
        throw Error('Camera disconnected during switch.');
      }
      if (nextPlayer !== player?.id) {
        releasePlayer(player);
        player = incomingPlayer;
        if (player) player.track.onended = () => lost('player');
      }
      if (nextBoard !== angle?.id) {
        releaseAngle(angle);
        angle = incomingAngle;
        if (angle) angle.image.onerror = () => lost('board');
      }
      changed();
    } catch (error) {
      releasePlayer(incomingPlayer);
      releaseAngle(incomingAngle);
      throw error;
    } finally { switching = false; }
  }
  try {
    await switchSources(playerId, board);
    encoder.configure({ codec: 'vp8', width, height, bitrate: 3_000_000, framerate: 25, latencyMode: 'realtime' });
    interval = window.setInterval(() => {
      if (encoder.encodeQueueSize > 2) return;
      const now = performance.now();
      try {
        paintReplay(ctx, layout, corner, player?.video, angle?.image, !!angle && rotatedAngles.includes(angle.id));
        const frame = new VideoFrame(canvas, { timestamp: Math.round(now * 1000) });
        const keyFrame = now - lastKey >= 1000;
        try { encoder.encode(frame, { keyFrame }); } finally { frame.close(); }
        if (keyFrame) lastKey = now;
      } catch { fail('Cannot record these cameras. Try one source.'); }
    }, 40);
  } catch (error) {
    stop();
    throw error;
  }
  return {
    stop, canvas, switchSources,
    setRotatedAngles(ids: readonly string[]) {
      rotatedAngles = ids;
      lastKey = -Infinity;
    },
    compose(next: Layout, position: Corner) {
      layout = next;
      corner = position;
      lastKey = -Infinity;
    },
    /** Everything in the buffer, or roughly the last few seconds (cut at a keyframe, up to a second early). */
    save(seconds = Infinity) {
      const from = (chunks.at(-1)?.timestamp ?? 0) - seconds * 1_000_000;
      const first = Math.max(chunks.findIndex(c => c.type === 'key'), chunks.findLastIndex(c => c.type === 'key' && c.timestamp <= from));
      if (first < 0 || chunks.length - first < 2) throw Error('Buffer warming up. Try again in a moment.');
      const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'V_VP8', width, height }, firstTimestampBehavior: 'offset' });
      for (const chunk of chunks.slice(first)) mux.addVideoChunk(chunk);
      mux.finalize();
      return new Blob([mux.target.buffer], { type: 'video/webm' });
    },
  };
}

export const replayChannel = (tournament: string) => new BroadcastChannel('darts-go:replay:' + tournament);
