import { ArrayBufferTarget as Mp4Target, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget, FileSystemWritableFileStreamTarget, Muxer } from 'webm-muxer';
import { paintReplay, type Corner, type Layout } from './replayLayout.ts';
import { BOARD } from './autodarts.ts';
import type { ClipInfo } from './replayMoment.ts';
import { hasSound, joinClips, PACKET_MS, readFrames, SOUND, SOUND_FORMAT, soundTrack } from './replayReel.ts';
import { CHEER_SECONDS, CLIP_SECONDS, DART_RATE, REACTION_SECONDS } from './replayPlayback.ts';
import { boardBox, boardToPicture, zoomRect, type Point } from './replayZoom.ts';
import type { BullDart } from '../engine/bullOff.ts';

const WIDTH = 1280, HEIGHT = 720;
/** How much the recorder holds: the longest clip, plus the second it can start early. */
const BUFFER_SECONDS = CLIP_SECONDS + CHEER_SECONDS - REACTION_SECONDS + 1.5;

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
  /** A separate recording of just the board while the last dart lands, and where in it the dart is. */
  closeUp?: Point & { video: Blob };
  /** Playback only: this is a close-up, so zoom in on this point. */
  zoom?: Point;
  /** The host's choice for the reel. Unset follows the default. */
  reel?: boolean;
  /** Already copied to the folder on this laptop. */
  filed?: boolean;
  /** Recorded with a microphone on. */
  sound?: boolean;
}

const format = (clips: Clip[]) => ({ video: { codec: 'V_VP8' as const, width: WIDTH, height: HEIGHT }, ...(hasSound(clips) && { audio: SOUND_FORMAT }) });

/** Draw a close-up as Stage shows it, slow and zooming in, into a video the size of the main recording. */
async function closeUpVideo({ video, ...point }: NonNullable<Clip['closeUp']>): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  let failed = false;
  const onError = () => { failed = true; };
  const out = videoBuffer(canvas, { bitrate: 3_000_000, seconds: 60, keyMs: 1000, onError });
  let shown: VideoFrame | undefined;
  let time = 0;
  /** Repeat the current frame up to a moment of the slowed video, so that the zoom itself stays smooth. */
  const drawUntil = (end: number) => {
    for (; shown && time < end; time += 40) {
      const { x, y, w, h } = zoomRect(point, time, WIDTH, HEIGHT);
      ctx.drawImage(shown, x, y, w, h);
      out.add(time);
    }
  };
  const decoder = new VideoDecoder({
    output(frame) {
      drawUntil(frame.timestamp / 1000 / DART_RATE);
      shown?.close();
      shown = frame;
    },
    error: onError,
  });
  try {
    out.start();
    decoder.configure({ codec: 'vp8' });
    for (const { ms, key, data } of readFrames(new Uint8Array(await video.arrayBuffer()))) {
      decoder.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: ms * 1000, data }));
    }
    await decoder.flush();
    drawUntil(time + 40 / DART_RATE);
    await out.flush();
    if (failed) throw Error('Close-up failed.');
    return out.save(Infinity);
  } finally {
    shown?.close();
    if (decoder.state !== 'closed') decoder.close();
    out.close();
  }
}

/** One clip as a file to keep, with its close-up at the end. */
export async function clipFile(clip: Clip, zoom: boolean): Promise<Blob> {
  return zoom && clip.closeUp ? reelFile([clip], zoom) : clip.video;
}

/** Clips joined into one WebM in memory. */
export async function reelFile(clips: Clip[], zoom: boolean): Promise<Blob> {
  const mux = new Muxer({ target: new ArrayBufferTarget(), ...format(clips) });
  await joinClips(clips, mux, zoom ? closeUpVideo : undefined);
  return new Blob([mux.target.buffer], { type: 'video/webm' });
}

/** One clip as a small MP4 for phones: older iPhones cannot play WebM. Without its sound, because anyone with the guest page can watch. */
export async function phoneVideo(clip: Clip, zoom: boolean): Promise<Blob> {
  return toMp4(await clipFile(clip, zoom).catch(() => clip.video), 1_500_000, false);
}

/** Clips joined into one MP4, with their sound. */
export const reelMp4 = async (clips: Clip[], zoom: boolean) => toMp4(await reelFile(clips, zoom), 4_000_000, hasSound(clips));

