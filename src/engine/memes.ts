import type { TournamentState } from './state.ts';

/**
 * Stage meme overlays: pure detection of "meme moments" from a finished visit.
 * Images live in public/memes/<id>.(png|jpg|gif|webp); placeholders ship as .svg.
 */

export type MemeId =
  | 'SAME_SCORE'
  | 'CONSISTENCY'
  | 'SIXTY_SEVEN'
  | 'THREE_ONES'
  | 'MAXIMUM'
  | 'TON_PLUS'
  | 'BED_AND_BREAKFAST'
  | 'BUST'
  | 'ALL_MISS'
  | 'BIG_FISH'
  | 'BIG_CHECKOUT'
  | 'BULL_FINISH'
  | 'MADHOUSE';

export interface MemeDef {
  id: MemeId;
  name: string;
  /** Suggested meme template for the image you drop in. */
  template: string;
  trigger: string;
  /** Spoken line (optional Web Speech) / caption. */
  caption: string;
  file: string;
}

export const MEMES: MemeDef[] = [
  { id: 'BIG_FISH', name: 'Big fish', template: 'Fisherman with a huge catch', trigger: 'Checkout of 170', caption: 'The big fish!', file: 'big-fish' },
  { id: 'BIG_CHECKOUT', name: 'Big checkout', template: 'Galaxy brain', trigger: 'Checkout of 100 or more (not 170)', caption: 'What a finish!', file: 'big-checkout' },
  { id: 'BULL_FINISH', name: 'Bull finish', template: 'Mic drop', trigger: 'Finishing on the bull (50)', caption: 'Bullseye finish. Mic drop.', file: 'bull-finish' },
  { id: 'MADHOUSE', name: 'Madhouse', template: 'Madhouse / exhausted', trigger: 'Finishing on double 1', caption: 'Welcome to the madhouse.', file: 'madhouse' },
  { id: 'MAXIMUM', name: 'One hundred and eighty', template: 'Leo cheers', trigger: 'A 180', caption: 'One hundred and eighty!', file: 'maximum' },
  { id: 'SAME_SCORE', name: 'Same score', template: 'Two Spider-Men pointing at each other (or DiCaprio pointing on the couch)', trigger: 'Same score as the opponent who just threw, the last visit of your teammate or your own last visit (choose which below)', caption: 'Wait, that is the same score!', file: 'same-score' },
  { id: 'CONSISTENCY', name: 'Three of a kind', template: 'Three Spider-Men pointing', trigger: 'All 3 darts hit the same number (any ring)', caption: 'Consistency!', file: 'consistency' },
  { id: 'SIXTY_SEVEN', name: 'Sixty-seven', template: 'Your pick', trigger: 'Exactly 67', caption: 'Sixty-seven!', file: 'sixty-seven' },
  { id: 'THREE_ONES', name: 'Three ones', template: 'Biting lip, hope nobody saw that', trigger: 'Three single 1s in one visit', caption: 'Hope nobody saw that...', file: 'three-ones' },
  { id: 'BED_AND_BREAKFAST', name: 'Bed and breakfast', template: 'Bed and breakfast (26)', trigger: 'Single 1, 5 and 20 in any order', caption: 'Bed and breakfast.', file: 'bed-and-breakfast' },
  { id: 'TON_PLUS', name: 'Ton plus', template: 'Stonks', trigger: 'A visit of 100 to 179', caption: 'Stonks.', file: 'ton-plus' },
  { id: 'ALL_MISS', name: 'Three misses', template: 'Visible confusion', trigger: '3 darts and 0 points (no bust)', caption: 'Where did they go?', file: 'all-miss' },
  { id: 'BUST', name: 'Bust', template: 'This is fine (dog in fire)', trigger: 'A bust', caption: 'This is fine.', file: 'bust' },
];

export const MEME_BY_ID = Object.fromEntries(MEMES.map((m) => [m.id, m])) as Record<MemeId, MemeDef>;

export interface MemeSettings {
  enabled: boolean;
  /** Memes the admin switched off. */
  off: MemeId[];
  seconds: number;
  /** Read the caption aloud with the browser's speech voice (when no meme mp3 exists). */
  speech: boolean;
  /** Show the caption text under the image. */
  caption: boolean;
  /** Which repeats count as "same score". Missing = all three. */
  sameScore?: SameScoreKind[];
}

