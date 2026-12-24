/**
 * One-off match: stored as a two-team, one-match tournament marked `meta.kind = 'MATCH'`,
 * so the scorer, stage and guest screens run it unchanged.
 */
import { dealStartingHands, emptyCards, hashString, syncInstances } from './cardPool.ts';
import { matchCardSettings } from './hands.ts';
import { DEFAULT_RULES, DEFAULT_STRUCTURE } from './defaults.ts';
import { slotsToRoster, type LibraryItem, type TeamSlot } from './library.ts';
import { buildSchedule } from './schedule.ts';
import { createEmptyState, type TournamentState } from './state.ts';
import type { GameRules, HandSetup, MatchFormat, TournamentSetup } from './types.ts';

export const isOneOff = (state: TournamentState | null | undefined): boolean => state?.meta?.kind === 'MATCH';

/** Seeds mean nothing between two friends, so the default is a coin toss. */
export const MATCH_RULES: GameRules = {
  ...DEFAULT_RULES,
  startingScore: 501,
  firstThrowRule: 'VIRTUAL_COIN_TOSS',
  // Bonus points only break ties in standings, which a single match does not have.
  specialRules: { ...DEFAULT_RULES.specialRules, doubleCheckoutBonus: { enabled: false, points: 1 } },
};

export interface OneOffInput {
  id: string;
  createdAt: number;
  /** Two sides of library player ids; every seat filled. */
  sides: TeamSlot[];
  library: LibraryItem[];
  format: MatchFormat;
  rules: GameRules;
  ranked: boolean;
  /** Optional names for the two sides; blank = the player names joined. */
  teamNames?: [string, string];
  /** Missing = no Power Cards. */
  hand?: HandSetup;
}

/** Most players on one side. The sides may differ (2v3): they still take turns, so the smaller side's players throw more often. */
export const MAX_SIDE = 4;

/** Longest team name: keeps it on one line on the stage and in the headers. */
export const TEAM_NAME_MAX = 30;
/** Typed name, else the nicknames (or names) joined with "&"; always capped. */
export function sideName(typed: string | undefined, names: string[], nicknames: string[] = []): string {
  const full = typed?.trim() || names.map((n, i) => nicknames[i] || n).join(' & ');
  return full.length > TEAM_NAME_MAX ? `${full.slice(0, TEAM_NAME_MAX - 1).trimEnd()}…` : full;
}

export function oneOffSetup({ id, createdAt, sides, library, format, rules, ranked, hand, teamNames }: OneOffInput): TournamentSetup {
  const seats = sides.flatMap((s) => s.playerIds);
  const known = new Set(library.filter((i) => i.kind === 'PLAYER').map((i) => i.id));
  if (sides.length !== 2 || !seats.every((p) => known.has(p))) throw new Error('Pick a player for every seat.');
  const sizes = sides.map((s) => s.playerIds.length);
  if (sizes.some((n) => n < 1 || n > MAX_SIDE)) throw new Error(`A side has 1 to ${MAX_SIDE} players.`);
  if (new Set(seats).size !== seats.length) throw new Error('A player can only sit in one seat.');
  // The large card photo is left out: every match keeps its own copy of the pictures.
  const roster = slotsToRoster(sides, library, []).map(({ futPhotoDataUrls: _large, ...row }, i) => ({ ...row, teamName: sideName(teamNames?.[i], row.playerNames, row.nicknames) }));
  return {
    id,
    name: roster.map((r) => r.teamName).join(' vs '),
    createdAt,
    structure: { ...structuredClone(DEFAULT_STRUCTURE), teamCount: 2, playersPerTeam: Math.min(3, ...sizes) as 1 | 2 | 3, sideSizes: sizes, mode: 'GROUPS_ONLY', groupCount: 1, groupFormat: format },
    rules,
    table: { dutyRule: 'ADMIN_ALWAYS' },
    cards: matchCardSettings(hand, Math.min(...sizes)),
    roster,
    // Uneven sides are for fun: they would skew the player statistics.
    match: { ranked: ranked && sizes[0] === sizes[1] },
  };
}

/** Same players and settings, no darts. */
export function rematchState(state: TournamentState, id: string, createdAt: number): TournamentState {
  if (!isOneOff(state)) throw new Error('Only a one-off match can be replayed.');
  const { settings, teams, players } = state;
  const matches = buildSchedule(settings.structure, teams);
  return {
    ...createEmptyState(),
    meta: { ...state.meta!, id, createdAt, trashedAt: undefined },
    settings,
    teams,
    players,
    matches,
    queue: matches.map((m) => m.id),
    cards: dealStartingHands(syncInstances(emptyCards(), settings.cards), teams.map((t) => t.id), settings.cards.hand?.method === 'RANDOM' ? settings.cards.startingHandSize : 0, hashString(id)),
  };
}

/** Remote play: players at different boards, each phone scores only its own side. */
export const isRemote = (state: TournamentState | null | undefined): boolean => !!state?.meta?.remote;
