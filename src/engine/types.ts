/**
 * Immutable tournament data model. Every entity is referenced by an immutable id
 * (team_01, player_01a, match_01, card_inst_001) - never by display name - so
 * renaming mid-tournament can never corrupt schedules, stats or standings.
 */

import type { CardPool, CardRarity, CardTypeId } from './cardCatalog.ts';

// ------------------------------------------------------------------ enums
/** BO9-BO13 only for practice matches against the bot (first to 5-7); the pickers offer up to BO7. */
export type MatchFormat = 'BO1' | 'BO3' | 'BO5' | 'BO7' | 'BO9' | 'BO11' | 'BO13';
export const MATCH_FORMATS: MatchFormat[] = ['BO1', 'BO3', 'BO5', 'BO7'];

export type TournamentMode = 'GROUPS_AND_PLAYOFFS' | 'GROUPS_ONLY' | 'PLAYOFFS_ONLY';
/** QUALIFIER = the first round when some teams skip it; NOT_LAST = the two lowest teams, outside the bracket. */
export type PlayoffRound = 'QUALIFIER' | 'QF' | 'SF' | 'NOT_LAST' | 'THIRD_PLACE' | 'FINAL';
export const PLAYOFF_ROUNDS: PlayoffRound[] = ['QUALIFIER', 'QF', 'SF', 'NOT_LAST', 'THIRD_PLACE', 'FINAL'];
/** When the "who is not last" match is played. Without a 3rd place match, BEFORE_THIRD is right before the final. */
export type NotLastTiming = 'START' | 'BEFORE_THIRD' | 'BEFORE_FINAL';

/** 701 only for practice matches against the bot. */
export type StartingScore = 301 | 501 | 701;
export type CheckoutMode = 'STRAIGHT_OUT' | 'SINGLE_DOUBLE_OUT' | 'DOUBLE_OUT' | 'MASTER_OUT' | 'HYBRID_SUB_50';
export type FirstThrowRule =
  | 'LOWER_SEED_FIRST'
  | 'CLOSEST_TO_BULL_1P'
  | 'CLOSEST_TO_BULL_2P'
  | 'HIGH_SCORE_2DART_SHOOTOUT'
  | 'VIRTUAL_COIN_TOSS'
  | 'MANUAL_CHOICE';
export type FirstThrowTiebreak =
  | 'VIRTUAL_COIN_TOSS'
  | 'CLOSEST_TO_BULL_1P'
  | 'CLOSEST_TO_BULL_2P'
  | 'HIGH_SCORE_2DART_SHOOTOUT'
  | 'SCHEDULE_HOME_TEAM';

export type StatsScope = 'ALL_MATCHES' | 'GROUP_STAGE_ONLY';
/** What the team checkout % in the standings is measured against. */
export type CheckoutPctBasis = 'DOUBLE_DARTS' | 'FINISH_VISITS' | 'LEGS';
export type StatCode = 'AVG' | 'PWR' | 'STR' | 'ACC' | 'CON' | 'FIN' | 'DBL' | 'OPN' | 'CLU';

export type CardsMode = 'OFF' | 'GROUP_STAGE_ONLY' | 'ALL_STAGES';
/** What a draw animation shows: the powers themselves, only the rarity (power revealed afterwards), or only the rarity then a pack to click open. */
export type CardDrawShows = 'POWERS' | 'RARITY' | 'RARITY_PACK';
export type CardDrawAnimationStyle = 'CARD_REVEAL' | 'CS2_CASE_OPENING' | 'SPIN_WHEEL';
export type PoolStructure = 'SHARED_POOL' | 'TIERED_POOLS';
export type SupplyMode = 'FINITE_PHYSICAL_POOL' | 'FIXED_PROBABILITIES';

// ------------------------------------------------------------------ entities
export interface CardInstance {
  instanceId: string;
  cardTypeId: CardTypeId;
  pool: CardPool;
  ownerTeamId: string | null;
  status: 'IN_POOL' | 'IN_HAND' | 'DISCARDED';
}

export type Parity = 'EVEN' | 'ODD';

