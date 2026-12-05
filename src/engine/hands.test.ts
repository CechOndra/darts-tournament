import { describe, expect, it } from 'vitest';
import { handOf } from './cardPool.ts';
import { draftOffer, handProblem, pickableCards, teamsToChoose } from './hands.ts';
import { MATCH_RULES, oneOffSetup, rematchState } from './oneOff.ts';
import { tournamentReducer } from './reducer.ts';
import { buildTournament } from './tournament.ts';
import type { HandSetup } from './types.ts';

const library = ['a', 'b'].map((id) => ({ id, kind: 'PLAYER' as const, name: id.toUpperCase() }));
const make = (hand?: HandSetup, id = 'm') =>
  buildTournament(oneOffSetup({ id, createdAt: 1, sides: [{ teamId: '', playerIds: ['a'] }, { teamId: '', playerIds: ['b'] }], library, format: 'BO1', rules: MATCH_RULES, ranked: true, hand }));
const sizes = (s: ReturnType<typeof make>) => s.teams.map((t) => handOf(s.cards, t.id).length);

describe('cards in one-off matches', () => {
  it('has none by default and deals random hands, also on a rematch', () => {
    expect(make().settings.cards.mode).toBe('OFF');
    const s = make({ method: 'RANDOM', count: 3, hidden: true });
    expect(sizes(s)).toEqual([3, 3]);
    expect(sizes(rematchState(s, 'again', 2))).toEqual([3, 3]);
    expect(teamsToChoose(s)).toEqual([]);
    expect(pickableCards(s.settings.cards)).not.toContain('TEAMMATE_SWAP');
  });

  it('drafts only what was offered, once', () => {
    let s = make({ method: 'DRAFT', offer: 5, keep: 2, hidden: true });
    const [first, second] = teamsToChoose(s) as [string, string];
    const offer = draftOffer(s, first);
    expect(offer).toHaveLength(5);
    expect(draftOffer(s, first)).toEqual(offer);
    expect(handProblem(s, first, offer.slice(0, 1))).toBe('Keep exactly 2.');
    const notOffered = pickableCards(s.settings.cards).find((c) => !offer.includes(c))!;
    expect(handProblem(s, first, [offer[0]!, notOffered])).toBe('Pick from the offered cards.');
    s = tournamentReducer(s, { type: 'SET_HAND', teamId: first, picks: offer.slice(0, 2) });
    expect(handOf(s.cards, first).map((c) => c.cardTypeId)).toEqual(offer.slice(0, 2));
    expect(teamsToChoose(s)).toEqual([second]);
    expect(tournamentReducer(s, { type: 'SET_HAND', teamId: first, picks: offer.slice(2, 4) })).toBe(s);
    expect(teamsToChoose(rematchState(s, 'again', 2))).toHaveLength(2);
  });

  it('holds picked hands to the energy or rarity limit', () => {
    const energy = make({ method: 'PICK', energy: 4, hidden: false });
    const team = energy.teams[0]!.id;
    expect(handProblem(energy, team, ['EXTRA_DART', 'SHOT_CLOCK'])).toBeNull();
    expect(handProblem(energy, team, ['EXTRA_DART', 'STEAL_DART'])).toMatch(/energy/);
    const rarity = make({ method: 'PICK', perRarity: { LEGENDARY: 1, RARE: 0, UNCOMMON: 0, COMMON: 2 }, hidden: false });
    expect(handProblem(rarity, team, ['EXTRA_DART', 'SHOT_CLOCK', 'SHOT_CLOCK'])).toBeNull();
    expect(handProblem(rarity, team, ['EXTRA_DART', 'STEAL_DART'])).toMatch(/legendary/);
    const picked = tournamentReducer(rarity, { type: 'SET_HAND', teamId: team, picks: ['SHOT_CLOCK', 'SHOT_CLOCK'] });
    expect(sizes(picked)).toEqual([2, 0]);
  });
});
