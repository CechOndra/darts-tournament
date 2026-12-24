import type { CardAction } from './cards.ts';
import type { MatchAction } from './matchReducer.ts';
import type { Multiplier } from './scoring.ts';
import type { TournamentState } from './state.ts';
import type {
  GameRules,
  MatchFormat,
  PlayoffRound,
  RosterRow,
  HelpRequest,
  ScorerDutyOverride,
  StageOverlay,
  StatCode,
  SpecialRules,
  StructureSettings,
  TableSettings,
  TournamentSetup,
  VisibilitySettings,
} from './types.ts';

export type RulesPatch = Partial<Omit<GameRules, 'specialRules'>> & {
  specialRules?: { [K in keyof SpecialRules]?: Partial<SpecialRules[K]> };
};

/** Every state mutation flows through a typed action dispatched via the transport. */
export type EngineAction = Action & { board?: 1 | 2; expectedMatch?: string | null };
type Action =
  | { type: 'SET_TWO_BOARDS'; enabled: boolean }
  | { type: 'SET_BOARD_CUTOFF'; from: NonNullable<TournamentState['boardOneOnlyFrom']> }
  | { type: 'INITIALIZE'; setup: TournamentSetup }
  | { type: 'RENAME_TOURNAMENT'; name: string }
  | { type: 'RENAME_TEAM'; teamId: string; name: string }
  | { type: 'RENAME_PLAYER'; playerId: string; name: string }
  | { type: 'SET_TEST_MODE'; value: boolean }
  | { type: 'SET_PLAYER_FUT_PHOTO'; playerId: string; futPhotoDataUrl: string | null }
  | { type: 'SET_PLAYER_NICKNAME'; playerId: string; nickname: string }
  | { type: 'SET_PLAYER_AVATAR'; playerId: string; avatarDataUrl: string | null; own?: boolean }
  | { type: 'SET_TEAM_LOGO'; teamId: string; logoDataUrl: string | null }
  | { type: 'UPDATE_TABLE_SETTINGS'; patch: Partial<TableSettings> }
  | { type: 'APPLY_ROSTER_NAMES'; rows: RosterRow[] }
  | { type: 'UPDATE_VISIBILITY'; patch: Partial<VisibilitySettings> }
  | { type: 'UPDATE_RULES'; patch: RulesPatch }
  | { type: 'SET_GROUP_FORMAT'; format: MatchFormat }
  | { type: 'SET_PLAYOFF_FORMAT'; round: PlayoffRound; format: MatchFormat }
  | { type: 'RESTRUCTURE'; structure: StructureSettings }
  | { type: 'MOVE_IN_QUEUE'; matchId: string; delta: -1 | 1 }
  | { type: 'SET_NEXT_MATCH'; matchId: string }
  | { type: 'SET_SCORER_DUTY_OVERRIDE'; value: ScorerDutyOverride }
  | { type: 'ADD_BREAK'; id: string; afterMatchId: string; name: string; durationMinutes: number | null }
  | { type: 'REMOVE_BREAK'; breakId: string }
  | { type: 'SET_PIN_VERSION'; pinVersion: number }
  | { type: 'SET_STAGE_OVERLAY'; overlay: StageOverlay | null }
  | { type: 'SET_HELP_REQUEST'; request: HelpRequest | null }
  | { type: 'UPDATE_MEME_SETTINGS'; patch: Partial<import('./memes.ts').MemeSettings> }
  | { type: 'SET_THEME'; theme: import('./themes.ts').ThemeSettings }
  | { type: 'SET_FUT_ATTRIBUTES'; attributes: [StatCode, StatCode, StatCode, StatCode, StatCode, StatCode] }
  | { type: 'REPLACE_STATE'; state: TournamentState } // Import Backup (.json)
  | { type: 'RESET_STATE' }
  | { type: 'FFA_THROW'; segment: number; multiplier: Multiplier; x?: number; y?: number }
  | { type: 'FFA_UNDO' }
  /** Bull-off: where the next player's dart landed (board units, see bullOff.ts). */
  | { type: 'FFA_BULL'; x: number; y: number }
  | { type: 'FFA_RESTART' }
  | { type: 'FFA_PLAY_ON' }
  | { type: 'FFA_END_LEG' }
  | { type: 'SET_READY'; side: string; ready: boolean }
  | { type: 'FFA_SPIN'; pick: number; at: number }
  | { type: 'FFA_SKIP_WHEEL'; rest: number[] }
  | { type: 'FFA_SET_WHEEL_SECONDS'; seconds: number }
  | { type: 'FFA_ORDER'; order: number[] }
  | { type: 'FFA_SET_PHOTOS'; value: boolean }
  | MatchAction
  | CardAction;
