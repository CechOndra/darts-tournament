import type { Clip } from './replay.ts';
import { MOMENTS, type MomentKind } from './replayMoment.ts';

export const RATES = [1, 0.75, 0.5];
export const LENGTHS = [5, 10, 15, 20];
/** Time kept after the scoring dart, for the reaction. */
export const REACTION_SECONDS = 3.5;

/** What the scorer asks a screen to play, in order. No clips means stop. */
export interface Playback {
  clips: Clip[];
  rate: number;
  overlay: boolean;
}

export interface ReplayPrefs {
  rate: number;
  overlay: boolean;
  /** Play highlights on Stage without being asked. Off until the host opts in. */
  instant: boolean;
  moments: MomentKind[];
  seconds: number;
}

export const replayRate = (value: unknown) => RATES.find(rate => rate === value) ?? 1;

/** Give up on a stalled clip. The buffer never holds more than about 21 seconds of video. */
export const replayTimeout = (rate: number) => 30_000 / rate;

/** Read a channel message, ignoring anything meant for another tournament or board. Older ones are a bare clip. */
export function readPlayback(data: any, tournament: string): Playback | null {
  if (data?.tournament !== tournament) return null;
  const clips = Array.isArray(data.clips) ? data.clips : [data];
  if (!clips.every((clip: any) => clip?.video instanceof Blob)) return null;
  return { clips, rate: replayRate(data.rate), overlay: data.overlay !== false };
}

/** Saved preferences, with defaults for anything missing or invalid. */
export function readPrefs(saved: any): ReplayPrefs {
  const all = Object.keys(MOMENTS) as MomentKind[];
  return {
    rate: replayRate(saved?.rate),
    overlay: saved?.overlay !== false,
    instant: saved?.instant === true,
    moments: Array.isArray(saved?.moments) ? all.filter(kind => saved.moments.includes(kind)) : all,
    seconds: LENGTHS.find(seconds => seconds === saved?.seconds) ?? 10,
  };
}
