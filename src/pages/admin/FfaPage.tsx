import { Play, Radio, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { FfaPlay } from '../../components/match/FfaBoard.tsx';
import { Button, Field, Modal, Notice, SegmentedControl, TextInput } from '../../components/ui.tsx';
import { FFA_MAX_PLAYERS, ffaThrow, ffaUndo, ffaView, newFfa, type FfaGame } from '../../engine/ffa.ts';
import type { LibraryItem } from '../../engine/library.ts';
import { createEmptyState } from '../../engine/state.ts';
import type { CheckoutMode } from '../../engine/types.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { createLiveMatch, randomPin } from '../../services/tournamentOps.ts';
import { createId, getClientId } from '../../services/transport/ids.ts';
import { describeLibraryError } from './LibrarySection.tsx';

const SELECT = 'min-h-11 w-full rounded-md border border-border-subtle bg-bg-primary px-2 text-sm';
const GUEST = '';
const OUTS: { value: CheckoutMode; label: string }[] = [
  { value: 'DOUBLE_OUT', label: 'Double out' },
  { value: 'STRAIGHT_OUT', label: 'Single out (any dart)' },
];

/** Host-only free-for-all: 2-4 players, each for themselves, scored on this device with the keypad. Nothing is saved. */
export function FfaPage({ onStarted }: { onStarted: (id: string, pin: string) => void }) {
  const { api, hostToken, activeTournamentId } = useControl();
  const { busy, error, run } = useAsyncAction();
  const [confirmTakeover, setConfirmTakeover] = useState(false);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  // One entry per seat: a library player id, or GUEST with a typed name.
  const [seats, setSeats] = useState<{ id: string; guest: string }[]>([{ id: GUEST, guest: '' }, { id: GUEST, guest: '' }, { id: GUEST, guest: '' }]);
  const [startingScore, setStartingScore] = useState<301 | 501 | 701>(501);
  const [mode, setMode] = useState<CheckoutMode>('DOUBLE_OUT');
  const [legs, setLegs] = useState(1);
  const [game, setGame] = useState<FfaGame | null>(null);

  useEffect(() => {
    if (hostToken) api.listLibrary(hostToken).then(setLibrary, (err) => setLoadError(describeLibraryError(err)));
  }, [api, hostToken]);

  const players = library.filter((i) => i.kind === 'PLAYER').sort((a, b) => a.name.localeCompare(b.name));
  const names = seats.map((s, i) => players.find((p) => p.id === s.id)?.name ?? (s.guest.trim() || `Player ${i + 1}`));
  const clash = new Set(names).size !== names.length;
  const view = useMemo(() => (game ? ffaView(game) : null), [game]);
  const setSeat = (i: number, patch: Partial<{ id: string; guest: string }>) => setSeats((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const config = { names, startingScore, mode, legsToWin: legs };
  const startHere = () => setGame(newFfa(config));
  const goLive = () => {
    setConfirmTakeover(false);
    void run(async () => {
      if (!hostToken) return;
      const id = `match-${createId().slice(0, 8).toLowerCase()}`;
      const pin = randomPin();
      const state = { ...createEmptyState(), meta: { id, name: `Free-for-all: ${names.join(', ')}`, createdAt: Date.now(), kind: 'FFA' as const }, ffa: newFfa(config) };
      await createLiveMatch(api, hostToken, state, pin, getClientId());
      onStarted(id, pin);
    }, describeControlError);
  };

  if (game && view) {
    const { config } = game;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-lg tracking-wide uppercase">
            Free-for-all · {config.startingScore} · first to {config.legsToWin} leg{config.legsToWin > 1 ? 's' : ''}
          </p>
          <div className="flex gap-2">
            <Button size="sm" icon={RotateCcw} onClick={startHere}>Restart</Button>
            <Button size="sm" onClick={() => setGame(null)}>Back</Button>
          </div>
        </div>
        <FfaPlay
          game={game}
          onDart={(segment, multiplier) => setGame((g) => g && ffaThrow(g, { segment, multiplier }))}
          onUndo={() => setGame((g) => g && ffaUndo(g))}
          resultActions={
            <>
              <Button variant="primary" icon={Play} onClick={startHere}>Play again</Button>
              <Button onClick={() => setGame((g) => g && ffaUndo(g))}>Undo last dart</Button>
              <Button onClick={() => setGame(null)}>Done</Button>
            </>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {loadError && <Notice>{loadError}</Notice>}
      <p className="text-sm text-text-muted">Everyone plays for themselves, one dart board, scored here. The starter rotates each leg. Results are not saved.</p>
      <div className="space-y-2">
        {seats.map((s, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-sm text-text-muted">Player {i + 1}</span>
            <select aria-label={`Player ${i + 1}`} className={`${SELECT} max-w-xs`} value={s.id} onChange={(e) => setSeat(i, { id: e.target.value })}>
              <option value={GUEST}>Guest (type a name)</option>
              {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            {s.id === GUEST && <TextInput aria-label={`Guest name ${i + 1}`} className="max-w-48!" maxLength={20} placeholder={`Player ${i + 1}`} value={s.guest} onChange={(e) => setSeat(i, { guest: e.target.value })} />}
            {seats.length > 2 && <Button size="sm" variant="ghost" onClick={() => setSeats((all) => all.filter((_, j) => j !== i))}>Remove</Button>}
          </div>
        ))}
        {seats.length < FFA_MAX_PLAYERS && <Button size="sm" onClick={() => setSeats((all) => [...all, { id: GUEST, guest: '' }])}>Add player</Button>}
        {clash && <Notice tone="danger">Two players have the same name. Pick different players or type different names.</Notice>}
      </div>
      <Field label="Start from">{() => <SegmentedControl ariaLabel="Start from" value={startingScore} options={([301, 501, 701] as const).map((n) => ({ value: n, label: String(n) }))} onChange={setStartingScore} />}</Field>
      <Field label="Finish with">{() => <SegmentedControl ariaLabel="Finish with" value={mode} options={OUTS} onChange={setMode} />}</Field>
      <Field label="First to">{() => <SegmentedControl ariaLabel="Legs to win" value={legs} options={[1, 2, 3, 4].map((n) => ({ value: n, label: `${n} leg${n > 1 ? 's' : ''}` }))} onChange={setLegs} />}</Field>
      {error && <Notice tone="danger">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon={Radio} busy={busy} disabled={clash} onClick={() => (activeTournamentId ? setConfirmTakeover(true) : goLive())}>Start on scorer &amp; stage</Button>
        <Button icon={Play} disabled={clash} onClick={startHere}>Play on this device only</Button>
      </div>
      <p className="text-sm text-text-muted">"Scorer &amp; stage" gives you a scorer PIN: the tablet does the scoring and the stage screen shows the board. "This device only" scores here and shows nothing else.</p>
      {confirmTakeover && (
        <Modal
          title="Switch the screens to this game?"
          onClose={() => setConfirmTakeover(false)}
          footer={
            <>
              <Button onClick={() => setConfirmTakeover(false)}>Cancel</Button>
              <Button variant="primary" onClick={goLive}>Start game</Button>
            </>
          }
        >
          <p>Something else is live now. The stage, scorer and guest phones will switch to this game. Nothing is deleted: press "Set Live" on the other one to go back.</p>
        </Modal>
      )}
    </div>
  );
}
