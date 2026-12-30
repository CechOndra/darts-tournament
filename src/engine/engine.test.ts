import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, DEFAULT_STRUCTURE } from './defaults.ts';
import { tournamentReducer } from './reducer.ts';
import { isTimestampCell, parseRosterText } from './roster.ts';
import { activePlayoffRounds, bracketSeedOrder, buildSchedule, countBackToBack, roundRobinRounds } from './schedule.ts';
import { describeSlot, queuedMatches, upNextMatch } from './selectors.ts';
import { matchTeams } from './standings.ts';
import { createEmptyState, migrateState, type TournamentState } from './state.ts';
import { buildRoster, buildTournament, makeTournamentId, validateStructure } from './tournament.ts';
import type { StructureSettings, TournamentSetup } from './types.ts';

const structure = (patch: Partial<StructureSettings> = {}): StructureSettings => ({
  ...structuredClone(DEFAULT_STRUCTURE),
  ...patch,
});

const setup = (patch: Partial<TournamentSetup> = {}): TournamentSetup => ({
  id: 'cup-1',
  name: 'Friday Cup',
  createdAt: 1000,
  structure: structure(),
  rules: structuredClone(DEFAULT_RULES),
  roster: [],
  ...patch,
});

const freeze = <T>(o: T): T => {
  Object.freeze(o);
  for (const v of Object.values(o as object)) if (v && typeof v === 'object' && !Object.isFrozen(v)) freeze(v);
  return o;
};

describe('roster CSV import', () => {
  it('parses CSV, skips header and strips Google Forms timestamps', () => {
    const rows = parseRosterText(
      [
        'Timestamp,Team name,Player 1,Player 2',
        '2024/05/01 12:34:56,The Bulls,Anna,Ben',
        '5/1/2024 9:01:02 PM,"Smith, Jones & Co",Carl,',
        '',
        '1.5.2024 12:00:00,Arrows,Dana,Eve',
      ].join('\n'),
    );
    expect(rows).toEqual([
      { teamName: 'The Bulls', playerNames: ['Anna', 'Ben'] },
      { teamName: 'Smith, Jones & Co', playerNames: ['Carl'] },
      { teamName: 'Arrows', playerNames: ['Dana', 'Eve'] },
    ]);
  });

  it('parses TSV pasted from a spreadsheet without header', () => {
    expect(parseRosterText('Bulls\tAnna\tBen\nDarts\tCid\t')).toEqual([
      { teamName: 'Bulls', playerNames: ['Anna', 'Ben'] },
      { teamName: 'Darts', playerNames: ['Cid'] },
    ]);
  });

  it('recognises timestamps but not names', () => {
    expect(isTimestampCell('2024-05-01T12:00:00')).toBe(true);
    expect(isTimestampCell('Team 2024')).toBe(false);
  });
});

describe('round robin', () => {
  it('pairs every team exactly once (even and odd counts)', () => {
    for (const n of [4, 5, 6, 7, 8]) {
      const ids = Array.from({ length: n }, (_, i) => `t${i}`);
      const pairs = roundRobinRounds(ids).flat();
      expect(pairs).toHaveLength((n * (n - 1)) / 2);
      const keys = new Set(pairs.map(([a, b]) => [a, b].sort().join('-')));
      expect(keys.size).toBe(pairs.length);
    }
  });

  it('avoids back-to-back games in a multi-group schedule', () => {
    const { teams } = buildRoster(structure({ teamCount: 8, groupCount: 2 }), []);
    const matches = buildSchedule(structure({ teamCount: 8, groupCount: 2, mode: 'GROUPS_ONLY' }), teams);
    expect(matches).toHaveLength(12);
    expect(countBackToBack(matches)).toBe(0);
  });
});

