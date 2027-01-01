import { ArrowDown, ArrowUp, Flag, Focus, LayoutPanelTop, LockKeyhole, Play, RotateCcw, Rows3, Shuffle } from 'lucide-react';
import { useState } from 'react';
import { FfaHandicaps, FfaPlay, type FfaLook } from '../../components/match/FfaBoard.tsx';
import { useRecent } from '../../components/match/FfaWheel.tsx';
import { FullscreenButton } from '../../components/StatusIndicators.tsx';
import { Button } from '../../components/ui.tsx';
import { bullOrder } from '../../engine/bullOff.ts';
import { ffaLabels, ffaView, ordinal, shuffled, wheelRemaining, wheelSeconds } from '../../engine/ffa.ts';
import { ffaTitle } from '../../engine/ffaGames.ts';
import { ALL, allReady, ReadyPanel, SeatBadge, useMayScore, useSeat } from './RemoteSeat.tsx';
import { UndoResponder, useUndoAsk } from './RemoteUndo.tsx';
import { PhoneBar, PhoneFullscreen, useIsPhone } from './PhoneScorer.tsx';
import { useTransportContext } from '../../hooks/TransportProvider.tsx';
import { isRemote } from '../../engine/oneOff.ts';
import { useDispatch, useTournamentState } from '../../hooks/TransportProvider.tsx';
import { usePresenceRole } from '../../hooks/useTransport.ts';
import { BoardControls } from './BoardControls.tsx';
import { DeviceSound } from './DeviceSound.tsx';

