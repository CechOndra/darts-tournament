/**
 * Cards in one-off matches: dealt at random, picked up to a limit, or drafted from an offer.
 * Random hands use the normal starting-hand deal; picked and drafted ones arrive with SET_HAND.
 */
import { CARD_TYPES, type CardRarity, type CardTypeId } from './cardCatalog.ts';
import { cardCost, defaultCardConfigs, printedCopies, rarityIn } from './cardConfig.ts';
import { hashString, seededRandom } from './cardPool.ts';
import { DEFAULT_CARDS } from './defaults.ts';
import type { TournamentState } from './state.ts';
import type { CardSettings, HandSetup } from './types.ts';

export function matchCardSettings(hand: HandSetup | undefined, perSide: number): CardSettings {
  const base = structuredClone(DEFAULT_CARDS);
  if (!hand) return { ...base, mode: 'OFF' };
  const config = defaultCardConfigs();
  // A tiebreaker point means nothing in a single match, and a swap needs a teammate.
  config.SHOWBOAT_DOUBLE.enabled = false;
  if (perSide < 2) config.TEAMMATE_SWAP.enabled = false;
  const dealt = hand.method === 'RANDOM' ? hand.count : 0;
  return {
    ...base,
    config,
    hand,
    mode: 'ALL_STAGES',
    startingHandSize: dealt,
    // The hand is the whole supply: no draws, no discards, no play limit beyond one card per visit.
    maxHandSize: 99,
    loserSpinsPerMatch: 0,
    winnerSpinsPerMatch: 0,
    limitMode: 'NONE',
    poolStructure: 'SHARED_POOL',
    // Picked and drafted cards are printed on demand, so both sides may take the same one.
    supplyMode: hand.method === 'RANDOM' ? 'FINITE_PHYSICAL_POOL' : 'FIXED_PROBABILITIES',
  };
}

export const pickableCards = (settings: CardSettings): CardTypeId[] => CARD_TYPES.map((c) => c.id).filter((id) => printedCopies(settings, id) > 0);

/** The cards a team may draft from. Seeded, so every device offers the same ones. */
export function draftOffer(state: TournamentState, teamId: string): CardTypeId[] {
  const hand = state.settings.cards.hand;
  if (hand?.method !== 'DRAFT') return [];
  const deck = pickableCards(state.settings.cards).flatMap((id) => Array<CardTypeId>(printedCopies(state.settings.cards, id)).fill(id));
  const rand = seededRandom(hashString(`${state.meta?.id}|${teamId}`));
  return Array.from({ length: Math.min(hand.offer, deck.length) }, () => deck.splice(Math.floor(rand() * deck.length), 1)[0]!);
}

const countOf = <T>(items: T[], item: T) => items.filter((i) => i === item).length;

/** Why this hand is not allowed (null = fine). */
export function handProblem(state: TournamentState, teamId: string, picks: CardTypeId[]): string | null {
  const settings = state.settings.cards;
  const hand = settings.hand;
  if (!hand || hand.method === 'RANDOM') return 'Hands are dealt automatically.';
  const allowed = pickableCards(settings);
  if (!picks.every((p) => allowed.includes(p))) return 'That card is not in this match.';
  if (hand.method === 'DRAFT') {
    const offer = draftOffer(state, teamId);
    if (!picks.every((p) => countOf(picks, p) <= countOf(offer, p))) return 'Pick from the offered cards.';
    const keep = Math.min(hand.keep, offer.length);
    return picks.length === keep ? null : `Keep exactly ${keep}.`;
  }
  if ('energy' in hand) {
    const spent = picks.reduce((n, p) => n + cardCost(settings, p), 0);
    return spent <= hand.energy ? null : `Over the energy limit (${spent} of ${hand.energy}).`;
  }
  const over = (Object.keys(hand.perRarity) as CardRarity[]).find((r) => picks.filter((p) => rarityIn(settings, p) === r).length > hand.perRarity[r]);
  return over ? `Too many ${over.toLowerCase()} cards.` : null;
}

/** Teams still to choose before the first dart. */
export function teamsToChoose(state: TournamentState): string[] {
  const hand = state.settings.cards.hand;
  if (!hand || hand.method === 'RANDOM' || state.throws.length) return [];
  return state.teams.map((t) => t.id).filter((id) => !state.cards.chosen?.includes(id));
}