describe('playoff bracket', () => {
  it('uses standard seed order', () => {
    expect(bracketSeedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(bracketSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it('crosses groups in the semifinals and adds a 3rd place match before the final', () => {
    const s = structure({ playoff: { ...DEFAULT_STRUCTURE.playoff, bracketSize: 4, thirdPlaceMatch: true } });
    const state = buildTournament(setup({ structure: s }));
    const playoffs = state.matches.filter((m) => m.stage === 'PLAYOFF');
    expect(playoffs.map((m) => m.playoffRound)).toEqual(['SF', 'SF', 'THIRD_PLACE', 'FINAL']);
    expect(describeSlot(state, playoffs[0]!.home)).toBe('Group A 1st');
    expect(describeSlot(state, playoffs[0]!.away)).toBe('Group B 2nd');
    expect(playoffs[3]!.format).toBe('BO5');
    expect(describeSlot(state, playoffs[3]!.home)).toMatch(/^Winner M\d+$/);
  });

  it('gives byes to top seeds in playoffs-only mode', () => {
    const state = buildTournament(setup({ structure: structure({ mode: 'PLAYOFFS_ONLY', teamCount: 6 }) }));
    const rounds = state.matches.map((m) => m.playoffRound);
    expect(rounds).toEqual(['QF', 'QF', 'SF', 'SF', 'FINAL']);
    const firstSemi = state.matches[2]!;
    expect(firstSemi.home).toEqual({ kind: 'TEAM', teamId: 'team_01' });
  });
});

describe('qualification round and "who is not last"', () => {
  const cup = (teamCount: number, groupCount: number, bracketSize: number, playoff: Partial<StructureSettings['playoff']> = {}) =>
    structure({ teamCount, groupCount, playoff: { ...structuredClone(DEFAULT_STRUCTURE.playoff), bracketSize, thirdPlaceMatch: true, ...playoff } });
  const playoffsOf = (s: StructureSettings) => {
    const state = buildTournament(setup({ structure: s }));
    return state.matches.filter((m) => m.stage === 'PLAYOFF').map((m) => `${m.playoffRound} ${describeSlot(state, m.home)} - ${describeSlot(state, m.away)}`);
  };

  it('lets the best teams skip the qualification round', () => {
    expect(playoffsOf(cup(6, 1, 6))).toEqual([
      'QUALIFIER 4th Place - 5th Place',
      'QUALIFIER 3rd Place - 6th Place',
      'SF 1st Place - Winner M16',
      'SF 2nd Place - Winner M17',
      'THIRD_PLACE Loser M18 - Loser M19',
      'FINAL Winner M18 - Winner M19',
    ]);
    const nine = buildTournament(setup({ structure: cup(9, 1, 9) })).matches.filter((m) => m.stage === 'PLAYOFF');
    expect(nine.map((m) => m.playoffRound)).toEqual(['QUALIFIER', 'QF', 'QF', 'QF', 'QF', 'SF', 'SF', 'THIRD_PLACE', 'FINAL']);
    expect(nine[0]).toMatchObject({ home: { rank: 8 }, away: { rank: 9 }, format: 'BO1' });
    expect(nine[1]).toMatchObject({ home: { rank: 1 }, away: { kind: 'MATCH_WINNER', matchId: nine[0]!.id } });
  });

  it('plays "who is not last" when the admin chose to', () => {
    const rounds = (notLastMatch: StructureSettings['playoff']['notLastMatch'], thirdPlaceMatch = true) =>
      playoffsOf(cup(6, 1, 4, { notLastMatch, thirdPlaceMatch })).map((m) => m.split(' ')[0]);
    expect(rounds('START')).toEqual(['NOT_LAST', 'SF', 'SF', 'THIRD_PLACE', 'FINAL']);
    expect(rounds('BEFORE_THIRD')).toEqual(['SF', 'SF', 'NOT_LAST', 'THIRD_PLACE', 'FINAL']);
    expect(rounds('BEFORE_FINAL')).toEqual(['SF', 'SF', 'THIRD_PLACE', 'NOT_LAST', 'FINAL']);
    expect(rounds('BEFORE_THIRD', false)).toEqual(['SF', 'SF', 'NOT_LAST', 'FINAL']);
    expect(playoffsOf(cup(6, 1, 4, { notLastMatch: 'START' }))[0]).toBe('NOT_LAST 5th Place - 6th Place');
    expect(playoffsOf(cup(9, 2, 7, { notLastMatch: 'START' }))[0]).toBe('NOT_LAST Group B 4th - Group A 5th');
  });

  it('plays through for 6 to 9 teams, and every team gets its group matches plus one', () => {
    for (const teams of [6, 7, 8, 9]) for (const groups of [1, 2]) for (const everyone of [true, false]) {
      const s = cup(teams, groups, everyone ? teams : teams - 2, everyone ? {} : { notLastMatch: 'BEFORE_THIRD' });
      let state = buildTournament(setup({ structure: s }));
      const played: string[] = [];
      // Only who meets whom matters, so the winners are set without throwing a dart.
      state.queue.forEach((id, i) => {
        const { home, away } = matchTeams(state, state.matches.find((m) => m.id === id)!);
        expect(home && away && home !== away).toBe(true);
        played.push(home!, away!);
        state = { ...state, matches: state.matches.map((m) => (m.id === id ? { ...m, status: 'COMPLETED', winnerTeamId: i % 3 ? home : away } : m)) };
      });
      for (const t of state.teams) {
        const groupMatches = state.teams.filter((o) => o.groupIndex === t.groupIndex).length - 1;
        expect(played.filter((id) => id === t.id).length).toBeGreaterThan(groupMatches);
      }
    }
  });

  it('refuses "who is not last" without two teams left out', () => {
    expect(validateStructure(cup(6, 1, 4, { notLastMatch: 'START' }))).toEqual([]);
    expect(validateStructure(cup(6, 1, 5, { notLastMatch: 'START' }))).toHaveLength(1);
    expect(validateStructure(cup(7, 2, 7))).toEqual([]);
    expect(validateStructure(cup(6, 1, 8))).toHaveLength(1);
  });

  it('offers a format only for rounds that exist', () => {
    expect(activePlayoffRounds(cup(6, 1, 6))).toEqual(['QUALIFIER', 'SF', 'THIRD_PLACE', 'FINAL']);
    expect(activePlayoffRounds(cup(8, 2, 8))).toEqual(['QF', 'SF', 'THIRD_PLACE', 'FINAL']);
    expect(activePlayoffRounds(cup(6, 1, 4, { notLastMatch: 'START' }))).toEqual(['SF', 'NOT_LAST', 'THIRD_PLACE', 'FINAL']);
    expect(activePlayoffRounds(structure({ mode: 'PLAYOFFS_ONLY', teamCount: 6 }))).toEqual(['QF', 'SF', 'FINAL']);
    expect(activePlayoffRounds(structure({ mode: 'GROUPS_ONLY' }))).toEqual([]);
  });

  it('adds the new formats to tournaments saved before them and keeps the chosen ones', () => {
    const old = buildTournament(setup());
    const { QUALIFIER: _q, NOT_LAST: _n, ...formats } = { ...old.settings.structure.playoff.formats, SF: 'BO7' as const };
    old.settings.structure.playoff.formats = formats as StructureSettings['playoff']['formats'];
    const s = migrateState(old);
    expect(s.settings.structure.playoff.formats).toMatchObject({ QUALIFIER: 'BO1', NOT_LAST: 'BO1', SF: 'BO7' });
    expect(migrateState(s)).toBe(s);
  });
});

describe('validateStructure', () => {
  it('flags impossible configurations', () => {
    expect(validateStructure(structure())).toEqual([]);
    expect(validateStructure(structure({ teamCount: 3 }))).not.toEqual([]);
    expect(validateStructure(structure({ teamCount: 6, groupCount: 4 }))).not.toEqual([]);
    expect(validateStructure(structure({ mode: 'PLAYOFFS_ONLY', teamCount: 12 }))).not.toEqual([]);
    expect(validateStructure(structure({ teamCount: 4, groupCount: 2, playoff: { ...DEFAULT_STRUCTURE.playoff, bracketSize: 8 } }))).not.toEqual([]);
  });
});

describe('buildTournament', () => {
  it('creates immutable ids, placeholders and a full queue', () => {
    const state = buildTournament(setup({ roster: [{ teamName: 'Bulls', playerNames: ['Anna', ''] }] }));
    expect(state.teams).toHaveLength(8);
    expect(state.teams[0]).toMatchObject({ id: 'team_01', name: 'Bulls', isPlaceholderName: false });
    expect(state.teams[1]).toMatchObject({ id: 'team_02', name: 'Team B', isPlaceholderName: true });
    expect(state.players.player_01a).toMatchObject({ name: 'Anna', isPlaceholderName: false });
    expect(state.players.player_01b).toMatchObject({ name: 'Player 2', isPlaceholderName: true });
    expect(state.queue).toHaveLength(state.matches.length);
    expect(state.matches[0]!.id).toBe('match_01');
  });

  it('makes valid tournament ids', () => {
    expect(makeTournamentId('Pátek Šipky Cup!', 'AB12cd')).toBe('patek-sipky-cup-ab12cd');
    expect(makeTournamentId('***', 'x1')).toBe('tournament-x1');
  });
});

describe('tournamentReducer', () => {
  const base = (): TournamentState => freeze(buildTournament(setup()));

  it('renames by id and reverts blank names to placeholders', () => {
    let s = tournamentReducer(base(), { type: 'RENAME_TEAM', teamId: 'team_02', name: '  Arrows  ' });
    expect(s.teams[1]).toMatchObject({ name: 'Arrows', isPlaceholderName: false });
    s = tournamentReducer(s, { type: 'RENAME_TEAM', teamId: 'team_02', name: '' });
    expect(s.teams[1]).toMatchObject({ name: 'Team B', isPlaceholderName: true });
    s = tournamentReducer(s, { type: 'RENAME_PLAYER', playerId: 'player_03b', name: 'Zed' });
    expect(s.players.player_03b!.name).toBe('Zed');
  });

  it('stores compressed avatars on players', () => {
    const s = tournamentReducer(base(), { type: 'SET_PLAYER_AVATAR', playerId: 'player_01a', avatarDataUrl: 'data:image/webp;base64,AAA' });
    expect(s.players.player_01a!.avatarDataUrl).toContain('webp');
  });

  it('sets, clears and keeps nicknames across restructure', () => {
    let s = tournamentReducer(base(), { type: 'SET_PLAYER_NICKNAME', playerId: 'player_01a', nickname: '  The  Power ' });
    expect(s.players.player_01a!.nickname).toBe('The Power');
    s = tournamentReducer(s, { type: 'RESTRUCTURE', structure: structure({ teamCount: 6, groupCount: 1, mode: 'GROUPS_ONLY' }) });
    expect(s.players.player_01a!.nickname).toBe('The Power');
    s = tournamentReducer(s, { type: 'SET_PLAYER_NICKNAME', playerId: 'player_01a', nickname: '' });
    expect(s.players.player_01a!.nickname).toBeUndefined();
  });

  it('reorders the queue and sets the next match', () => {
    const s0 = base();
    const target = s0.queue[3]!;
    const s1 = tournamentReducer(s0, { type: 'SET_NEXT_MATCH', matchId: target });
    expect(upNextMatch(s1)?.id).toBe(target);
    const s2 = tournamentReducer(s1, { type: 'MOVE_IN_QUEUE', matchId: target, delta: 1 });
    expect(s2.queue[1]).toBe(target);
    expect(queuedMatches(s2)).toHaveLength(s0.matches.length);
  });

  it('updates formats only for unplayed matches of that round', () => {
    const s = tournamentReducer(base(), { type: 'SET_PLAYOFF_FORMAT', round: 'FINAL', format: 'BO7' });
    expect(s.matches.find((m) => m.playoffRound === 'FINAL')!.format).toBe('BO7');
    expect(s.settings.structure.playoff.formats.FINAL).toBe('BO7');
    const g = tournamentReducer(s, { type: 'SET_GROUP_FORMAT', format: 'BO3' });
    expect(g.matches.filter((m) => m.stage === 'GROUP').every((m) => m.format === 'BO3')).toBe(true);
  });

  it('merges nested special rules', () => {
    const s = tournamentReducer(base(), { type: 'UPDATE_RULES', patch: { specialRules: { doubleCheckoutBonus: { enabled: true } } } });
    expect(s.settings.rules.specialRules.doubleCheckoutBonus).toEqual({ enabled: true, points: 1 });
  });

  it('restructures while keeping names and photos', () => {
    let s = tournamentReducer(base(), { type: 'RENAME_TEAM', teamId: 'team_01', name: 'Bulls' });
    s = tournamentReducer(s, { type: 'SET_PLAYER_AVATAR', playerId: 'player_01a', avatarDataUrl: 'data:x' });
    const r = tournamentReducer(s, { type: 'RESTRUCTURE', structure: structure({ teamCount: 6, groupCount: 1, mode: 'GROUPS_ONLY' }) });
    expect(r.teams).toHaveLength(6);
    expect(r.teams[0]!.name).toBe('Bulls');
    expect(r.players.player_01a!.avatarDataUrl).toBe('data:x');
    expect(r.matches).toHaveLength(15);
  });

  it('adds and removes scheduled breaks, and only raises pin version', () => {
    let s = tournamentReducer(base(), { type: 'ADD_BREAK', id: 'b1', afterMatchId: 'match_06', name: 'Pizza', durationMinutes: 20 });
    expect(s.breaks).toHaveLength(1);
    s = tournamentReducer(s, { type: 'REMOVE_BREAK', breakId: 'b1' });
    expect(s.breaks).toHaveLength(0);
    s = tournamentReducer(s, { type: 'SET_PIN_VERSION', pinVersion: 3 });
    expect(tournamentReducer(s, { type: 'SET_PIN_VERSION', pinVersion: 2 }).security.pinVersion).toBe(3);
  });

  it('rejects backups with an unknown schema version and resets', () => {
    expect(() =>
      tournamentReducer(createEmptyState(), { type: 'REPLACE_STATE', state: { ...createEmptyState(), schemaVersion: 999 } }),
    ).toThrow();
    expect(tournamentReducer(base(), { type: 'RESET_STATE' })).toEqual(createEmptyState());
  });
});