/** A card played during a match (the replay applies its effect to the target visit). */
export interface CardPlay {
  id: string;
  instanceId: string;
  cardTypeId: CardTypeId;
  /** The effect that actually applies (RANDOM_POWER resolves to another card). */
  effectCardTypeId: CardTypeId;
  teamId: string;
  matchId: string;
  /** Target leg / visit (FIRST_THROW: leg 0, visit -1; mulligans: the voided dart's visit). */
  legIndex: number;
  visitIndex: number;
  parity: Parity | null;
  voidedThrowId: string | null;
  /** Throws logged in this match when the card was played (strict undo order). */
  afterThrowCount: number;
  at: number;
}

export type CardDrawKind = 'LOSER' | 'WINNER' | 'GRANT';

export interface CardDraw {
  id: string;
  teamId: string;
  matchId: string | null;
  kind: CardDrawKind;
  /** Pool the draw came from (for the stage strip / wheel). */
  pool?: CardPool | 'ANY';
  instanceId: string;
  cardTypeId: CardTypeId;
  at: number;
}

export interface CardsState {
  instances: CardInstance[];
  plays: CardPlay[];
  draws: CardDraw[];
  /** A team holding more than maxHandSize must discard one before play continues. */
  pendingDiscard: { teamId: string; drawnInstanceId: string } | null;
  nextInstanceSeq: number;
  handsExpired: boolean;
  /** Teams that have picked or drafted their hand. */
  chosen?: string[];
}

export interface Team {
  id: string;
  name: string;
  isPlaceholderName: boolean;
  groupIndex: number;
  playerIds: string[];
  /** Optional team logo (compressed square WebP/JPEG data URL). */
  logoDataUrl: string | null;
}

export interface Player {
  id: string;
  teamId: string;
  name: string;
  isPlaceholderName: boolean;
  avatarDataUrl: string | null;
  /** Short name shown on stage/presenter screens instead of `name` when set. */
  nickname?: string;
  /** Photo for the FUT card (head and shoulders, ideally a cut-out). Missing = the profile picture is used. */
  futPhotoDataUrl?: string;
  /** The profile picture was chosen by hand: a new player photo must not replace it. */
  ownProfile?: boolean;
  /** Saved-player id: the permanent identity across matches and tournaments. */
  libraryId?: string;
}

export interface DartThrow {
  id: string;
  matchId: string;
  legIndex: number;
  visitIndex: number;
  dartIndex: 1 | 2 | 3 | 4;
  teamId: string;
  playerId: string;
  /** 0 (Miss), 1..20, 25 (Outer Bull), 50 (Bullseye) */
  segment: number;
  /** 0 Miss, 1 Single/25/50, 2 Double, 3 Triple */
  multiplier: 0 | 1 | 2 | 3;
  rawPoints: number;
  effectivePoints: number;
  mulliganed: boolean;
  isCheckoutDart: boolean;
  checkoutType: 'NONE' | 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'BULL';
  activeCardId: string | null;
  timestamp: number;
  /** Where it landed (board units, see bullOff.ts). Only AutoDarts knows. */
  x?: number;
  y?: number;
}

/** Where a match participant comes from (resolved as results come in). */
export type TeamSlot =
  | { kind: 'TEAM'; teamId: string }
  | { kind: 'GROUP_RANK'; groupIndex: number; rank: number }
  | { kind: 'SEED'; seed: number }
  | { kind: 'MATCH_WINNER'; matchId: string }
  | { kind: 'MATCH_LOSER'; matchId: string };

export type MatchStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';

export interface Match {
  id: string;
  stage: 'GROUP' | 'PLAYOFF';
  /** Group-stage round number (1-based); null for playoffs. */
  groupRound: number | null;
  groupIndex: number | null;
  playoffRound: PlayoffRound | null;
  home: TeamSlot;
  away: TeamSlot;
  format: MatchFormat;
  status: MatchStatus;
  /** Rules frozen when the match started (later rule edits never rewrite played matches). */
  rules?: GameRules;
  /** Paused mid-match: everything needed to resume where it was left. */
  suspended?: SuspendedMatch | null;
  winnerTeamId: string | null;
  legsWon: { home: number; away: number };
}

