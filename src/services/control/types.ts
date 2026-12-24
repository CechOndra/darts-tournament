import type { LibraryItem } from '../../engine/library.ts';
import type { ClipInfo } from '../replayMoment.ts';
import type { TransportMode, Unsubscribe } from '../transport/types.ts';

export interface TournamentSummary {
  id: string;
  name: string;
  archived: boolean;
  isTest?: boolean;
  /** One-off match (listed apart from tournaments). */
  isMatch?: boolean;
  /** A free-for-all game (also isMatch, so it lives in the matches list and the trash). */
  isFfa?: boolean;
  ranked?: boolean;
  trashedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface MatchMetaPatch {
  ranked?: boolean;
  trashedAt?: number | null;
}

export interface SessionInfo {
  valid: boolean;
  role?: 'admin' | 'scorer';
  pinVersion?: number | null;
}

export interface CreateTournamentInput {
  id: string;
  name: string;
  scorerPin: string;
  state: unknown;
  clientId: string;
}

/** A highlight guests can watch. */
export interface SharedClip {
  /** File name: the clip's id on the laptop, plus .mp4. */
  path: string;
  title: string;
  info: ClipInfo | null;
  at: number;
  /** Null = until removed by hand. */
  expires: number | null;
  url: string;
}

export interface HighlightApi {
  list(tournamentId: string): Promise<SharedClip[]>;
  share(token: string, tournamentId: string, clip: Pick<SharedClip, 'path' | 'title' | 'at' | 'info'>, video: Blob): Promise<void>;
  /** For `days` from now. Null = until removed by hand, 0 = remove. `path` null = all of the tournament's clips. */
  keep(token: string, tournamentId: string, path: string | null, days: number | null): Promise<void>;
}

/**
 * Host account, tournament directory and Scorer PIN operations. Mirrors the
 * SECURITY DEFINER RPCs in supabase/schema.sql; every backend implements it.
 */
export interface ControlApi {
  readonly mode: TransportMode;
  /** Highlights on guest phones. Only Supabase has somewhere to put the videos. */
  readonly highlights?: HighlightApi;

  hostStatus(): Promise<{ claimed: boolean; adminPinEnabled?: boolean }>;
  /** Host only: set a 6-digit Admin PIN, or null to turn it off. */
  setAdminPin(token: string, pin: string | null): Promise<void>;
  /** Quick host login on a shared device (scorer tablet). 5 wrong tries lock it for 10 minutes. */
  hostPinLogin(pin: string): Promise<string>;
  claimHost(username: string, password: string): Promise<string>;
  hostLogin(username: string, password: string): Promise<string>;
  updateHostCredentials(token: string, username: string, password: string): Promise<void>;
  logout(token: string): Promise<void>;
  /** tournamentId null => validate a host session. */
  validateSession(token: string, tournamentId: string | null): Promise<SessionInfo>;

  listTournaments(): Promise<TournamentSummary[]>;
  /** Host only: change a one-off match's ranked flag or move it into / out of the trash (null). */
  setMatchMeta(token: string, id: string, patch: MatchMetaPatch): Promise<void>;
  /** Stored state of any tournament (read only), or null. */
  getTournamentState(id: string): Promise<unknown>;
  getActiveTournamentId(): Promise<string | null>;
  subscribeActiveTournament(cb: (id: string | null) => void): Unsubscribe;

  createTournament(token: string, input: CreateTournamentInput): Promise<void>;
  updateTournamentMeta(token: string, id: string, patch: { name?: string; archived?: boolean }): Promise<void>;
  setActiveTournament(token: string, id: string | null): Promise<void>;
  deleteTournament(token: string, id: string): Promise<void>;

  /** Saved players and teams. Host only: unlike tournaments it is not publicly readable. */
  listLibrary(token: string): Promise<LibraryItem[]>;
  saveLibrary(token: string, items: LibraryItem[]): Promise<void>;
  deleteLibraryItem(token: string, id: string): Promise<void>;

  scorerLogin(tournamentId: string, pin: string): Promise<{ token: string; pinVersion: number }>;
  rotateScorerPin(token: string, tournamentId: string, newPin: string): Promise<number>;
}

/** Error codes raised by the backends (same strings as the SQL exceptions). */
export type ControlErrorCode =
  | 'host_already_claimed'
  | 'invalid_username'
  | 'weak_password'
  | 'invalid_credentials'
  | 'invalid_credentials_format'
  | 'unauthorized'
  | 'tournament_exists'
  | 'invalid_pin'
  | 'not_found'
  | 'invalid_admin_pin'
  | 'pin_locked'
  | 'invalid_pin_format'
  | 'old_schema'
  | 'network';

export class ControlError extends Error {
  constructor(
    readonly code: ControlErrorCode | string,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'ControlError';
  }
}

const KNOWN: ControlErrorCode[] = [
  'invalid_admin_pin',
  'pin_locked',
  'invalid_pin_format',
  'host_already_claimed',
  'invalid_username',
  'weak_password',
  'invalid_credentials_format',
  'invalid_credentials',
  'unauthorized',
  'tournament_exists',
  'invalid_pin',
  'not_found',
];

/** Extract a known code from any backend error message. */
export function toControlError(err: unknown): ControlError {
  if (err instanceof ControlError) return err;
  const message = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err);
  const code = /could not find the function/i.test(message) ? 'old_schema' : KNOWN.find((k) => message.includes(k));
  return new ControlError(code ?? (/fetch|network|timed out/i.test(message) ? 'network' : 'unknown'), message);
}

const FRIENDLY: Record<string, string> = {
  host_already_claimed: 'A host account already exists. Log in instead.',
  invalid_username: 'Username must be at least 3 characters.',
  weak_password: 'Password must be at least 6 characters.',
  invalid_credentials: 'Wrong username or password.',
  invalid_credentials_format: 'Username needs 3+ characters and password 6+ characters.',
  unauthorized: 'Your session expired. Please log in again.',
  tournament_exists: 'A tournament with this id already exists.',
  invalid_pin: 'Wrong PIN.',
  not_found: 'Tournament not found.',
  invalid_admin_pin: 'Wrong Admin PIN.',
  pin_locked: 'Too many wrong Admin PINs. Locked for 10 minutes (or log in with the password).',
  invalid_pin_format: 'The Admin PIN must be exactly 6 digits.',
  old_schema: 'The database needs an update: run supabase/schema.sql in the Supabase SQL Editor again.',
  network: 'Network problem. Check your connection and try again.',
};

export function describeControlError(err: unknown): string {
  const e = toControlError(err);
  return FRIENDLY[e.code] ?? e.message;
}