/** One clip as the host wants to keep it. Whatever goes wrong with the close-up or the MP4, the clip itself can always be kept. */
export async function keptFile(clip: Clip, { zoom, mp4 }: { zoom: boolean; mp4: boolean }): Promise<{ video: Blob; ending: '.mp4' | '.webm' }> {
  const video = await clipFile(clip, zoom).catch(() => clip.video);
  const better = mp4 ? await toMp4(video, 4_000_000, !!clip.sound).catch(() => null) : null;
  return better ? { video: better, ending: '.mp4' } : { video, ending: '.webm' };
}

/** Turn a WebM of our own recorder into an MP4, which phones, editors and chat apps can open. */
async function toMp4(webm: Blob, bitrate: number, withSound: boolean): Promise<Blob> {
  const config = { codec: 'avc1.4d0028', width: WIDTH, height: HEIGHT, bitrate, framerate: 25 };
  const audio = { codec: 'mp4a.40.2', sampleRate: SOUND_FORMAT.sampleRate, numberOfChannels: SOUND_FORMAT.numberOfChannels, bitrate: 96_000 };
  const file = new Uint8Array(await webm.arrayBuffer());
  const sound = withSound ? [...readFrames(file, SOUND)] : [];
  if (!(await VideoEncoder.isConfigSupported(config)).supported || (sound.length && !(await AudioEncoder.isConfigSupported(audio)).supported)) throw Error('MP4 needs Chrome, Edge or Brave on this laptop.');
  const mux = new Mp4Muxer({
    target: new Mp4Target(), video: { codec: 'avc', width: WIDTH, height: HEIGHT }, fastStart: 'in-memory', firstTimestampBehavior: 'cross-track-offset',
    ...(sound.length && { audio: { codec: 'aac' as const, sampleRate: audio.sampleRate, numberOfChannels: audio.numberOfChannels } }),
  });
  let failed: unknown;
  let count = 0;
  const error = (e: unknown) => { failed ??= e; };
  const write = (add: () => void) => { try { add(); } catch (e) { error(e); } };
  const encoder = new VideoEncoder({ output: (chunk, meta) => write(() => mux.addVideoChunk(chunk, meta)), error });
  const decoder = new VideoDecoder({
    output(frame) {
      try { if (!failed) encoder.encode(frame, { keyFrame: count++ % 50 === 0 }); } finally { frame.close(); }
    },
    error,
  });
  const soundEncoder = new AudioEncoder({ output: (chunk, meta) => write(() => mux.addAudioChunk(chunk, meta)), error });
  const soundDecoder = new AudioDecoder({
    output(data) {
      try { if (!failed) soundEncoder.encode(data); } finally { data.close(); }
    },
    error,
  });
  const all = [decoder, encoder, soundDecoder, soundEncoder];
  // Scoring and recording go on meanwhile, so keep the queues short.
  const room = async (queued: () => number, most: number) => { while (!failed && queued() > most) await new Promise(r => setTimeout(r, 5)); };
  try {
    if (sound.length) {
      soundEncoder.configure(audio);
      soundDecoder.configure({ codec: 'opus', sampleRate: audio.sampleRate, numberOfChannels: audio.numberOfChannels });
      for (const { ms, data } of sound) {
        await room(() => soundEncoder.encodeQueueSize + soundDecoder.decodeQueueSize, 50);
        if (failed) break;
        soundDecoder.decode(new EncodedAudioChunk({ type: 'key', timestamp: ms * 1000, duration: PACKET_MS * 1000, data }));
      }
      if (!failed) await soundDecoder.flush();
      if (!failed) await soundEncoder.flush();
    }
    encoder.configure(config);
    decoder.configure({ codec: 'vp8' });
    for (const { ms, key, data } of readFrames(file)) {
      await room(() => encoder.encodeQueueSize + decoder.decodeQueueSize, 8);
      if (failed) break;
      // The MP4 writer insists on a duration; it goes by the timestamps.
      decoder.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: ms * 1000, duration: 40_000, data }));
    }
    if (!failed) await decoder.flush();
    if (!failed) await encoder.flush();
    if (failed) throw failed;
    mux.finalize();
    return new Blob([mux.target.buffer], { type: 'video/mp4' });
  } finally {
    for (const coder of all) if (coder.state !== 'closed') coder.close();
  }
}

