import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui.tsx';
import { animationMs } from '../../engine/cardConfig.ts';
import type { TournamentState } from '../../engine/state.ts';
import { useTransportContext } from '../../hooks/TransportProvider.tsx';
import { CARD_CLOSE_EVENT } from '../../services/stageOverlay.ts';

/** Offered while the stage is (probably) still showing the last played or drawn card. */
export function CloseStageCard({ state }: { state: TournamentState }) {
  const { transport } = useTransportContext();
  const play = state.cards.plays[state.cards.plays.length - 1];
  const draw = state.cards.draws[state.cards.draws.length - 1];
  const last = (draw?.at ?? 0) > (play?.at ?? 0) ? draw : play;
  const ms = animationMs(state.settings.cards.params);
  // shortcut: the tablet does not hear back from the stage, so this is the longest the animation can run.
  const until = last ? last.at + Math.max(ms.caseOpening, ms.wheel, ms.randomPower) + ms.reveal + 4000 : 0;
  const [closed, setClosed] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const t = setTimeout(() => setNow(Date.now()), Math.max(0, until - Date.now()) + 100);
    return () => clearTimeout(t);
  }, [until]);
  if (!last || now >= until || closed === last.id) return null;
  return (
    <Button
      size="sm"
      variant="gold"
      icon={X}
      onClick={() => {
        setClosed(last.id);
        void transport.emitLiveEvent(CARD_CLOSE_EVENT, {});
      }}
    >
      Close card on stage
    </Button>
  );
}
