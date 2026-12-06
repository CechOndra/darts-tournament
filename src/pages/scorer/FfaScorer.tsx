import { LayoutPanelTop, LockKeyhole, RotateCcw, Rows3 } from 'lucide-react';
import { useState } from 'react';
import { FfaPlay } from '../../components/match/FfaBoard.tsx';
import { Button } from '../../components/ui.tsx';
import { useDispatch, useTournamentState } from '../../hooks/TransportProvider.tsx';
import { usePresenceRole } from '../../hooks/useTransport.ts';
import { DeviceSound } from './DeviceSound.tsx';

/** The board and keypad of a live free-for-all, wired to the shared state. Used on the scorer and in the admin. */
export function FfaControl({ compact = false }: { compact?: boolean }) {
  const state = useTournamentState();
  const game = state?.ffa;
  const dispatch = useDispatch();
  if (!game) return null;
  const send = (action: Parameters<typeof dispatch>[0]) => void dispatch(action, { persist: 'immediate' });
  return (
    <FfaPlay
      game={game}
      compact={compact}
      routes={state?.settings.visibility.checkoutRoutes}
      onDart={(segment, multiplier) => send({ type: 'FFA_THROW', segment, multiplier })}
      onUndo={() => send({ type: 'FFA_UNDO' })}
      resultActions={
        <>
          <Button variant="primary" icon={RotateCcw} onClick={() => send({ type: 'FFA_RESTART' })}>Play again</Button>
          <Button onClick={() => send({ type: 'FFA_UNDO' })}>Undo last dart</Button>
        </>
      }
    />
  );
}

const COMPACT_KEY = 'darts.ffa.compact';

export function FfaScorer({ onLock }: { onLock: () => void }) {
  usePresenceRole('scorer', true);
  const state = useTournamentState();
  // Per tablet: the compact look puts every player and the keypad on one screen.
  const [compact, setCompact] = useState(() => localStorage.getItem(COMPACT_KEY) === '1');
  const toggle = () => {
    localStorage.setItem(COMPACT_KEY, compact ? '0' : '1');
    setCompact(!compact);
  };
  return (
    <div className={`touch-route flex min-h-dvh flex-col gap-3 bg-bg-primary ${compact ? 'h-dvh p-2' : 'p-4'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-lg tracking-wide uppercase">Free-for-all · {state?.ffa?.config.startingScore}</h1>
        <div className="flex gap-2">
          <Button size="sm" icon={compact ? Rows3 : LayoutPanelTop} onClick={toggle} aria-pressed={compact}>{compact ? 'Normal look' : 'Compact look'}</Button>
          <DeviceSound />
          <Button size="sm" icon={LockKeyhole} onClick={onLock}>Lock</Button>
        </div>
      </div>
      <FfaControl compact={compact} />
    </div>
  );
}