/** The board and keypad of a live free-for-all, wired to the shared state. Used on the scorer and in the admin. */
export function FfaControl({ look = 'normal' }: { look?: FfaLook }) {
  const state = useTournamentState();
  const game = state?.ffa;
  const dispatch = useDispatch();
  const turning = useRecent(game?.config.spin?.at, (game ? wheelSeconds(game.config) : 5) * 1000 + 2500);
  const orderBusy = turning || !!game?.config.bullOff || !!(game?.config.wheel && !game.config.wheelDone);
  const mayScore = useMayScore();
  const seat = useSeat();
  const undoAsk = useUndoAsk();
  const { transport } = useTransportContext();
  if (!game) return null;
  const send = (action: Parameters<typeof dispatch>[0]) => void dispatch(action, { persist: 'immediate' });
  // Remote play: players are keyed by name, which survives reordering.
  const view = ffaView(game);
  const { names } = game.config;
  const up = game.config.bullOff ? bullOrder(names.length, game.config.bullOff).next! : view.current;
  const myTurn = view.winner !== null || mayScore(names[up]);
  const lastName = view.latest ? names[view.latest.visit.player] : undefined;
  const mineLast = !view.latest || mayScore(lastName);
  const labels = ffaLabels(game.config);
  const labelOf = (name: string) => labels[names.indexOf(name)] ?? name;
  // Someone threw after you: ask their phone, which undoes everyone's darts back to and including your latest.
  const mySide = isRemote(state) && seat && seat !== ALL ? seat : null;
  const canAsk = !mineLast && !!mySide && !!lastName && ffaView(game).legs.flat().some((v) => names[v.player] === mySide && v.darts.length > 0);
  const undoUntil = async (side: string) => {
    for (let i = 0; i < 60; i++) {
      const g = transport.getSnapshot()?.state.ffa;
      const latest = g && ffaView(g).latest;
      if (!g || !latest) return;
      await transport.dispatch({ type: 'FFA_UNDO' }, { persist: 'immediate' });
      if (g.config.names[latest.visit.player] === side) return;
    }
  };
  const playOn = view.playOn !== null && <Button icon={Play} onClick={() => send({ type: 'FFA_PLAY_ON' })}>Play on for {ordinal(view.playOn)} place</Button>;
  if (isRemote(state) && game.darts.length === 0 && !allReady(state!)) {
    return (
      <section className="surface mx-auto w-full max-w-md p-4">
        <ReadyPanel state={state!} />
      </section>
    );
  }
  return (
    <>
    <FfaHandicaps game={game} />
    {view.winner === null && (view.finished.length > 0 || playOn) && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-bg-elevated p-2">
        <p role="status" className="font-semibold">
          {view.finished.length ? `${view.finished.map((p, i) => `${ordinal(i + 1)} ${labels[p]}`).join(' · ')} · playing for ${ordinal(view.finished.length + 1)} place` : `Leg ${view.leg} is over`}
        </p>
        {view.finished.length ? <Button icon={Flag} onClick={() => send({ type: 'FFA_END_LEG' })}>{view.champion === null ? 'End leg' : 'End game'}</Button> : playOn}
      </div>
    )}
    {game.darts.length === 0 && !orderBusy && <FfaOrder names={ffaLabels(game.config)} onOrder={(order) => send({ type: 'FFA_ORDER', order })} />}
    <FfaPlay
      game={game}
      onSpin={() => {
        const left = wheelRemaining(game.config);
        send({ type: 'FFA_SPIN', pick: left[Math.floor(Math.random() * left.length)]!, at: Date.now() });
      }}
      onBull={({ x, y }) => myTurn && send({ type: 'FFA_BULL', x, y })}
      onSkip={() => {
        if (game.config.bullOff) return send({ type: 'FFA_ORDER', order: names.map((_, i) => i) });
        const left = wheelRemaining(game.config);
        send({ type: 'FFA_SKIP_WHEEL', rest: shuffled(left.length).map((i) => left[i]!) });
      }}
      look={look}
      routes={state?.settings.visibility.checkoutRoutes}
      onDart={(segment, multiplier) => myTurn && send({ type: 'FFA_THROW', segment, multiplier })}
      onUndo={() => (mineLast ? send({ type: 'FFA_UNDO' }) : mySide && lastName && undoAsk.ask(mySide, labelOf(mySide), lastName))}
      waiting={myTurn ? undefined : labels[up]}
      canUndo={game.darts.length > 0 && (mineLast || (canAsk && !undoAsk.pending))}
      undoLabel={!mineLast && canAsk ? 'Ask to undo' : undefined}
      notice={
        <>
          {undoAsk.pending && <p role="status" className="rounded-md bg-accent-warning/15 px-3 py-2 text-center text-sm font-semibold">Asked {labelOf(lastName ?? '')} to allow the undo…</p>}
          {undoAsk.declined && <p role="status" className="rounded-md bg-accent-danger/15 px-3 py-2 text-center text-sm font-semibold">The undo was declined</p>}
          {isRemote(state) && lastName && <UndoResponder ownerLabel={labelOf(lastName)} undoUntil={undoUntil} />}
        </>
      }
      resultActions={
        <>
          {playOn}
          <Button variant="primary" icon={RotateCcw} onClick={() => send({ type: 'FFA_RESTART' })}>Play again</Button>
          <Button disabled={!mineLast} onClick={() => send({ type: 'FFA_UNDO' })}>Undo last dart</Button>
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

const LOOK_KEY = 'darts.ffa.look';
const LOOKS: { id: FfaLook; label: string; icon: typeof Rows3 }[] = [
  { id: 'normal', label: 'Normal look', icon: Rows3 },
  { id: 'compact', label: 'Compact look', icon: LayoutPanelTop },
  { id: 'focus', label: 'Focus look', icon: Focus },
];

export function FfaScorer({ onLock }: { onLock: () => void }) {
  usePresenceRole('scorer', true);
  const state = useTournamentState();
  // Per tablet: compact = every player a column; focus = the thrower gets the screen.
  const phone = useIsPhone();
  // Per device: compact = every player a column; focus = the thrower gets the screen (the phone default).
  const [saved, setLook] = useState<FfaLook | null>(() => (localStorage.getItem(LOOK_KEY) as FfaLook | null) ?? (localStorage.getItem('darts.ffa.compact') === '1' ? 'compact' : null));
  const look: FfaLook = saved ?? (phone ? 'focus' : 'normal');
  const next = LOOKS[(LOOKS.findIndex((l) => l.id === look) + 1) % LOOKS.length]!;
  const cycle = () => {
    localStorage.setItem(LOOK_KEY, next.id);
    setLook(next.id);
  };
  const compact = look !== 'normal';
  const title = `Free-for-all · ${state?.ffa ? ffaTitle(state.ffa.config) : ''}`;
  const controls = (
    <>
      <Button size="sm" icon={next.icon} onClick={cycle} title={`Switch to the ${next.label.toLowerCase()}`}>{next.label}</Button>
      {!phone && <SeatBadge />}
      <DeviceSound />
      <FullscreenButton />
      <Button size="sm" icon={LockKeyhole} onClick={onLock}>Lock</Button>
    </>
  );
  if (phone) {
    return (
      <div className="touch-route flex h-dvh flex-col bg-bg-primary">
        <PhoneBar title={title} extra={<><SeatBadge /><PhoneFullscreen /></>}>{controls}</PhoneBar>
        <div className={`flex min-h-0 flex-1 flex-col gap-2 p-2 ${compact ? '' : 'overflow-y-auto'}`}>
          <FfaControl look={look} />
        </div>
      </div>
    );
  }
  return (
    <div className={`touch-route flex min-h-dvh flex-col gap-3 bg-bg-primary ${compact ? 'h-dvh p-2' : 'p-4'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-lg tracking-wide uppercase">{title}</h1>
        <div className="flex flex-wrap gap-2">{controls}</div>
      </div>
      {state && !isRemote(state) && <BoardControls key={state.meta?.id} />}
      <FfaControl look={look} />
    </div>
  );
}
