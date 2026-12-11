import { Eye, EyeOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CARD_BY_ID } from '../../engine/cardCatalog.ts';
import { cardCost } from '../../engine/cardConfig.ts';
import { handOf } from '../../engine/cardPool.ts';
import { checkPlay, energyStatus } from '../../engine/cards.ts';
import type { MatchView } from '../../engine/match.ts';
import { teamName } from '../../engine/selectors.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { CardInstance, Parity, Side } from '../../engine/types.ts';
import { useTransportContext } from '../../hooks/TransportProvider.tsx';
import { playCard } from '../../services/cardOps.ts';
import { useRarityOf } from '../../hooks/useCardLook.ts';
import { Button, Modal } from '../ui.tsx';
import { isRemote } from '../../engine/oneOff.ts';
import { useMayScore } from '../../pages/scorer/RemoteSeat.tsx';
import { CardIcon, RARITY_VAR } from './PowerCard.tsx';

/** Scorer: tactile buttons for the cards each team in the match holds (enabled only when legal). */
export function CardHands({ state, view, only }: { state: TournamentState; view: MatchView; only?: 'PRE_MATCH' }) {
  const { transport } = useTransportContext();
  const [parityFor, setParityFor] = useState<CardInstance | null>(null);
  const [busy, setBusy] = useState(false);
  const rarityOf = useRarityOf();
  const hidden = !!state.settings.cards.hand?.hidden;
  // Remote: your own hand is always open and only yours is playable; the other side's shows only when hands are not hidden.
  const remote = isRemote(state);
  const mayScore = useMayScore();
  // Which hidden hand is open; it covers itself again when the turn or the phase changes.
  const turnKey = `${view.live.phase}|${view.turn?.legIndex}|${view.turn?.visitIndex}|${view.plays.length}`;
  const [peek, setPeek] = useState<string | null>(null);
  // Cleared, not compared: an undo brings an earlier turn key back and must not reopen the hand.
  useEffect(() => setPeek(null), [turnKey]);
  const sides: Side[] = ['home', 'away'];

  const play = async (inst: CardInstance, parity?: Parity) => {
    if (busy) return;
    setBusy(true);
    try {
      await playCard(transport, inst.instanceId, parity);
    } finally {
      setBusy(false);
      setParityFor(null);
    }
  };

  const hands = sides.map((s) => {
    const teamId = view.teamIds[s];
    const cards = handOf(state.cards, teamId).filter((i) => !only || CARD_BY_ID[i.cardTypeId].timing === only);
    return { side: s, teamId, cards, energy: energyStatus(state.settings.cards, view, teamId) };
  });
  // A hidden hand must not give away whether it holds anything playable right now.
  if (hands.every((h) => !(hidden ? handOf(state.cards, h.teamId) : h.cards).length)) return null;
  const visible = remote ? hands.filter((h) => mayScore(h.teamId) || !hidden) : hands;

  return (
    <div className="grid grid-cols-2 gap-2" aria-label="Power cards">
      {visible.map(({ side, teamId, cards, energy }) => {
        const mine = !remote || mayScore(teamId);
        const open = remote || !hidden || peek === teamId;
        return (
        <div key={side} className="min-w-0 space-y-1">
          <p className="truncate text-[11px] font-medium tracking-wide text-text-muted uppercase">
            {teamName(state, teamId)} cards
            {energy ? ` · energy ${energy.left}/${energy.amount}` : ''}
          </p>
          {hidden && !remote && (
            <Button size="sm" icon={open ? EyeOff : Eye} onClick={() => setPeek(open ? null : teamId)}>
              {open ? 'Hide' : `Show cards (${handOf(state.cards, teamId).length})`}
            </Button>
          )}
          {open && (
          <div className="flex flex-wrap gap-1.5">
            {cards.length === 0 && <span className="text-xs text-text-muted">None</span>}
            {cards.map((inst) => {
              const card = CARD_BY_ID[inst.cardTypeId];
              const check = checkPlay(state, teamId, inst.instanceId, view);
              const color = RARITY_VAR[rarityOf(inst.cardTypeId)];
              return (
                <button
                  key={inst.instanceId}
                  type="button"
                  disabled={!check.ok || busy || !mine}
                  title={check.ok ? card.rules : check.reason}
                  onClick={() => (card.needsParity ? setParityFor(inst) : void play(inst))}
                  className="flex min-h-11 max-w-full items-center gap-1.5 rounded-md border-2 bg-bg-elevated px-2 text-left text-xs font-semibold transition active:scale-95 disabled:opacity-35"
                  style={{ borderColor: color }}
                >
                  {energy && (
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${cardCost(state.settings.cards, inst.cardTypeId) > energy.left ? 'bg-accent-danger text-white' : 'border border-border-strong bg-bg-primary'}`}
                      title="Energy cost"
                    >
                      {cardCost(state.settings.cards, inst.cardTypeId)}
                    </span>
                  )}
                  <span style={{ color }} className="shrink-0">
                    <CardIcon id={inst.cardTypeId} size={16} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate">{card.name}</span>
                    {!check.ok && <span className="block truncate text-[10px] font-normal text-text-muted">{check.reason}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          )}
        </div>
        );
      })}
      {parityFor && (
        <Modal title={`${CARD_BY_ID[parityFor.cardTypeId].name}: pick parity`} onClose={() => setParityFor(null)}>
          <p className="mb-3 text-text-muted">Darts on the other parity score 0. Outer bull 25 is odd, bull 50 is even.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" variant="primary" onClick={() => void play(parityFor, 'EVEN')}>
              EVEN only
            </Button>
            <Button size="lg" variant="primary" onClick={() => void play(parityFor, 'ODD')}>
              ODD only
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
