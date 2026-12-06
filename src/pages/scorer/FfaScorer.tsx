import { ArrowDown, ArrowUp, LayoutPanelTop, LockKeyhole, RotateCcw, Rows3, Shuffle } from 'lucide-react';
import { useState } from 'react';
import { FfaPlay } from '../../components/match/FfaBoard.tsx';
import { useRecent } from '../../components/match/FfaWheel.tsx';
import { FullscreenButton } from '../../components/StatusIndicators.tsx';
import { Button } from '../../components/ui.tsx';
import { ffaLabels, shuffled, wheelRemaining, wheelSeconds } from '../../engine/ffa.ts';
import { useDispatch, useTournamentState } from '../../hooks/TransportProvider.tsx';
import { usePresenceRole } from '../../hooks/useTransport.ts';
import { DeviceSound } from './DeviceSound.tsx';

/** The board and keypad of a live free-for-all, wired to the shared state. Used on the scorer and in the admin. */
export function FfaControl({ compact = false }: { compact?: boolean }) {
  const state = useTournamentState();
  const game = state?.ffa;
  const dispatch = useDispatch();
  const turning = useRecent(game?.config.spin?.at, (game ? wheelSeconds(game.config) : 5) * 1000 + 2500);
  const wheelBusy = turning || !!(game?.config.wheel && !game.config.wheelDone);
  if (!game) return null;
  const send = (action: Parameters<typeof dispatch>[0]) => void dispatch(action, { persist: 'immediate' });
  return (
    <>
    {game.darts.length === 0 && !wheelBusy && <FfaOrder names={ffaLabels(game.config)} onOrder={(order) => send({ type: 'FFA_ORDER', order })} />}
    <FfaPlay
      game={game}
      onSpin={() => {
        const left = wheelRemaining(game.config);
        send({ type: 'FFA_SPIN', pick: left[Math.floor(Math.random() * left.length)]!, at: Date.now() });
      }}
      onSkip={() => {
        const left = wheelRemaining(game.config);
        send({ type: 'FFA_SKIP_WHEEL', rest: shuffled(left.length).map((i) => left[i]!) });
      }}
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
    </>
  );
}

/** Throwing order, changeable until the first dart: move a player up or down, or shuffle everyone. */
function FfaOrder({ names, onOrder }: { names: string[]; onOrder: (order: number[]) => void }) {
  const move = (i: number, by: -1 | 1) => {
    const order = names.map((_, k) => k);
    [order[i], order[i + by]] = [order[i + by]!, order[i]!];
    onOrder(order);
  };
  return (
    <details className="surface p-3">
      <summary className="cursor-pointer text-sm font-medium">Throwing order ({names.join(', ')})</summary>
      <ol className="mt-2 space-y-1">
        {names.map((name, i) => (
          <li key={name} className="flex items-center gap-2">
            <span className="w-6 text-right text-text-muted">{i + 1}.</span>
            <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
            <Button size="sm" icon={ArrowUp} aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => move(i, -1)} />
            <Button size="sm" icon={ArrowDown} aria-label={`Move ${name} down`} disabled={i === names.length - 1} onClick={() => move(i, 1)} />
          </li>
        ))}
      </ol>
      <Button size="sm" icon={Shuffle} className="mt-2" onClick={() => onOrder(shuffled(names.length))}>Shuffle order</Button>
    </details>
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
          <FullscreenButton />
          <Button size="sm" icon={LockKeyhole} onClick={onLock}>Lock</Button>
        </div>
      </div>
      <FfaControl compact={compact} />
    </div>
  );
}
