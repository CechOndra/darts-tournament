import type {
  CheckoutMode,
  CheckoutPctBasis,
  FirstThrowRule,
  FirstThrowTiebreak,
  KeypadLayout,
  NotLastTiming,
  ScorerDutyRule,
  EndMatchLabel,
  PlayoffRound,
  StatsScope,
  TournamentMode,
} from '../../engine/types.ts';

export const MODE_LABEL: Record<TournamentMode, string> = {
  GROUPS_AND_PLAYOFFS: 'Groups + Playoffs',
  GROUPS_ONLY: 'Groups only',
  PLAYOFFS_ONLY: 'Playoffs only',
};

export const CHECKOUT_LABEL: Record<CheckoutMode, string> = {
  STRAIGHT_OUT: 'Straight out (any dart finishes, trebles too)',
  SINGLE_DOUBLE_OUT: 'Single or double out (no treble finish)',
  DOUBLE_OUT: 'Double out (double or bull only)',
  MASTER_OUT: 'Master out (double or triple)',
  HYBRID_SUB_50: 'Hybrid (straight out above 50, double below)',
};

export const FIRST_THROW_LABEL: Record<FirstThrowRule, string> = {
  LOWER_SEED_FIRST: 'Lower seed throws first',
  CLOSEST_TO_BULL_1P: 'Closest to bull (1 player)',
  CLOSEST_TO_BULL_2P: 'Closest to bull (2 players)',
  HIGH_SCORE_2DART_SHOOTOUT: 'High score 2-dart shootout',
  VIRTUAL_COIN_TOSS: 'Virtual coin toss',
  MANUAL_CHOICE: 'Manual choice on tablet',
};

export const TIEBREAK_LABEL: Record<FirstThrowTiebreak, string> = {
  VIRTUAL_COIN_TOSS: 'Virtual coin toss',
  CLOSEST_TO_BULL_1P: 'Closest to bull (1 player)',
  CLOSEST_TO_BULL_2P: 'Closest to bull (2 players)',
  HIGH_SCORE_2DART_SHOOTOUT: 'High score 2-dart shootout',
  SCHEDULE_HOME_TEAM: 'Home team (schedule order)',
};

export const ROUND_LABEL: Record<PlayoffRound, string> = {
  QUALIFIER: 'Qualification round',
  QF: 'Quarterfinals',
  SF: 'Semifinals',
  NOT_LAST: 'Who Is Not Last',
  THIRD_PLACE: '3rd Place Match',
  FINAL: 'Grand Final',
};

export const NOT_LAST_LABEL: Record<NotLastTiming, string> = {
  START: 'At the start of the playoffs',
  BEFORE_THIRD: 'Before the 3rd place match',
  BEFORE_FINAL: 'Right before the final',
};

export const CHECKOUT_BASIS_LABEL: Record<CheckoutPctBasis, string> = {
  DOUBLE_DARTS: 'Darts at a double',
  FINISH_VISITS: 'Visits from 170 or less',
  LEGS: 'Legs played',
};

export const STATS_SCOPE_LABEL: Record<StatsScope, string> = {
  ALL_MATCHES: 'All matches',
  GROUP_STAGE_ONLY: 'Group stage only',
};

export const DUTY_RULE_LABEL: Record<ScorerDutyRule, string> = {
  LOSER_SCORES_NEXT: 'Loser scores the next match',
  WINNER_SCORES_NEXT: 'Winner scores the next match',
  ON_DECK_TEAM: 'Team playing after the next match scores it',
  ADMIN_ALWAYS: 'Admin (Host) scores every match',
};

export const END_MATCH_LABEL: Record<EndMatchLabel, string> = {
  SETUP_NEXT: 'End Game & Set Up Next Match',
  END_SCOREKEEPING: 'End Your Scorekeeping',
  END_MATCH_PASS: 'End Match & Pass Scorekeeping to Next Team',
  END_SCOREKEEPING_PASS: 'End Your Scorekeeping & Pass It to Next Team',
};

export const KEYPAD_LABEL: Record<KeypadLayout, { name: string; description: string }> = {
  MODIFIER: { name: 'Numbers + Double/Triple', description: '1-20 only. Tap DOUBLE or TRIPLE, then the number.' },
  STACKED_ROWS: { name: 'Singles, Doubles, Triples rows', description: 'Two rows of singles, then two rows of doubles, then triples.' },
  COLUMNS: { name: 'S / D / T columns', description: 'Each number has its single, double and triple side by side.' },
  ROWS_BY_TEN: { name: 'Classic grid', description: 'S, D, T rows for 1-10, then S, D, T rows for 11-20.' },
};

export const BULL_OPTIONS: { value: import('../../engine/types.ts').BullLabels; label: string }[] = [
  { value: 'both', label: 'BULL + (25) / (50)' },
  { value: 'words', label: 'Single / Double BULL' },
  { value: 'numbers', label: '25 / 50' },
];

export const FFA_STAGE_OPTIONS: { value: import('../../engine/types.ts').FfaStageLook; label: string }[] = [
  { value: 'BOARD', label: 'Board in the middle' },
  { value: 'SPOTLIGHT', label: 'Spotlight' },
  { value: 'CARDS', label: 'Cards only' },
];
