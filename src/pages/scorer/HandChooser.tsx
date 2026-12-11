import { Check, Eye, Minus } from 'lucide-react';
import { useState } from 'react';
import { PowerCard } from '../../components/cards/PowerCard.tsx';
import { Button } from '../../components/ui.tsx';
import { CARD_BY_ID, RARITY_LABEL, type CardRarity, type CardTypeId } from '../../engine/cardCatalog.ts';
import { cardCost, rarityIn } from '../../engine/cardConfig.ts';
import { draftOffer, handProblem, pickableCards } from '../../engine/hands.ts';
import { teamName } from '../../engine/selectors.ts';
import { isRemote } from '../../engine/oneOff.ts';
import type { TournamentState } from '../../engine/state.ts';
import { useDispatch } from '../../hooks/TransportProvider.tsx';

/** Draft or pick a hand on the tablet, one side at a time, before the match starts. */
export function HandChooser({ state, teamId }: { state: TournamentState; teamId: string }) {
  const dispatch = useDispatch();
  const settings = state.settings.cards;
  const hand = settings.hand!;
  const drafting = hand.method === 'DRAFT';
  // Remote: the phone is the side's own, nobody else is looking.
  const [shown, setShown] = useState(!hand.hidden || isRemote(state));
  // Draft: positions in the offer (it can hold the same card twice). Pick: card ids, repeats allowed.
  const [slots, setSlots] = useState<number[]>([]);
  const [picked, setPicked] = useState<CardTypeId[]>([]);
  const offer = drafting ? draftOffer(state, teamId) : pickableCards(settings);
  const picks = drafting ? slots.map((i) => offer[i]!) : picked;
  const problem = handProblem(state, teamId, picks);
  const name = teamName(state, teamId);

  if (!shown) {
    return (
      <section className="surface col-span-2 flex flex-col items-center justify-center gap-6 p-4 text-center">
        <p className="font-display text-4xl font-bold uppercase">{name}</p>
        <p className="text-text-muted">Your turn to {drafting ? 'draft' : 'pick'}. The other side should look away.</p>
        <Button size="lg" variant="primary" icon={Eye} className="min-h-28 w-full max-w-md text-2xl" onClick={() => setShown(true)}>
          Show my cards
        </Button>
      </section>
    );
  }

  const rules = !drafting && hand.method === 'PICK';
  const limit =
    hand.method === 'DRAFT'
      ? `Keep ${Math.min(hand.keep, offer.length)} of ${offer.length} · chosen ${picks.length}`
      : rules && 'energy' in hand
        ? `Energy ${picks.reduce((n, p) => n + cardCost(settings, p), 0)} of ${hand.energy}`
        : hand.method === 'PICK' && 'perRarity' in hand
          ? (Object.keys(hand.perRarity) as CardRarity[]).map((r) => `${RARITY_LABEL[r]} ${picks.filter((p) => rarityIn(settings, p) === r).length}/${hand.perRarity[r]}`).join(' · ')
          : '';

  const tap = (id: CardTypeId, index: number) => {
    if (drafting) setSlots(slots.includes(index) ? slots.filter((i) => i !== index) : picks.length < hand.keep ? [...slots, index] : slots);
    else if (!handProblem(state, teamId, [...picked, id])) setPicked([...picked, id]);
  };

  return (
    <section className="surface col-span-2 flex min-h-0 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-2xl font-bold uppercase">{name}</p>
          <p className="text-sm text-text-muted" role="status">{limit}</p>
        </div>
        <Button
          size="lg"
          variant="primary"
          icon={Check}
          disabled={!!problem}
          onClick={() => void dispatch({ type: 'SET_HAND', teamId, picks }, { persist: 'immediate' })}
        >
          Confirm hand
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-wrap content-start justify-center gap-3 overflow-y-auto">
        {offer.map((id, index) => {
          const count = drafting ? (slots.includes(index) ? 1 : 0) : picked.filter((p) => p === id).length;
          const blocked = !drafting && !!handProblem(state, teamId, [...picked, id]);
          return (
            <div key={index} className="flex flex-col items-center gap-1">
              <button
                type="button"
                aria-pressed={count > 0}
                aria-label={`${CARD_BY_ID[id].name}${count ? `, chosen ${count}` : ''}`}
                disabled={blocked && !count}
                onClick={() => tap(id, index)}
                className={`rounded-xl border-4 p-1 transition disabled:opacity-35 ${count ? 'border-accent-gold' : 'border-transparent'}`}
              >
                <PowerCard id={id} size={drafting ? 'md' : 'sm'} />
              </button>
              {!drafting && (
                <div className="flex items-center gap-2 text-sm">
                  {'energy' in hand && <span className="text-text-muted">{cardCost(settings, id)} energy</span>}
                  {count > 0 && (
                    <>
                      <span className="font-bold text-accent-gold">x{count}</span>
                      <Button size="sm" icon={Minus} aria-label={`Remove one ${CARD_BY_ID[id].name}`} onClick={() => setPicked(picked.filter((_, i) => i !== picked.lastIndexOf(id)))} />
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
