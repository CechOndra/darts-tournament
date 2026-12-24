import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, DEFAULT_STRUCTURE } from '../engine/defaults.ts';
import { createEmptyState, type TournamentState } from '../engine/state.ts';
import { buildTournament } from '../engine/tournament.ts';
import { freeName } from './clipFolder.ts';
import { cleanName, clipName, eventFolder, matchFolder } from './clipNames.ts';

const at = new Date(2026, 11, 24, 20, 4, 7).getTime();
const info = { player: 'Eva', score: '76 checkout on D8', opponent: 'Tom', opponentScore: '40 left', leg: 'Leg 1' };

describe('clip names', () => {
  it('names a clip by time, player and score', () => {
    expect(clipName({ at, title: 'Tom · 140' })).toBe('20-04-07 Tom - 140');
    expect(clipName({ at, title: 'Eva · Checkout', info })).toBe('20-04-07 Eva - Checkout 76');
    expect(clipName({ at, title: 'Eva · Checkout' })).toBe('20-04-07 Eva - Checkout');
    expect(clipName({ at, title: 'Highlight', info })).toBe('20-04-07 Highlight');
  });
  it('leaves out what Windows does not accept', () => {
    expect(cleanName(' A/B: "C"? <D>|* ')).toBe('A B C D');
    expect(cleanName('Cup...')).toBe('Cup');
    expect(cleanName('Klára & Jiří')).toBe('Klára & Jiří');
    expect([...cleanName('🎯'.repeat(200))]).toHaveLength(80);
  });
  it('has a folder per event, and one per match only in a tournament', () => {
    const named = (name: string, kind?: 'FFA'): TournamentState => ({ ...createEmptyState(), meta: { id: 't', name, createdAt: 1, kind } });
    expect(eventFolder(named('Xmas: Cup'), at)).toBe('2026-12-24 Xmas Cup');
    expect(eventFolder(named(''), at)).toBe('2026-12-24 Darts');
    expect(matchFolder(named('Ann, Bob', 'FFA'), 'Free-for-all')).toBeNull();
    const cup = buildTournament({ id: 't', name: 'Cup', createdAt: 1, cards: { mode: 'OFF' }, roster: [], rules: DEFAULT_RULES,
      structure: { ...DEFAULT_STRUCTURE, teamCount: 4, playersPerTeam: 1, mode: 'PLAYOFFS_ONLY' } });
    const semi = cup.matches.find((m) => m.playoffRound === 'SF')!;
    expect(matchFolder(cup, semi.id)).toMatch(/^Semi-?final.* - .+ vs .+$/i);
    expect(matchFolder(cup, 'Practice')).toBeNull();
  });
  it('adds a number to a name that is taken', async () => {
    const taken = new Set(['Match highlights.webm', 'Match highlights (2).webm', 'Cup']);
    const get = async (name: string) => { if (!taken.has(name)) throw Object.assign(Error(), { name: 'NotFoundError' }); };
    const dir = { getFileHandle: get, getDirectoryHandle: get } as unknown as FileSystemDirectoryHandle;
    expect(await freeName(dir, 'Match highlights', '.webm')).toBe('Match highlights (3).webm');
    expect(await freeName(dir, 'Cup')).toBe('Cup (2)');
    expect(await freeName(dir, 'New')).toBe('New');
  });
});
