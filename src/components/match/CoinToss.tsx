import { Coins } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { MatchView } from '../../engine/match.ts';
import { teamName } from '../../engine/selectors.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { Side } from '../../engine/types.ts';
import { useTransportContext } from '../../hooks/TransportProvider.tsx';
import { MATCH_EVENTS } from '../../services/matchOps.ts';

/** The coin toss of a live event, one team per face. `phone`: a small full-screen version for remote phones. */
export function CoinTossOverlay({ state, view, phone = false }: { state: TournamentState; view: MatchView | null; phone?: boolean }) {
  const { transport } = useTransportContext();
  const [toss, setToss] = useState<{ result: Side; revealed: boolean } | null>(null);
  useEffect(
    () =>
      transport.onLiveEvent((e) => {
        if (e.type !== MATCH_EVENTS.COIN_TOSS) return;
        const { result } = e.payload as { result: Side };
        setToss({ result, revealed: false });
        setTimeout(() => setToss((t) => (t ? { ...t, revealed: true } : t)), 2100);
        setTimeout(() => setToss(null), 5500);
      }),
    [transport],
  );
  if (!toss || !view) return null;
  const face = (side: Side) => (
    <div className={`coin-face ${side === 'away' ? 'coin-back' : ''}`}>
      <span className="line-clamp-3 font-display text-5xl leading-tight font-bold break-words uppercase">{teamName(state, view.teamIds[side])}</span>
    </div>
  );
  return (
    <div className={phone ? 'fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-hidden bg-bg-primary/95' : 'absolute inset-0 z-20 flex flex-col items-center justify-center gap-12 rounded-lg bg-bg-primary/95'}>
      <div className={phone ? '-my-24 scale-[0.55]' : ''}>
      <div className="coin-stage">
        <div className={`coin ${toss.result === 'home' ? 'coin-land-home' : 'coin-land-away'}`} aria-hidden>
          {face('home')}
          {face('away')}
        </div>
      </div>
      </div>
      <p className={`font-display uppercase ${phone ? 'px-4 text-center text-3xl' : 'text-6xl'}`}>
        {toss.revealed ? (
          <>
            <span className="text-accent-gold">{teamName(state, view.teamIds[toss.result])}</span> throws first
          </>
        ) : (
          <span className="inline-flex items-center gap-4 text-text-muted">
            <Coins size={phone ? 28 : 56} aria-hidden /> Coin toss
          </span>
        )}
      </p>
    </div>
  );
}