export interface SuspendedMatch {
  at: number;
  startedAt: number;
  homeTeamId: string;
  awayTeamId: string;
  phase: 'PRE_MATCH' | 'IN_PROGRESS';
  legSetups: LegSetup[];
  firstThrowCard: Side | null;
}

/** The table asked for the host (shown on stage and in admin until resolved). */
export interface HelpRequest {
  at: number;
  matchId: string | null;
}

export interface ScheduledBreak {
  id: string;
  /** Break happens after this match completes. */
  afterMatchId: string;
  name: string;
  durationMinutes: number | null;
  completed: boolean;
}

// ------------------------------------------------------------------ settings
export interface VisibilitySettings {
  showBasicStats: boolean;
  showMatchEtas: boolean;
  showAwardsPreview: boolean;
  showPlayerFutCards: boolean;
  /** Guest phones: Head to head radar comparison. Missing = off. */
  showHeadToHead?: boolean;
  /** Guest phones: team hands start as full cards instead of icon + name. Missing = off. */
  expandHands?: boolean;
  /** "Compare with" inside an opened FUT card. Missing = on. */
  showCardCompare?: boolean;
  /** Radar chart: raw values scaled min to max (default) or the classic 55-99 ratings. */
  radarStyle?: 'RAW' | 'RATINGS';
  /** Past tournaments picked as a stats reference: their players' raw stats (snapshot taken when picked). Missing = this tournament only. */
  statsReference?: { ids: string[]; players: Record<StatCode, number>[] } | null;
  /** FUT ratings are also ranked against the reference players. Missing = off. */
  statsReferenceRatings?: boolean;
  statsScope: StatsScope;
  includeCardAffectedThrows: boolean;
  /** Stage: list every visit of the current leg under each team. */
  stageVisitHistory: boolean;
  /** Matches on Stage: a drawn dartboard between the teams, with this visit's darts and the checkout. Missing = off. */
  stageBoard?: boolean;
  /** Guest phones: show scheduled breaks in the schedule. */
  showBreaksToGuests: boolean;
  /** Guest phones: reveal the Ultimate Team (team of the tournament). Missing = off. */
  showUltimateTeam?: boolean;
  /** Stage: small join QR code between matches. Missing = off. */
  showJoinQr?: boolean;
  /** Stage + tablet: "= total" of the darts thrown so far this visit, after the dart slots. Missing = off. */
  visitTotal?: boolean;
  /** Checkout suggestions: which finishing darts get a line (empty = hidden). Missing = all. */
  checkoutRoutes?: FinishType[];
  /** Standings: show a team checkout % column. Missing = on. */
  showCheckoutPct?: boolean;
  /** Standings: what the checkout % is measured against. Missing = darts at a double. */
  checkoutPctBasis?: CheckoutPctBasis;
  /** Crowd soundboard temporary mute (admin / scorer). Missing = on. */
  soundboardEnabled?: boolean;
  /** Crowd soundboard feature at all (off = no Soundboard tab on phones). Missing = on. */
  soundboardFeature?: boolean;
  /** The win song plays when a match or game is won. Missing = on. */
  winSong?: boolean;
  /** A short sound when a leg is won that does not decide the match or game. Missing = on. */
  legSong?: boolean;
  /** "Game on" sound when a match or game starts. Missing = on. */
  gameOn?: boolean;
  /** Caller names the next thrower after each visit (unless "you require" already does). Missing = on. */
  callNext?: boolean;
  /** Stage announces each visit ("One hundred and eighty!"). Missing = on. */
  scoreCaller?: boolean;
  /** Caller also says "Anna, you require 40" on a finish. Missing = on. */
  callRequire?: boolean;
  /** Free-for-all stage: dartboard in the middle (default), the thrower large, or a card per player. */
  ffaStage?: FfaStageLook;
  /** Which dart types make a sound. Missing or empty = none. */
  dartSounds?: DartSoundKind[];
  /** Name on FUT cards (default shown to everyone). Missing = full names. */
  futNames?: FutNameMode;
  /** Stage screens (scoreboard, matchup, caller): nickname when set (default) or always full name. */
  stageNames?: FutNameMode;
  /** Guests may switch between full names and nicknames on their phone. Missing = off. */
  futNamesGuestChoice?: boolean;
}