/** Write clips into one WebM on disk. */
export async function exportReel(clips: Clip[], stream: FileSystemWritableFileStream, zoom: boolean) {
  try {
    await joinClips(clips, new Muxer({ target: new FileSystemWritableFileStreamTarget(stream), ...format(clips) }), zoom ? closeUpVideo : undefined);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => undefined);
    throw error;
  }
}

/** Every action returns the clips of that tournament, newest first; `list` without one returns all of them. */
export async function clipStore(action: 'list' | 'save' | 'remove' | 'filed', tournament?: string, clip?: Clip): Promise<Clip[]> {
  const request = indexedDB.open('darts-go-replays', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('clips', { keyPath: 'id' }).createIndex('tournament', 'tournament');
  return new Promise((resolve, reject) => {
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('clips', action === 'list' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('clips');
      // The caller's copy can be older than the note that the clip is in the folder.
      if (action === 'save' && clip) store.get(clip.id).onsuccess = e =>
        store.put({ ...clip, filed: clip.filed || (e.target as IDBRequest<Clip | undefined>).result?.filed });
      if (action === 'remove' && clip) store.delete(clip.id);
      // Only if it is still there: copying takes a while and the clip may be deleted meanwhile.
      if (action === 'filed' && clip) store.get(clip.id).onsuccess = e => {
        const now = (e.target as IDBRequest<Clip | undefined>).result;
        if (now) store.put({ ...now, filed: true });
      };
      // Asked for only after the change above has gone in.
      let all: IDBRequest<Clip[]>;
      const list = () => { all = store.index('tournament').getAll(tournament); };
      if (clip) store.get(clip.id).onsuccess = list; else list();
      tx.oncomplete = () => resolve(all.result.sort((a, b) => b.at - a.at));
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

type Sound = Awaited<ReturnType<typeof soundBuffer>>;
// Chrome and Edge have this on pages, but the type library only lists it for workers.
declare const MediaStreamTrackProcessor: new (init: { track: MediaStreamTrack; maxBufferSize: number }) => { readable: ReadableStream<AudioData> };

/** The picture reaches the recorder this much later than the sound (ms). Measured with a simulated camera, a real one may add a little. */
const PICTURE_LAG = 60;

/** Listens to a microphone and keeps the last `seconds` of it. */
async function soundBuffer(id: string, seconds: number, onLost: (error: Error) => void) {
  // The filters meant for calls are off: they treat cheering as noise.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id }, channelCount: 1, echoCancellation: false, noiseSuppression: false } });
  const track = stream.getAudioTracks()[0]!;
  const packets: { data: Uint8Array; ms: number; late: number }[] = [];
  let level = 0;
  let closed = false;
  const encoder = new AudioEncoder({
    output(chunk) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const ms = chunk.timestamp / 1000;
      packets.push({ data, ms, late: performance.now() - PACKET_MS - ms });
      while (ms - packets[0]!.ms > seconds * 1000) packets.shift();
    },
    error: lost,
  });
  // Room for two seconds, so a busy moment in the scorer costs no sound.
  const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 200 }).readable.getReader();
  function close() {
    closed = true;
    track.stop();
    void reader.cancel().catch(() => undefined);
    if (encoder.state !== 'closed') encoder.close();
    packets.length = 0;
  }
  function lost(error: Error) {
    if (closed) return;
    close();
    onLost(error);
  }
  void (async () => {
    for (;;) {
      const { value: heard } = await reader.read();
      if (!heard) throw Error('Microphone disconnected.');
      try {
        if (closed) return;
        const { sampleRate, numberOfChannels, numberOfFrames } = heard;
        if (encoder.state === 'unconfigured') encoder.configure({ codec: 'opus', sampleRate, numberOfChannels, bitrate: 96_000 });
        encoder.encode(heard);
        const wave = new Float32Array(numberOfFrames);
        heard.copyTo(wave, { planeIndex: 0, format: 'f32-planar' });
        level = wave.reduce((peak, v) => Math.max(peak, Math.abs(v)), level * 0.95);
      } finally { heard.close(); }
    }
  })().catch(lost);
  return {
    close,
    /** How loud it is right now, 0 to 1. */
    level: () => level,
    /** Add the sound between two times (performance.now) to a video that starts at the first. */
    write(mux: Muxer<ArrayBufferTarget>, from: number, to: number) {
      // The microphone has its own clock. The packet that arrived fastest shows how far apart the two are.
      const shift = packets.reduce((least, p) => Math.min(least, p.late), Infinity);
      const out = soundTrack(mux);
      for (const { data, ms } of packets) {
        const at = ms + shift + PICTURE_LAG - from;
        if (at >= 0 && at < to - from) out.add(at, data);
      }
      out.fill(to - from);
    },
  };
}

/** Encodes a canvas and keeps the last `seconds` of it. */
function videoBuffer(canvas: HTMLCanvasElement, { bitrate, seconds, keyMs, onError }: { bitrate: number; seconds: number; keyMs: number; onError: () => void }) {
  const { width, height } = canvas;
  const chunks: EncodedVideoChunk[] = [];
  let lastKey = -Infinity;
  const encoder = new VideoEncoder({
    output(chunk) {
      chunks.push(chunk);
      while (chunks.length && chunk.timestamp - chunks[0]!.timestamp > seconds * 1_000_000) chunks.shift();
    },
    error: onError,
  });
  return {
    start: () => encoder.configure({ codec: 'vp8', width, height, bitrate, framerate: 25, latencyMode: 'realtime' }),
    busy: () => encoder.encodeQueueSize > 2,
    flush: () => encoder.flush(),
    /** Start the next frame afresh, after the picture changed. */
    cut() { lastKey = -Infinity; },
    add(now: number) {
      const frame = new VideoFrame(canvas, { timestamp: Math.round(now * 1000) });
      const keyFrame = now - lastKey >= keyMs;
      try { encoder.encode(frame, { keyFrame }); } finally { frame.close(); }
      if (keyFrame) lastKey = now;
    },
    /** The part between two times (ms), or roughly the last few seconds. Starts at a keyframe, so up to `keyMs` early. */
    save(last: number, from = (chunks.at(-1)?.timestamp ?? 0) / 1000 - last * 1000, to = Infinity, sound?: Sound) {
      const first = Math.max(chunks.findIndex(c => c.type === 'key'), chunks.findLastIndex(c => c.type === 'key' && c.timestamp <= from * 1000));
      const part = first < 0 ? [] : chunks.slice(first).filter(c => c.timestamp <= to * 1000);
      if (part.length < 2) throw Error('Buffer warming up. Try again in a moment.');
      const mux = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'V_VP8', width, height }, ...(sound && { audio: SOUND_FORMAT }), firstTimestampBehavior: 'offset' });
      for (const chunk of part) mux.addVideoChunk(chunk);
      sound?.write(mux, part[0]!.timestamp / 1000, part.at(-1)!.timestamp / 1000 + 40);
      mux.finalize();
      return new Blob([mux.target.buffer], { type: 'video/webm' });
    },
    close() {
      if (encoder.state !== 'closed') encoder.close();
      chunks.length = 0;
    },
  };
}

