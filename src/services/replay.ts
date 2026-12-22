import { ArrayBufferTarget, Muxer } from 'webm-muxer';
import { BOARD } from './autodarts.ts';

export interface Clip {
  id: string;
  tournament: string;
  match: string;
  title: string;
  at: number;
  video: Blob;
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

// Encode once. Keep only the last 20s plus the preceding keyframe, so every
// export is independently playable without restarting capture or transcoding.
export async function recordReplay(playerId: string, board: string, onError: (message: string) => void) {
  if (!window.VideoEncoder) throw Error('Use Chrome or Edge on localhost or HTTPS.');
  if (!playerId && !board) throw Error('Choose a camera first.');
  const player = document.createElement('video');
  player.muted = true;
  player.playsInline = true;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  const canvas = document.createElement('canvas');
  const width = canvas.width = 1280;
  const height = canvas.height = 720;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const chunks: EncodedVideoChunk[] = [];
  let interval: number | undefined;
  let closed = false;
  let lastKey = -Infinity;
  let stream: MediaStream | undefined;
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
    image.removeAttribute('src');
    stream?.getTracks().forEach(t => t.stop());
    player.srcObject = null;
    if (encoder.state !== 'closed') encoder.close();
    chunks.length = 0;
  }
  function fail(message: string) {
    if (closed) return;
    stop();
    onError(message);
  }
  try {
    encoder.configure({ codec: 'vp8', width, height, bitrate: 3_000_000, framerate: 25, latencyMode: 'realtime' });
    if (playerId) {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
        deviceId: { exact: playerId }, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30, max: 30 },
      } });
      player.srcObject = stream;
      await player.play();
      stream.getVideoTracks()[0]!.onended = () => fail('Player camera disconnected.');
    }
    if (board) {
      image.onerror = () => fail('Board preview unavailable. Start detection or choose player only.');
      image.src = BOARD + '/api/streams/cams/' + board;
    }
    const start = performance.now();
    interval = window.setInterval(() => {
      if (encoder.encodeQueueSize > 2) return;
      const now = performance.now();
      if (board && !image.naturalWidth) {
        if (now - start > 6000) fail('No board picture. Check detection and local network access.');
        return;
      }
      try {
        ctx.drawImage(playerId ? player : image, 0, 0, width, height);
        if (board && playerId) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(828, 460, 436, 246);
          ctx.drawImage(image, 830, 462, 432, 242);
        }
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
    stop, canvas,
    save() {
      const first = chunks.findIndex(c => c.type === 'key');
      if (first < 0 || chunks.length - first < 2) throw Error('Buffer warming up. Try again in a moment.');
      const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'V_VP8', width, height }, firstTimestampBehavior: 'offset' });
      for (const chunk of chunks.slice(first)) mux.addVideoChunk(chunk);
      mux.finalize();
      return new Blob([mux.target.buffer], { type: 'video/webm' });
    },
  };
}

export const replayChannel = (tournament: string) => new BroadcastChannel('darts-go:replay:' + tournament);