export type FfaStageLook = 'BOARD' | 'SPOTLIGHT' | 'CARDS';

export type FutNameMode = 'FULL' | 'NICKNAME';

/** Sounds that can play for a single dart. */
export const DART_SOUND_KINDS = ['HOT', 'TREBLE', 'DOUBLE', 'BULL', 'MISS', 'HIGH'] as const;
export type DartSoundKind = (typeof DART_SOUND_KINDS)[number];
/** What "dart sounds on" switches on: the plain-hit sound for single 20, 19 and 18 is opt-in. */
export const DEFAULT_DART_SOUNDS: DartSoundKind[] = DART_SOUND_KINDS.filter((k) => k !== 'HIGH');

export const FINISH_TYPES = ['SINGLE', 'DOUBLE', 'TRIPLE'] as const;
export type FinishType = (typeof FINISH_TYPES)[number];

/** What the admin is projecting over the stage (awards ceremony). */
export type StageOverlay = { kind: 'AWARD'; awardId: string } | { kind: 'FUT'; playerId: string } | { kind: 'QR' } | { kind: 'ULTIMATE' };

export interface StructureSettings {
  teamCount: number; // 4–16
  playersPerTeam: 1 | 2 | 3;
  /** One-off matches only: players on each side, when they differ from playersPerTeam (2v3, 4v4). */
  sideSizes?: number[];
  mode: TournamentMode;
  groupCount: number; // 1–4
  groupFormat: MatchFormat;
  playoff: {
    /** Teams in the playoffs after the groups. Not a full bracket (2, 4, 8, 16) = the lower ones start in a qualification round. */
    bracketSize: number;
    thirdPlaceMatch: boolean;
    /** The two lowest teams play each other; missing = no such match. */
    notLastMatch?: NotLastTiming;
    formats: Record<PlayoffRound, MatchFormat>;
  };
}

export interface SpecialRules {
  doubleCheckoutBonus: { enabled: boolean; points: number };
  tripleCheckoutBonus: { enabled: boolean; points: number };
  visitCap: { enabled: boolean; maxVisits: number };
}

export interface GameRules {
  startingScore: StartingScore;
  checkoutMode: CheckoutMode;
  firstThrowRule: FirstThrowRule;
  firstThrowTiebreak: FirstThrowTiebreak;
  specialRules: SpecialRules;
}

export interface CardParams {
  allOrNothingQuota: number;
  allOrNothingBonus: number;
  showboatBonus: number;
  shotClockSeconds: number;
  /** Stage animation lengths (seconds). */
  caseOpeningSeconds: number;
  wheelSeconds: number;
  randomPowerSeconds: number;
  /** How long the drawn / played card stays on screen afterwards. */
  revealSeconds: number;
  /** DOUBLE_EDGED_SWORD: may a boosted dart finish the leg? (Default: no, it busts.) */
  allowCheckoutOnBoostedDart: boolean;
}

/** Organizer tuning per card. */
export interface CardTypeConfig {
  enabled: boolean;
  rarity: CardRarity;
  pool: CardPool;
  /** Printed copies (physical deck) or relative odds (fixed odds). */
  copies: number;
  /** Allowed in playoff matches. */
  playoffs: boolean;
  /** Fixed odds only: a different weight for playoff draws (null = same as groups). */
  playoffCopies: number | null;
  /** Energy mode: energy this card costs (missing = the default for its rarity). */
  cost?: number | null;
}

/** How playing cards is limited: not at all, by number of cards, or by an energy budget. */
export type CardLimitMode = 'NONE' | 'COUNT' | 'ENERGY';
/** Energy budget: one fixed amount per match, or per leg (refills when a new leg starts). */
export type EnergyScope = 'MATCH' | 'LEG';

