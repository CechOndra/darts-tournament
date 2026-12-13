import { useEffect } from 'react';
import { botDart } from '../../engine/bot.ts';
import { botTeamId } from '../../engine/botMatch.ts';
import { useTournamentState, useTransportContext } from '../../hooks/TransportProvider.tsx';
import { useMatchView } from '../../hooks/useMatch.ts';
import { throwDart } from '../../services/matchOps.ts';

/** First dart of a bot visit waits longer, so the stage and caller can finish your visit first. */
const FIRST_DART_MS = 2500;
const NEXT_DART_MS = 1100;

/** Practice match against the bot: this scorer tablet throws the bot's darts, one at a time. */
export function BotThrower() {
  const state = useTournamentState()!;
  const { transport } = useTransportContext();
  const view = useMatchView(state);
  const bot = botTeamId(state);
  const turn = view?.turn;
  const go = !!bot && !!view && view.live.phase === 'IN_PROGRESS' && view.live.awaitingNextLeg == null && !view.winner && turn?.teamId === bot;
  const throws = state.throws.length;
  useEffect(() => {
    if (!go || !turn || !state.meta?.bot) return;
    const { skill, mode, pace = 1 } = state.meta.bot.config;
    const t = setTimeout(() => {
      const d = botDart(skill, mode, turn.remaining, turn.maxDarts - turn.darts.length, Math.random());
      void throwDart(transport, d.segment, d.multiplier);
    }, (turn.darts.length === 0 ? FIRST_DART_MS : NEXT_DART_MS) * pace);
    return () => clearTimeout(t);
    // Re-arm after every dart (the throw count), not on every state object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, throws, transport]);
  return null;
}
