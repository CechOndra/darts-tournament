import { avg3, BOT_LEVELS, botLabel, oneDartFinish, type BotConfig, type BotRecord } from './bot.ts';
import type { PracticeRecord } from './drills.ts';
import type { LibraryItem } from './library.ts';
import { replayStoredMatch } from './match.ts';
import { MATCH_RULES, oneOffSetup } from './oneOff.ts';
import { matchTeams } from './standings.ts';
import type { TournamentState } from './state.ts';
import { buildTournament } from './tournament.ts';
import type { MatchFormat, Side, StartingScore } from './types.ts';

/**
 * A practice match against the bot, played on the scorer tablet and shown on the stage: an ordinary
 * one-off match (so the scorer, stage and caller run it unchanged) whose meta says which side is the bot.
 * The scorer throws the bot's darts; the result goes only to the practice stats (history skips it).
 */
export interface BotMatchMeta {
  config: BotConfig;
  /** Team index (0 or 1) of the bot. */
  botTeam: 0 | 1;
  playerId: string;
  playerName: string;
}

export const BOT_LIBRARY_ID = 'practice-bot';
/** Bot matches get their own id prefix, so any admin device can find them in the tournament list. */
export const BOT_MATCH_PREFIX = 'botmatch-';
export const isBotMatchId = (id: string) => id.startsWith(BOT_MATCH_PREFIX);
const ROBOT = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#60c5f1"/><text x="50" y="68" font-size="60" text-anchor="middle">🤖</text></svg>')}`;

export const botName = (c: BotConfig) => (c.level === null ? 'Custom bot' : `${BOT_LEVELS[c.level]!.name} bot`);

export function botMatchState({ id, createdAt, config, player }: { id: string; createdAt: number; config: BotConfig; player: LibraryItem }): TournamentState {
  const bot: LibraryItem = { id: BOT_LIBRARY_ID, kind: 'PLAYER', name: botName(config), avatarDataUrl: ROBOT };
  // You always on the left (first team); who starts comes from the Practice choice (see resolveFirstThrow).
  const botTeam = 1 as const;
  const ids = [player.id, bot.id];
  const state = buildTournament(
    oneOffSetup({
      id,
      createdAt,
      sides: ids.map((p) => ({ teamId: '', playerIds: [p] })),
      library: [player, bot],
      format: `BO${config.firstTo * 2 - 1}` as MatchFormat,
      rules: {
        ...MATCH_RULES,
        startingScore: config.startingScore as StartingScore,
        checkoutMode: config.mode,
        firstThrowRule: config.tossed ? 'VIRTUAL_COIN_TOSS' : 'LOWER_SEED_FIRST',
      },
      ranked: false,
    }),
  );
  state.meta = { ...state.meta!, bot: { config, botTeam, playerId: player.id, playerName: player.name } };
  return state;
}

/** The bot's team id in a bot match, or null for any other state. */
export const botTeamId = (state: TournamentState | null | undefined): string | null => (state?.meta?.bot ? (state.teams[state.meta.bot.botTeam]?.id ?? null) : null);

/** The finished bot match as a practice record (your side vs the bot), or null while it is not finished. */
export function botMatchRecord(state: TournamentState): BotRecord | null {
  const meta = state.meta?.bot;
  const match = state.matches[0];
  const over = match?.status === 'COMPLETED' || (state.live?.matchId === match?.id && state.live?.phase === 'POST_MATCH');
  if (!meta || !match || !over) return null;
  const teams = matchTeams(state, match);
  if (!teams.home || !teams.away) return null;
  const teamIds = { home: teams.home, away: teams.away };
  const botSide: Side = teamIds.home === botTeamId(state) ? 'home' : 'away';
  const legs = replayStoredMatch(state, match, teamIds).legs;
  const side = (s: Side) => {
    const visits = legs.flatMap((l) => l.visits).filter((v) => v.side === s);
    return {
      legs: legs.filter((l) => l.winner === s).length,
      points: visits.reduce((n, v) => n + v.scored, 0),
      darts: visits.reduce((n, v) => n + v.darts.length, 0),
      atFinish: visits.reduce((n, v) => n + v.before.slice(0, v.darts.length).filter((b) => oneDartFinish(b, meta.config.mode)).length, 0),
      finishes: visits.filter((v) => v.checkout).length,
    };
  };
  const you = side(botSide === 'home' ? 'away' : 'home');
  const bot = side(botSide);
  return {
    level: meta.config.level,
    mode: meta.config.mode,
    won: you.legs > bot.legs,
    legsFor: you.legs,
    legsAgainst: bot.legs,
    points: you.points,
    darts: you.darts,
    atFinish: you.atFinish,
    finishes: you.finishes,
    botPoints: bot.points,
    botDarts: bot.darts,
  };
}

/** A bot result as a saved practice record (same shape for a match on the Practice page or on the scorer). */
export function botPracticeRecord(config: BotConfig, bot: BotRecord, player: { id: string; name: string }, finishedAt: number): PracticeRecord {
  return {
    playerId: player.id,
    playerName: player.name,
    config,
    label: botLabel(config),
    finishedAt,
    headline: `${bot.won ? 'Won' : 'Lost'} ${bot.legsFor}-${bot.legsAgainst}, ${avg3(bot.points, bot.darts).toFixed(1)} avg`,
    stats: [],
    metric: bot.won ? 1 : 0,
    lowerIsBetter: false,
    bot,
  };
}