/** Card look chosen in the admin (same shape the card playground exports). null / missing = built-in default. */
export interface CardStyle {
  look: string;
  colors: Record<string, Record<string, Record<string, unknown>>>;
  opts: Record<string, Record<string, unknown>>;
  back: string;
  /** Animation when a card is tapped on a phone. Missing = reveal, sparks, 1. */
  anim?: 'reveal' | 'case' | 'pack';
  fx?: string;
  fxK?: number;
  /** Smoke puff when the card disappears. Missing = on. */
  smoke?: boolean;
  /** The same three for the stage reveal. Missing = sparks, 1, puff on. */
  stageFx?: string;
  stageFxK?: number;
  stageSmoke?: boolean;
}

/** How the two sides of a one-off match get their cards. */
export type HandSetup = { hidden: boolean } & (
  | { method: 'RANDOM'; count: number }
  | { method: 'DRAFT'; offer: number; keep: number }
  | { method: 'PICK'; energy: number }
  | { method: 'PICK'; perRarity: Record<import('./cardCatalog.ts').CardRarity, number> }
);

export interface CardSettings {
  /** One-off matches only. Missing = tournament dealing rules. */
  hand?: HandSetup;
  /** Visual only: card look, and an optional picture per power (data URL). */
  style?: CardStyle | null;
  images?: Partial<Record<CardTypeId, string>>;
  config: Record<CardTypeId, CardTypeConfig>;
  params: CardParams;
  mode: CardsMode;
  drawAnimationStyle: CardDrawAnimationStyle;
  /** Case opening / wheel only. Missing = 'POWERS' (as before). */
  drawShows?: CardDrawShows;
  startingHandSize: number;
  loserSpinsPerMatch: number;
  winnerSpinsPerMatch: number;
  maxHandSize: number;
  /** Missing = 'COUNT' (the max-played numbers below). */
  limitMode?: CardLimitMode;
  energyScope?: EnergyScope;
  energyAmount?: number;
  maxCardsPlayedPerMatch: number;
  maxCardsPlayedPerLeg: number;
  expireHandsBeforePlayoffs: boolean;
  poolStructure: PoolStructure;
  supplyMode: SupplyMode;
}

/** Scorer tablet keypad layouts (tournament default; each tablet may override locally). */
export type KeypadLayout = 'ROWS_BY_TEN' | 'STACKED_ROWS' | 'COLUMNS' | 'MODIFIER';
export const KEYPAD_LAYOUTS: KeypadLayout[] = ['MODIFIER', 'STACKED_ROWS', 'COLUMNS', 'ROWS_BY_TEN'];

/** Who keeps score for the next match (the Admin override still wins). */
export type ScorerDutyRule = 'LOSER_SCORES_NEXT' | 'WINNER_SCORES_NEXT' | 'ON_DECK_TEAM' | 'ADMIN_ALWAYS';
export const SCORER_DUTY_RULES: ScorerDutyRule[] = ['LOSER_SCORES_NEXT', 'WINNER_SCORES_NEXT', 'ON_DECK_TEAM', 'ADMIN_ALWAYS'];

/** words = "Single BULL" / "Double BULL", both = words with (25) / (50) underneath, numbers = just 25 / 50. */
export type BullLabels = 'words' | 'both' | 'numbers';
export const BULL_LABELS: BullLabels[] = ['words', 'both', 'numbers'];

/** Wording of the scorer's button that closes a finished match (texts in END_MATCH_LABEL). */
export type EndMatchLabel = 'SETUP_NEXT' | 'END_SCOREKEEPING' | 'END_MATCH_PASS' | 'END_SCOREKEEPING_PASS';
export const END_MATCH_LABELS: EndMatchLabel[] = ['SETUP_NEXT', 'END_SCOREKEEPING', 'END_MATCH_PASS', 'END_SCOREKEEPING_PASS'];

export interface TableSettings {
  dutyRule: ScorerDutyRule;
  defaultKeypad: KeypadLayout;
  /** Tablet bull keys (tablets can override). Missing = 'both'. */
  defaultBullLabels?: BullLabels;
  /** Missing = 'END_SCOREKEEPING_PASS'. */
  endMatchLabel?: EndMatchLabel;
  /** Add "(lost the last game)" and the like after the score keeper's name. Missing = off. */
  showDutyReason?: boolean;
  /** The board that starts every game with automatic scoring. 0 = none, chosen on purpose. Missing = none yet. */
  autoBoard?: 0 | 1 | 2;
}

