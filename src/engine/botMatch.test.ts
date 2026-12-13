import { describe, expect, it } from 'vitest';
import { BOT_LEVELS, type BotConfig } from './bot.ts';
import { botMatchRecord, botMatchState, botTeamId } from './botMatch.ts';
import { summarize } from './history.ts';
import { computeMatchView } from './match.ts';
import { tournamentReducer } from './reducer.ts';
import type { TournamentState } from './state.ts';

const player = { id: 'lib-ann', kind: 'PLAYER' as const, name: 'Ann' };
const cfg: BotConfig = { kind: 'BOT', level: 3, skill: BOT_LEVELS[3]!.skill, startingScore: 301, mode: 'DOUBLE_OUT', firstTo: 2, botStarts: false };

/** Plays until the match is over: Ann finishes every leg in 6 darts, the bot always misses. */
function play(state: TournamentState): TournamentState {
  let s = tournamentReducer(state, { type: 'START_MATCH', matchId: state.matches[0]!.id, at: 1 });
  let v = computeMatchView(s);
  if (v && !v.setup?.firstTeam) s = tournamentReducer(s, { type: 'SET_LEG_START', legIndex: 0, firstTeam: 'home', resolvedBy: 'COIN_TOSS' });
  s = tournamentReducer(s, { type: 'BEGIN_PLAY' });
  const bot = botTeamId(s);
  for (let n = 0; n < 500; n++) {
    v = computeMatchView(s);
    if (!v || v.live.phase === 'POST_MATCH') break;
    if (v.live.awaitingNextLeg != null) {
      s = tournamentReducer(s, { type: 'NEXT_LEG' });
      continue;
    }
    const t = v.turn!;
    // Ann: 301 = T20 T20 T20 | T20 T7 D20 (a 6-dart leg). Bot: always a miss.
    const left = t.remaining;
    const dart = t.teamId === bot ? { segment: 0, multiplier: 0 as const } : left === 40 ? { segment: 20, multiplier: 2 as const } : left === 61 ? { segment: 7, multiplier: 3 as const } : { segment: 20, multiplier: 3 as const };
    s = tournamentReducer(s, { type: 'THROW_DART', id: `d${n}`, segment: dart.segment, multiplier: dart.multiplier, at: 10 + n });
  }
  return s;
}

describe('bot match on the scorer and stage', () => {
  it('is a one-off match: you on the left, the bot on the right, and the Practice choice decides who starts', () => {
    const s = botMatchState({ id: 'm1', createdAt: 1, config: cfg, player });
    expect(s.meta).toMatchObject({ kind: 'MATCH', bot: { botTeam: 1, playerId: 'lib-ann' } });
    expect(s.settings.rules).toMatchObject({ startingScore: 301, checkoutMode: 'DOUBLE_OUT' });
    expect(s.matches[0]!.format).toBe('BO3');
    expect(botMatchState({ id: 'm3', createdAt: 1, config: { ...cfg, tossed: true }, player }).settings.rules.firstThrowRule).toBe('VIRTUAL_COIN_TOSS');
    const starter = (c: BotConfig) => {
      const st = botMatchState({ id: 'm2', createdAt: 1, config: c, player });
      const started = tournamentReducer(st, { type: 'START_MATCH', matchId: st.matches[0]!.id, at: 1 });
      const v = computeMatchView(started)!;
      expect(v.teamIds.home).toBe(st.teams[0]!.id); // Ann is home (left) either way
      return v.setup?.firstTeam ? v.teamIds[v.setup.firstTeam] : null;
    };
    expect(starter(cfg)).toBe('team_01');
    expect(starter({ ...cfg, botStarts: true, firstTo: 7, startingScore: 701 })).toBe('team_02');
    expect(starter({ ...cfg, tossed: true })).toBeNull(); // the coin toss runs on the scorer
  });

  it('turns the finished match into a practice record and stays out of the match history', () => {
    const over = play(botMatchState({ id: 'm1', createdAt: 1, config: cfg, player }));
    expect(over.live?.phase).toBe('POST_MATCH');
    expect(botMatchRecord(over)).not.toBeNull();
    const s = tournamentReducer(over, { type: 'CONTINUE_TO_NEXT' });
    expect(s.matches[0]!.status).toBe('COMPLETED');
    expect(botMatchRecord(s)).toEqual({ level: 3, mode: 'DOUBLE_OUT', won: true, legsFor: 2, legsAgainst: 0, points: 602, darts: 12, atFinish: 2, finishes: 2, botPoints: 0, botDarts: 9 }); // the bot starts leg 2
    expect(summarize(s)).toEqual([]);
    expect(botMatchRecord(botMatchState({ id: 'm1', createdAt: 1, config: cfg, player }))).toBeNull();
  });

  it('plays first to 7 (BO13)', () => {
    const s = play(botMatchState({ id: 'm4', createdAt: 1, config: { ...cfg, firstTo: 7 }, player }));
    expect(botMatchRecord(s)).toMatchObject({ legsFor: 7, legsAgainst: 0 });
  });
});

describe('collecting finished bot matches from any admin device', () => {
  it('saves each result once under the match id, deletes it unless it is live, and leaves unfinished ones alone', async () => {
    const { syncBotMatches } = await import('../services/botMatches.ts');
    const done = play(botMatchState({ id: 'botmatch-aa', createdAt: 1, config: cfg, player }));
    const live = play(botMatchState({ id: 'botmatch-bb', createdAt: 1, config: cfg, player }));
    const running = botMatchState({ id: 'botmatch-cc', createdAt: 1, config: cfg, player });
    const states: Record<string, TournamentState> = { 'botmatch-aa': done, 'botmatch-bb': live, 'botmatch-cc': running };
    const library = new Map<string, unknown>();
    const deleted: string[] = [];
    const api = {
      listTournaments: async () => [...Object.keys(states), 'match-other'].map((id) => ({ id, name: id, archived: false, createdAt: 1, updatedAt: 2 })),
      getActiveTournamentId: async () => 'botmatch-bb',
      getTournamentState: async (id: string) => states[id] ?? null,
      saveLibrary: async (_t: string, items: { id: string }[]) => items.forEach((i) => library.set(i.id, i)),
      deleteTournament: async (_t: string, id: string) => {
        deleted.push(id);
        delete states[id];
      },
    } as unknown as Parameters<typeof syncBotMatches>[0];
    const first = await syncBotMatches(api, 'token');
    expect(first.map((i) => i.id).sort()).toEqual(['practice-botmatch-aa', 'practice-botmatch-bb']);
    expect(first[0]!.practice).toMatchObject({ playerId: 'lib-ann', bot: { won: true, legsFor: 2 } });
    expect(deleted).toEqual(['botmatch-aa']); // the live one stays on the stage
    await syncBotMatches(api, 'token'); // the live one again: same id, nothing new
    expect([...library.keys()].sort()).toEqual(['practice-botmatch-aa', 'practice-botmatch-bb']);
    expect(states['botmatch-cc']).toBeDefined();
  });
});
