import { Play, RotateCcw, Trophy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DartKeypad } from '../../components/match/DartKeypad.tsx';
import { Button, Field, Notice, SegmentedControl, TextInput } from '../../components/ui.tsx';
import { FFA_MAX_PLAYERS, ffaThrow, ffaUndo, ffaView, newFfa, type FfaGame } from '../../engine/ffa.ts';
import type { LibraryItem } from '../../engine/library.ts';
import { dartLabel } from '../../engine/scoring.ts';
import type { CheckoutMode } from '../../engine/types.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useKeypadPrefs } from '../../hooks/useKeypadPrefs.ts';
import { describeLibraryError } from './LibrarySection.tsx';

const SELECT = 'min-h-11 w-full rounded-md border border-border-subtle bg-bg-primary px-2 text-sm';
const GUEST = '';
const OUTS: { value: CheckoutMode; label: string }[] = [
  { value: 'DOUBLE_OUT', label: 'Double out' },
  { value: 'STRAIGHT_OUT', label: 'Single out (any dart)' },
];

/** Host-only free-for-all: 2-4 players, each for themselves, scored on this device with the keypad. Nothing is saved. */
export function FfaPage() {
  const { api, hostToken } = useControl();
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  // One entry per seat: a library player id, or GUEST with a typed name.
  const [seats, setSeats] = useState<{ id: string; guest: string }[]>([{ id: GUEST, guest: '' }, { id: GUEST, guest: '' }, { id: GUEST, guest: '' }]);
  const [startingScore, setStartingScore] = useState<301 | 501 | 701>(501);
  const [mode, setMode] = useState<CheckoutMode>('DOUBLE_OUT');
  const [legs, setLegs] = useState(1);
  const [game, setGame] = useState<FfaGame | null>(null);
  const keypad = useKeypadPrefs('MODIFIER');

  useEffect(() => {
    if (hostToken) api.listLibrary(hostToken).then(setLibrary, (err) => setLoadError(describeLibraryError(err)));
  }, [api, hostToken]);

  const players = library.filter((i) => i.kind === 'PLAYER').sort((a, b) => a.name.localeCompare(b.name));
  const names = seats.map((s, i) => players.find((p) => p.id === s.id)?.name ?? (s.guest.trim() || `Player ${i + 1}`));
  const clash = new Set(names).size !== names.length;
  const view = useMemo(() => (game ? ffaView(game) : null), [game]);
  const setSeat = (i: number, patch: Partial<{ id: string; guest: string }>) => setSeats((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const start = () => setGame(newFfa({ names, startingScore, mode, legsToWin: legs }));

  if (game && view) {
    const { config } = game;
    const done = view.winner !== null;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-lg tracking-wide uppercase">
            Free-for-all · {config.startingScore} · first to {config.legsToWin} leg{config.legsToWin > 1 ? 's' : ''}
          </p>
          <div className="flex gap-2">
            <Button size="sm" icon={RotateCcw} onClick={start}>Restart</Button>
            <Button size="sm" onClick={() => setGame(null)}>Back</Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {config.names.map((name, i) => {
            const active = !done && view.current === i;
            const last = view.lastVisit[i];
            return (
              <div key={i} aria-current={active} className={`surface space-y-1 p-3 text-center ${active ? 'ring-2 ring-accent-gold' : ''} ${done && view.winner === i ? 'ring-2 ring-accent-success' : ''}`}>
                <p className="truncate font-display text-sm tracking-wide uppercase">{name}</p>
                <p className="font-display text-6xl leading-none font-bold tabular-nums">{view.remaining[i]}</p>
                <p className="text-xs text-text-muted">
                  Legs {view.legsWon[i]} · Avg {view.stats[i]!.average.toFixed(1)}
                  {last && <> · last {last.bust ? 'BUST' : last.scored}</>}
                </p>
                {active && (
                  <div className="flex justify-center gap-1 pt-1">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className={`flex h-8 w-14 items-center justify-center rounded-md border font-mono text-sm font-bold ${view.visit[d] ? 'border-accent-info/70 bg-accent-info/10' : 'border-dashed border-border-strong text-text-muted'}`}>
                        {view.visit[d] ? dartLabel(view.visit[d]!) : d + 1}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {done ? (
          <div className="surface space-y-3 p-4">
            <p className="flex items-center gap-2 font-display text-2xl">
              <Trophy className="size-6 text-accent-gold" aria-hidden /> {config.names[view.winner!]} wins
            </p>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-text-muted uppercase">
                <tr><th>Player</th><th>Legs</th><th>Average</th><th>Best visit</th><th>Darts</th></tr>
              </thead>
              <tbody>
                {config.names.map((name, i) => (
                  <tr key={i}>
                    <td>{name}</td>
                    <td>{view.stats[i]!.legs}</td>
                    <td>{view.stats[i]!.average.toFixed(1)}</td>
                    <td>{view.stats[i]!.highestVisit}</td>
                    <td>{view.stats[i]!.darts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={Play} onClick={start}>Play again</Button>
              <Button onClick={() => setGame((g) => g && ffaUndo(g))}>Undo last dart</Button>
              <Button onClick={() => setGame(null)}>Done</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-center text-sm text-text-muted">
              Leg {view.leg + 1}, {config.names[view.current]} to throw
            </p>
            <div className="surface mx-auto h-[26rem] max-w-3xl p-3">
              <DartKeypad
                layout={keypad.layout}
                stickyModifier={keypad.prefs.stickyModifier}
                bullLabels={keypad.bullLabels}
                onDart={(segment, multiplier) => setGame((g) => g && ffaThrow(g, { segment, multiplier }))}
                onUndo={() => setGame((g) => g && ffaUndo(g))}
                canUndo={game.darts.length > 0}
              />
            </div>
          </div>
        )}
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
      <Button variant="primary" icon={Play} disabled={clash} onClick={start}>Start</Button>
    </div>
  );
}