export interface TournamentSettings {
  /** Visual theme preset + optional main color (missing = DEFAULT_THEME: Pop + light blue). */
  theme?: import('./themes.ts').ThemeSettings;
  /** Stage meme overlays (missing = defaults). */
  memes?: Partial<import('./memes.ts').MemeSettings>;
  visibility: VisibilitySettings;
  table: TableSettings;
  structure: StructureSettings;
  rules: GameRules;
  cards: CardSettings;
  futCardAttributes: [StatCode, StatCode, StatCode, StatCode, StatCode, StatCode];
}

/** 'ADMIN' = host scores, teamId = that team scores, null = automatic "loser scores next". */
export type ScorerDutyOverride = 'ADMIN' | string | null;

export interface RosterRow {
  teamName: string;
  playerNames: string[];
  /** Optional pictures (data URLs) set when the tournament is created, e.g. random placeholder icons. */
  logoDataUrl?: string;
  avatarDataUrls?: (string | undefined)[];
  nicknames?: string[];
  futPhotoDataUrls?: (string | undefined)[];
  ownProfiles?: boolean[];
  libraryIds?: string[];
}

/** Everything the Admin enters in the setup wizard. */
export interface TournamentSetup {
  id: string;
  name: string;
  createdAt: number;
  structure: StructureSettings;
  rules: GameRules;
  visibility?: Partial<VisibilitySettings>;
  table?: Partial<TableSettings>;
  cards?: Partial<CardSettings>;
  roster: RosterRow[];
  /** One-off match instead of a tournament. */
  match?: { ranked: boolean };
  /** Create as a Test tournament (simulator controls on). */
  isTest?: boolean;
}

// ------------------------------------------------------------------ live match (Milestone 3)
export type Side = 'home' | 'away';
export const otherSide = (s: Side): Side => (s === 'home' ? 'away' : 'home');

/** Who throws first in a leg (decided by rule, alternation, decider re-run or manual override). */
export interface LegSetup {
  /** null while a decision (coin toss / bull-up / shootout / manual) is pending. */
  firstTeam: Side | null;
  /** Index into each team's playerIds of the player who throws that team's first visit. */
  firstPlayer: { home: number; away: number };
  /** What the tournament rule / alternation decided (for the override warning). */
  ruleFirstTeam: Side | null;
  ruleFirstPlayer: { home: number; away: number };
  method: 'RULE' | 'ALTERNATE' | 'DECIDER';
  /** Decision the tablet must run while firstTeam is null (or that was run). */
  decision: LegDecision | null;
  /** Explicit throwing order per side (player ids, first thrower first), set by an order fix. */
  order?: Partial<Record<Side, string[]>>;
  /** How the starting team was determined (shown on stage). */
  resolvedBy: 'AUTO' | 'COIN_TOSS' | 'BULL_UP' | 'SHOOTOUT' | 'MANUAL' | 'CARD' | null;
  /** Bull-off entered on the drawn board: where each side's darts landed (kept after it is decided). */
  bullOff?: Partial<Record<Side, import('./bullOff.ts').BullDart[]>>;
  /** How many bull-offs ended level and were thrown again. */
  bullOffTies?: number;
}

export type LegDecision = 'VIRTUAL_COIN_TOSS' | 'CLOSEST_TO_BULL_1P' | 'CLOSEST_TO_BULL_2P' | 'HIGH_SCORE_2DART_SHOOTOUT' | 'MANUAL_CHOICE';

export type LivePhase = 'PRE_MATCH' | 'IN_PROGRESS' | 'POST_MATCH';

export interface LiveMatch {
  matchId: string;
  phase: LivePhase;
  homeTeamId: string;
  awayTeamId: string;
  startedAt: number;
  completedAt: number | null;
  legSetups: LegSetup[];
  /** Side that played FIRST_THROW (throws first in every odd leg). */
  firstThrowCard?: Side | null;
  /** A leg just finished (BO3+): the tablet must press "Start next leg"; the stage holds the result. */
  awaitingNextLeg?: number | null;
}