/** Close-up of a dart: this long before and after AutoDarts reported it (ms). */
const CLOSE_BEFORE = 1500, CLOSE_AFTER = 700;

/** Records only the board at the camera's own resolution, for close-ups. Much smaller than the main picture. */
function closeUpBuffer(marks: Point[], rotated: boolean) {
  const box = boardBox(marks);
  const at = boardToPicture(marks);
  const canvas = document.createElement('canvas');
  // Even numbers, as the codec wants.
  canvas.width = Math.round(WIDTH * box.size / 2) * 2;
  canvas.height = Math.round(HEIGHT * box.size / 2) * 2;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  if (rotated) ctx.setTransform(-1, 0, 0, -1, canvas.width, canvas.height);
  let broken = false;
  // Replay now can reach back 20 seconds, plus the time before the dart.
  const video = videoBuffer(canvas, { bitrate: 2_500_000, seconds: 23, keyMs: 500, onError: () => { broken = true; } });
  video.start();
  return {
    marks, rotated, close: video.close,
    // Never lets a problem here reach the main recording.
    add(image: HTMLImageElement, now: number) {
      if (broken || video.busy()) return;
      try {
        const { naturalWidth: w, naturalHeight: h } = image;
        ctx.drawImage(image, box.x * w, box.y * h, box.size * w, box.size * h, 0, 0, canvas.width, canvas.height);
        video.add(now);
      } catch { broken = true; }
    },
    save(dart: BullDart, time: number) {
      if (broken) return undefined;
      const p = at(dart);
      const x = (p.x - box.x) / box.size, y = (p.y - box.y) / box.size;
      try { return { video: video.save(0, time - CLOSE_BEFORE, time + CLOSE_AFTER), ...(rotated ? { x: 1 - x, y: 1 - y } : { x, y }) }; }
      catch { return undefined; }
    },
  };
}

