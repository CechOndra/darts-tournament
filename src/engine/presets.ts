import type { DartSoundKind, FinishType, GameRules, HandSetup, MatchFormat } from './types.ts';
import type { LibraryItem } from './library.ts';
import type { TournamentState } from './state.ts';

export const MAX_PRESETS = 5;

/** Stage extras that are normally switched live; a preset sets them before the match starts. */
export interface StageExtras {
  scoreCaller?: boolean;
  winSong?: boolean;
  legSong?: boolean;
  gameOn?: boolean;
  callNext?: boolean;
  callRequire?: boolean;
  dartSounds?: DartSoundKind[];
  memes?: boolean;
  board?: boolean;
}

/** Everything on the one-off match form except the players and team names. */
export interface MatchPreset {
  perSide: number;
  /** Players on side 2 when the sides are uneven. */
  perSide2?: number;
  format: MatchFormat;
  rules: GameRules;
  ranked: boolean;
  hand?: HandSetup;
  checkoutRoutes?: FinishType[];
  stage: StageExtras;
}

export type PresetItem = LibraryItem & { kind: 'PRESET'; preset: MatchPreset };

export const presetsOf = (library: LibraryItem[]): PresetItem[] =>
  library.filter((i): i is PresetItem => i.kind === 'PRESET' && !!i.preset).sort((a, b) => a.name.localeCompare(b.name));

/** Same name = overwrite; otherwise only while there is room. Returns the id to reuse, or null when full. */
export function presetSlot(existing: PresetItem[], name: string): { id: string | null; full: boolean } {
  const same = existing.find((p) => p.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());
  return same ? { id: same.id, full: false } : { id: null, full: existing.length >= MAX_PRESETS };
}

/** Copies the stage extras into a freshly built match. */
export function applyStageExtras(state: TournamentState, stage: StageExtras): void {
  const v = state.settings.visibility;
  if (stage.scoreCaller !== undefined) v.scoreCaller = stage.scoreCaller;
  if (stage.winSong !== undefined) v.winSong = stage.winSong;
  if (stage.legSong !== undefined) v.legSong = stage.legSong;
  if (stage.gameOn !== undefined) v.gameOn = stage.gameOn;
  if (stage.callNext !== undefined) v.callNext = stage.callNext;
  if (stage.callRequire !== undefined) v.callRequire = stage.callRequire;
  if (stage.board !== undefined) v.stageBoard = stage.board;
  if (stage.dartSounds) v.dartSounds = stage.dartSounds;
  if (stage.memes !== undefined) state.settings.memes = { ...state.settings.memes, enabled: stage.memes };
}
