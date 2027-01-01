import type { Clip } from './replay.ts';
import { MOMENTS, type MomentKind } from './replayMoment.ts';

export const RATES = [1, 0.75, 0.5];
export const LENGTHS = [5, 10, 15, 20];
/** Smallest visit that can be saved by itself, next to 180s and checkouts. */
export const VISITS = [140, 120, 100, 80];
/** Time kept after the scoring dart, for the reaction. */
export const REACTION_SECONDS = 3.5;
/** The same for a saved 180 or checkout. Stage does not wait for all of it. */
export const CHEER_SECONDS = 8;
/** Length of a saved clip. A 180 or checkout has the longer reaction on top. */
export const CLIP_SECONDS = 20;
/** A last-dart highlight starts this long before AutoDarts reported the dart, and slows down until then. */
export const DART_SECONDS = 2;
export const DART_RATE = 0.5;

/** What the scorer asks a screen to play, in order. No clips means stop. */
export interface Playback {
  clips: Clip[];
  rate: number;
  overlay: boolean;
  /** Play in slow motion until this many seconds are left, then at `rate`. */
  slowUntil?: number;
}

export interface ReplayPrefs {
  rate: number;
  overlay: boolean;
  /** Show the last dart landing close up, where there is a recording of it. */
  zoom: boolean;
  /** Play highlights on Stage without being asked. Off until the host opts in. */
  instant: boolean;
  /** Also in the monster game, where big damage would bring a replay up all the time. Off until the host opts in. */
  monster: boolean;
  /** Moments switched off, so ones added in later versions start on. */
  off: MomentKind[];
  /** Also play visits of at least this many points. 0 = only the moments above. */
  playVisits: number;
  seconds: number;
  /** Also save visits of at least this many points. 0 = only 180s and checkouts. */
  visits: number;
  /** Also save a visit whose last dart is a treble 17 to 20. */
  trebles: boolean;
  /** Save files as MP4. Off = WebM, as recorded, which is quicker. */
  mp4: boolean;
}

export const replayRate = (value: unknown) => RATES.find(rate => rate === value) ?? 1;

/** Give up on a stalled clip. The buffer never holds more than about 26 seconds of video. */
export const replayTimeout = (rate: number) => 30_000 / rate;

/** The close-up of a clip as a clip of its own. */
export const closeUpOf = (clip: Clip): Clip[] =>
  clip.closeUp ? [{ ...clip, video: clip.closeUp.video, zoom: { x: clip.closeUp.x, y: clip.closeUp.y }, closeUp: undefined }] : [];

/** Each clip, followed by its close-up. */
export const withCloseUps = (clips: Clip[], zoom: boolean): Clip[] => clips.flatMap(clip => zoom ? [clip, ...closeUpOf(clip)] : [clip]);

/** Read a channel message, ignoring anything meant for another tournament or board. Older ones are a bare clip. */
export function readPlayback(data: any, tournament: string): Playback | null {
  if (data?.tournament !== tournament) return null;
  const clips = Array.isArray(data.clips) ? data.clips : [data];
  if (!clips.every((clip: any) => clip?.video instanceof Blob)) return null;
  return { clips, rate: replayRate(data.rate), overlay: data.overlay !== false, ...(data.slowUntil > 0 ? { slowUntil: Number(data.slowUntil) } : {}) };
}

/** Saved preferences, with defaults for anything missing or invalid. */
export function readPrefs(saved: any): ReplayPrefs {
  const all = Object.keys(MOMENTS) as MomentKind[];
  return {
    rate: replayRate(saved?.rate),
    overlay: saved?.overlay !== false,
    zoom: saved?.zoom !== false,
    instant: saved?.instant === true,
    monster: saved?.monster === true,
    off: Array.isArray(saved?.off) ? all.filter(kind => saved.off.includes(kind)) : [],
    playVisits: VISITS.find(points => points === saved?.playVisits) ?? 0,
    seconds: LENGTHS.find(seconds => seconds === saved?.seconds) ?? 10,
    visits: VISITS.find(points => points === saved?.visits) ?? 0,
    trebles: saved?.trebles !== false,
    mp4: saved?.mp4 !== false,
  };
}

/** What Stage plays by itself: the whole visit, only its last dart, or nothing. */
export function instantReplay({ kind, scored, monster }: { kind: MomentKind | null; scored: number; monster?: boolean }, prefs: ReplayPrefs, automatic: boolean): 'visit' | 'dart' | null {
  if (!prefs.instant || (monster && !prefs.monster)) return null;
  if (kind === 'max' || kind === 'checkout') return prefs.off.includes(kind) ? null : 'visit';
  if (prefs.playVisits > 0 && scored >= prefs.playVisits) return 'visit';
  // Typed scores arrive whenever the scorer taps, so only AutoDarts can point at a single dart.
  return kind === 'treble' && automatic && !prefs.off.includes(kind) ? 'dart' : null;
}

export const PREFS_KEY = 'darts-go:replay-playback';
export function savedPrefs(): ReplayPrefs {
  try { return readPrefs(JSON.parse(localStorage.getItem(PREFS_KEY) ?? 'null')); }
  catch { return readPrefs(null); }
}
