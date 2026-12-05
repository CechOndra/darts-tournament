import { describe, expect, it } from 'vitest';
import { drawTeams, emptySlots, libraryFromState, seatPlayer, slotsToRoster, uniqueName, type LibraryItem } from './library.ts';
import { buildTournament } from './tournament.ts';
import { DEFAULT_RULES, DEFAULT_STRUCTURE } from './defaults.ts';

const lib: LibraryItem[] = [
  { id: 'a', kind: 'PLAYER', name: 'Anna', nickname: 'Ace', avatarDataUrl: 'data:a', futPhotoDataUrl: 'data:fa' },
  { id: 'b', kind: 'PLAYER', name: 'Ben' },
  { id: 't', kind: 'TEAM', name: 'Bulls', logoDataUrl: 'data:logo' },
];
const build = () =>
  buildTournament({
    id: 'x', name: 'x', createdAt: 0, rules: DEFAULT_RULES,
    structure: { ...DEFAULT_STRUCTURE, playersPerTeam: 2 },
    roster: slotsToRoster([{ teamId: 't', playerIds: ['a', ''] }], lib, []),
  });

describe('library', () => {
  it('seats library entries into a tournament and saves them back without duplicates', () => {
    const state = build();
    const anna = Object.values(state.players).find((p) => p.name === 'Anna')!;
    expect(anna).toMatchObject({ nickname: 'Ace', avatarDataUrl: 'data:a', futPhotoDataUrl: 'data:fa' });
    expect(state.teams[0]).toMatchObject({ name: 'Bulls', logoDataUrl: 'data:logo' });
    const saved = libraryFromState(state, [{ ...lib[0]!, name: 'anna ' }], () => 'new');
    expect(saved.find((i) => i.name === 'Anna')!.id).toBe('a');
    expect(saved.map((i) => i.name).sort()).toEqual(['Anna', 'Bulls']); // placeholders skipped
  });

  it('carries the own-profile flag into the tournament and back', () => {
    const own = lib.map((i) => (i.id === 'a' ? { ...i, ownProfile: true } : i));
    const state = buildTournament({ id: 'y', name: 'y', createdAt: 0, rules: DEFAULT_RULES, structure: DEFAULT_STRUCTURE, roster: slotsToRoster([{ teamId: '', playerIds: ['a'] }], own, []) });
    expect(Object.values(state.players).find((p) => p.name === 'Anna')!.ownProfile).toBe(true);
    expect(libraryFromState(state, lib, () => 'n').find((i) => i.id === 'a')!.ownProfile).toBe(true);
  });

  it('keeps two people with the same name apart', () => {
    expect(uniqueName('Anna', ['anna', 'Anna (2)'])).toBe('Anna (3)');
    const state = build();
    const [first, second] = state.teams[0]!.playerIds;
    state.players[second!] = { ...state.players[first!]!, id: second!, avatarDataUrl: 'data:other' };
    const saved = libraryFromState(state, lib, () => 'n');
    expect(saved.find((i) => i.name === 'Anna')!.avatarDataUrl).toBe('data:a');
    expect(saved.find((i) => i.name === 'Anna (2)')!.avatarDataUrl).toBe('data:other');
  });

  it('keeps a saved photo when the tournament has none', () => {
    const state = build();
    const pid = state.teams[0]!.playerIds[0]!;
    state.players[pid] = { ...state.players[pid]!, futPhotoDataUrl: undefined };
    expect(libraryFromState(state, lib, () => 'n').find((i) => i.id === 'a')!.futPhotoDataUrl).toBe('data:fa');
  });

  it('draws every picked player exactly once, one per team first, and swaps seats', () => {
    const drawn = drawTeams(emptySlots([], 3, 2), ['a', 'b', 'c', 'd']);
    expect(drawn.flatMap((s) => s.playerIds).filter(Boolean).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(drawn.every((s) => s.playerIds[0])).toBe(true);
    const swapped = seatPlayer([{ teamId: '', playerIds: ['a'] }, { teamId: '', playerIds: ['b'] }], 0, 0, 'b');
    expect(swapped.map((s) => s.playerIds[0])).toEqual(['b', 'a']);
  });
});