// The encoder and keyframe history survive camera and composition changes.
export async function recordReplay(playerId: string, board: string, onError: (message: string) => void,
  onChange: (sources: ReplaySources, warning?: string) => void = () => {}) {
  if (!window.VideoEncoder) throw Error('Use Chrome or Edge on localhost or HTTPS.');
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  let interval: number | undefined;
  let closed = false;
  let switching = false;
  let player: Player | undefined;
  let angle: Angle | undefined;
  let layout: Layout = 'playerMain';
  let corner: Corner = 'BR';
  let rotatedAngles: readonly string[] = [];
  let marked: Record<string, Point[]> = {};
  let closeUps: ReturnType<typeof closeUpBuffer> | undefined;
  let sound: Sound | undefined;
  let listening = 0;
  const main = videoBuffer(canvas, { bitrate: 3_000_000, seconds: BUFFER_SECONDS, keyMs: 1000, onError: () => fail('Video encoding stopped. Scoring is unaffected.') });
  /** Match the close-up recording to the current angle. Angles without marks have none. */
  function aim() {
    const marks = angle && marked[angle.id];
    const rotated = !!angle && rotatedAngles.includes(angle.id);
    if (closeUps && closeUps.marks === marks && closeUps.rotated === rotated) return;
    closeUps?.close();
    closeUps = marks && closeUpBuffer(marks, rotated);
  }
  function stop() {
    closed = true;
    clearInterval(interval);
    releaseAngle(angle);
    releasePlayer(player);
    main.close();
    closeUps?.close();
    sound?.close();
  }
  function fail(message: string) {
    if (closed) return;
    stop();
    onError(message);
  }
  function changed(warning?: string) {
    main.cut();
    aim();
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
    main.start();
    interval = window.setInterval(() => {
      if (main.busy()) return;
      const now = performance.now();
      try {
        paintReplay(ctx, layout, corner, player?.video, angle?.image, !!angle && rotatedAngles.includes(angle.id));
        main.add(now);
      } catch { fail('Cannot record these cameras. Try one source.'); }
      if (!closed && angle) closeUps?.add(angle.image, now);
    }, 40);
  } catch (error) {
    stop();
    throw error;
  }
  return {
    stop, canvas, switchSources,
    /** Which angles are upside down, and the board marks of those to record close-ups from. */
    setAngles(rotated: readonly string[], marks: Record<string, Point[]>) {
      if (rotated !== rotatedAngles) main.cut();
      rotatedAngles = rotated;
      marked = marks;
      aim();
    },
    /** The board camera's picture right now. */
    still() {
      if (!angle) return null;
      const picture = document.createElement('canvas');
      picture.width = angle.image.naturalWidth;
      picture.height = angle.image.naturalHeight;
      picture.getContext('2d')!.drawImage(angle.image, 0, 0);
      return picture;
    },
    /** The board while a dart landed. `time` is when AutoDarts reported it (performance.now). */
    closeUp: (dart: BullDart, time: number) => closeUps?.save(dart, time),
    compose(next: Layout, position: Corner) {
      layout = next;
      corner = position;
      main.cut();
    },
    /** Record this microphone with the clips, or none. `onLost` is called when it stops working later. */
    async listen(id: string, onLost: (error: Error) => void) {
      const turn = ++listening;
      sound?.close();
      sound = undefined;
      if (!id) return;
      const opened = await soundBuffer(id, BUFFER_SECONDS, error => {
        if (turn === listening) sound = undefined;
        onLost(error);
      });
      if (closed || turn !== listening) opened.close();
      else sound = opened;
    },
    level: () => sound?.level() ?? 0,
    /** Roughly the last few seconds for Stage, always silent (cut at a keyframe, up to a second early). */
    show: (seconds: number) => main.save(seconds),
    /** The same to keep, with sound if a microphone is on. */
    keep: (seconds: number): Pick<Clip, 'video' | 'sound'> => ({ video: main.save(seconds, undefined, undefined, sound), sound: !!sound }),
  };
}

export const replayChannel = (tournament: string) => new BroadcastChannel('darts-go:replay:' + tournament);