export type SameScoreKind = 'OPPONENT' | 'TEAMMATE' | 'SELF';
export const SAME_SCORE_KINDS: { id: SameScoreKind; label: string }[] = [
  { id: 'OPPONENT', label: 'The opponent who just threw' },
  { id: 'TEAMMATE', label: 'Your teammate last visit' },
  { id: 'SELF', label: 'Your own last visit' },
];

export const DEFAULT_MEMES: MemeSettings = { enabled: true, off: [], seconds: 7, speech: false, caption: true };
export const memeSettings = (state: TournamentState): MemeSettings => ({ ...DEFAULT_MEMES, ...state.settings.memes });

/** Scores people hit all the time: repeating them is not consistency. */
const COMMON_SCORES = [26, 30, 40, 41, 45, 60, 81, 85, 100];

/** What the meme rules read from a visit: match visits and free-for-all visits both fit. */
export interface MemeVisit {
  visitIndex: number;
  playerId: string;
  /** Missing (free-for-all) = every player is their own team. */
  teamId?: string;
  darts: { segment: number; multiplier: number }[];
  scoreBefore: number;
  scored: number;
  bust: boolean;
  checkout: boolean;
  complete: boolean;
}

/** The meme moment of a just-finished visit (highest priority first), or null. */
export function detectMeme(leg: { visits: MemeVisit[] }, visit: MemeVisit, settings?: Pick<MemeSettings, 'sameScore'>): MemeId | null {
  if (!visit.complete) return null;
  const last = visit.darts[visit.darts.length - 1];
  if (visit.checkout && last) {
    if (visit.scoreBefore === 170) return 'BIG_FISH';
    if (visit.scoreBefore >= 100) return 'BIG_CHECKOUT';
    if (last.segment === 50) return 'BULL_FINISH';
    if (last.segment === 1 && last.multiplier === 2) return 'MADHOUSE';
    return null; // the win has the stage to itself
  }
  if (visit.bust) return 'BUST';
  if (visit.scored === 180) return 'MAXIMUM';
  const idx = leg.visits.findIndex((v) => v.visitIndex === visit.visitIndex);
  const before = leg.visits.slice(0, idx).filter((v) => v.complete && !v.bust);
  const prev = leg.visits[idx - 1];
  const team = (v: MemeVisit) => v.teamId ?? v.playerId;
  const kinds = settings?.sameScore ?? SAME_SCORE_KINDS.map((k) => k.id);
  const lastOf = (pick: (v: MemeVisit) => boolean) => [...before].reverse().find(pick);
  const common = COMMON_SCORES.includes(visit.scored);
  if (visit.darts.length === 3 && visit.darts.every((d) => d.segment === 1 && d.multiplier === 1)) return 'THREE_ONES';
  if (visit.darts.length === 3 && visit.darts[0]!.segment > 0 && visit.darts.every((d) => d.segment === visit.darts[0]!.segment)) return 'CONSISTENCY';
  if (visit.scored > 0) {
    const same =
      (kinds.includes('OPPONENT') && prev?.complete && !prev.bust && team(prev) !== team(visit) && prev.scored === visit.scored) ||
      (!common && kinds.includes('TEAMMATE') && lastOf((v) => team(v) === team(visit) && v.playerId !== visit.playerId)?.scored === visit.scored) ||
      (!common && kinds.includes('SELF') && lastOf((v) => v.playerId === visit.playerId)?.scored === visit.scored);
    if (same) return 'SAME_SCORE';
  }
  if (visit.scored === 26 && visit.darts.length === 3 && visit.darts.every((d) => d.multiplier === 1) && visit.darts.map((d) => d.segment).sort((a, b) => a - b).join() === '1,5,20') return 'BED_AND_BREAKFAST';
  if (visit.scored === 67) return 'SIXTY_SEVEN';
  if (visit.scored >= 100) return 'TON_PLUS';
  if (visit.scored === 0 && visit.darts.length >= 3) return 'ALL_MISS';
  return null;
}
