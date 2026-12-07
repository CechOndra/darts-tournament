import { Lightbulb, Play, RotateCcw, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DartKeypad } from '../../components/match/DartKeypad.tsx';
import { Button, Field, Notice, SegmentedControl, TextInput } from '../../components/ui.tsx';
import { bestRecords, drillLabel, drillThrow, drillUndo, drillView, finishableNumbers, newDrill, type DrillConfig, type DrillSession, type PracticeRecord } from '../../engine/drills.ts';
import type { LibraryItem } from '../../engine/library.ts';
import { dartLabel } from '../../engine/scoring.ts';
import type { CheckoutMode } from '../../engine/types.ts';
import { useControl, useLiveTournamentId } from '../../hooks/ControlProvider.tsx';
import { TournamentScope, useTransportContext } from '../../hooks/TransportProvider.tsx';
import { drillTarget, PRACTICE_EVENT, type PracticeEvent } from '../../services/boardMapEvents.ts';
import { useKeypadPrefs } from '../../hooks/useKeypadPrefs.ts';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { createId } from '../../services/transport/ids.ts';
import { describeLibraryError } from './LibrarySection.tsx';

const SELECT = 'min-h-11 w-full rounded-md border border-border-subtle bg-bg-primary px-2 text-sm';
type Kind = DrillConfig['kind'];
const KINDS: { value: Kind; label: string }[] = [
  { value: 'CLOCK', label: 'Around the clock' },
  { value: 'CHECKOUT', label: 'Checkout' },
  { value: 'SCORING', label: 'Scoring' },
  { value: 'RANDOM', label: 'Random target' },
  { value: 'LEG', label: 'Free leg' },
];
const RANGES = [
  { value: '20-50', label: '20-50' },
  { value: '50-100', label: '50-100' },
  { value: '100-170', label: '100-170' },
  { value: 'custom', label: 'Custom' },
];
const OUTS: { value: CheckoutMode; label: string }[] = [
  { value: 'DOUBLE_OUT', label: 'Double out' },
  { value: 'STRAIGHT_OUT', label: 'Single out (any dart)' },
];

const num = (v: string, min: number, max: number, fallback: number) => Math.min(max, Math.max(min, Math.floor(Number(v)) || fallback));

/** Tells the projector page (/#/board-map) what to light while a drill runs. Only mounted during a drill. */
function PracticeBroadcast({ session }: { session: DrillSession }) {
  const { transport } = useTransportContext();
  const view = drillView(session);
  const target = drillTarget(session, view);
  const n = session.darts.length;
  const dart = session.darts[n - 1] ?? null;
  useEffect(() => {
    void transport?.emitLiveEvent<PracticeEvent>(PRACTICE_EVENT, { active: true, target, dart, n });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transport, n, target]);
  useEffect(() => () => void transport?.emitLiveEvent<PracticeEvent>(PRACTICE_EVENT, { active: false, target: null, dart: null, n: 0 }), [transport]);
  return null;
}

/** Host-only practice: pick a player and a drill, play it with the keypad, and keep the results per player. */
export function PracticePage() {
  const { api, hostToken } = useControl();
  const { busy, error, run } = useAsyncAction();
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState('');
  const [kind, setKind] = useState<Kind>('CLOCK');
  const [range, setRange] = useState('20-50');
  const [min, setMin] = useState('20');
  const [max, setMax] = useState('50');
  const [darts, setDarts] = useState('3');
  const [out, setOut] = useState<CheckoutMode>('DOUBLE_OUT');
  const [attempts, setAttempts] = useState('10');
  const [target, setTarget] = useState<string>('20');
  const [visits, setVisits] = useState('10');
  const [randomDarts, setRandomDarts] = useState('30');
  const [doubleChance, setDoubleChance] = useState('25');
  const [startingScore, setStartingScore] = useState<301 | 501 | 701>(501);
  const [session, setSession] = useState<DrillSession | null>(null);
  const [hint, setHint] = useState(false);
  const [saved, setSaved] = useState(false);
  const keypad = useKeypadPrefs('MODIFIER');
  const liveId = useLiveTournamentId();

  useEffect(() => {
    if (hostToken) api.listLibrary(hostToken).then(setLibrary, (err) => setLoadError(describeLibraryError(err)));
  }, [api, hostToken]);

  const players = library.filter((i) => i.kind === 'PLAYER').sort((a, b) => a.name.localeCompare(b.name));
  const player = players.find((p) => p.id === playerId);
  const records = library.flatMap((i) => (i.kind === 'PRACTICE' && i.practice?.playerId === playerId ? [i.practice] : [])).sort((a, b) => b.finishedAt - a.finishedAt);

  const [lo, hi] = range === 'custom' ? [num(min, 1, 170, 20), num(max, 1, 170, 50)] : (range.split('-').map(Number) as [number, number]);
  const config: DrillConfig =
    kind === 'CLOCK'
      ? { kind }
      : kind === 'CHECKOUT'
        ? { kind, min: Math.min(lo, hi), max: Math.max(lo, hi), darts: num(darts, 1, 6, 3), mode: out, attempts: num(attempts, 1, 50, 10) }
        : kind === 'SCORING'
          ? { kind, target: target === 'TREBLES' ? 'TREBLES' : Number(target), visits: num(visits, 1, 30, 10) }
          : kind === 'RANDOM'
            ? { kind, darts: num(randomDarts, 1, 100, 30), doubleChance: num(doubleChance, 0, 100, 25) }
            : { kind, startingScore, mode: out };
  const impossible = config.kind === 'CHECKOUT' && finishableNumbers(config.min, config.max, config.darts, config.mode).length === 0;

  const view = useMemo(() => (session ? drillView(session) : null), [session]);

  const start = () => {
    setSaved(false);
    setHint(false);
    setSession(newDrill(config));
  };
  const save = () => {
    if (!hostToken || !session || !view || !player) return;
    const practice: PracticeRecord = { playerId: player.id, playerName: player.name, config: session.config, label: drillLabel(session.config), finishedAt: Date.now(), ...pick(view.result) };
    void run(async () => {
      const item: LibraryItem = { id: createId('lib'), kind: 'PRACTICE', name: `${player.name} · ${practice.label}`, practice };
      await api.saveLibrary(hostToken, [item]);
      setLibrary((all) => [...all, item]);
      setSaved(true);
    }, describeControlError);
  };

  if (session && view) {
    const { result } = view;
    return (
      <div className="space-y-4">
        {liveId && (
          <TournamentScope tournamentId={liveId}>
            <PracticeBroadcast session={session} />
          </TournamentScope>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-display text-lg tracking-wide uppercase">
            {player?.name ?? 'Practice'} · {drillLabel(session.config)}
          </p>
          <div className="flex gap-2">
            <Button size="sm" icon={RotateCcw} onClick={start}>Restart</Button>
            <Button size="sm" onClick={() => setSession(null)}>Back</Button>
          </div>
        </div>
        <div className="surface space-y-2 p-4 text-center">
          <p className="font-display text-7xl leading-none font-bold tabular-nums">{view.prompt}</p>
          <p className="text-sm text-text-muted">{view.detail}</p>
          <div className="flex justify-center gap-2">
            {Array.from({ length: session.config.kind === 'CHECKOUT' ? session.config.darts : 3 }, (_, i) => i).map((i) => (
              <span key={i} className={`flex h-10 w-16 items-center justify-center rounded-md border font-mono text-lg font-bold ${view.thrown[i] ? 'border-accent-info/70 bg-accent-info/10' : 'border-dashed border-border-strong text-text-muted'}`}>
                {view.thrown[i] ? dartLabel(view.thrown[i]!) : i + 1}
              </span>
            ))}
          </div>
          {view.hint && (
            <p className="text-sm">
              {hint ? <span className="font-mono text-accent-gold">{view.hint}</span> : (
                <Button size="sm" variant="ghost" icon={Lightbulb} onClick={() => setHint(true)}>Show a route</Button>
              )}
            </p>
          )}
        </div>
        {view.done ? (
          <div className="surface space-y-3 p-4">
            <p className="font-display text-2xl">{result.headline}</p>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              {result.stats.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-text-muted uppercase">{k}</dt>
                  <dd className="font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {!player && <Notice>Pick a player on the previous screen to save results.</Notice>}
            {error && <Notice tone="danger">{error}</Notice>}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={Save} busy={busy} disabled={!player || saved} onClick={save}>{saved ? 'Saved' : 'Save result'}</Button>
              <Button icon={Play} onClick={start}>Play again</Button>
              <Button onClick={() => setSession(null)}>Done</Button>
            </div>
          </div>
        ) : (
          <div className="surface mx-auto h-[26rem] max-w-3xl p-3">
            <DartKeypad
              layout={keypad.layout}
              stickyModifier={keypad.prefs.stickyModifier}
              bullLabels={keypad.bullLabels}
              onDart={(segment, multiplier) => setSession((s) => s && drillThrow(s, { segment, multiplier }))}
              onUndo={() => setSession((s) => s && drillUndo(s))}
              canUndo={session.darts.length > 0}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {loadError && <Notice>{loadError}</Notice>}
      <Field label="Player">
        {() => (
          <select aria-label="Practice player" className={SELECT} value={playerId} onChange={(e) => setPlayerId(e.target.value)}>
            <option value="">Nobody (results are not saved)</option>
            {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
      </Field>
      <Field label="Drill">{() => <SegmentedControl ariaLabel="Drill" value={kind} options={KINDS} onChange={setKind} />}</Field>

      {kind === 'CLOCK' && <p className="text-sm text-text-muted">Hit 1, 2, 3 ... 20, then the bull, in order. Any part of the number counts. The fewer darts, the better.</p>}
      {kind === 'CHECKOUT' && (
        <div className="space-y-4">
          <Field label="Numbers to finish">{() => <SegmentedControl ariaLabel="Checkout range" value={range} options={RANGES} onChange={setRange} />}</Field>
          {range === 'custom' && (
            <div className="flex items-center gap-2">
              <TextInput aria-label="Lowest number" inputMode="numeric" className="w-24!" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ''))} />
              <span>to</span>
              <TextInput aria-label="Highest number" inputMode="numeric" className="w-24!" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ''))} />
            </div>
          )}
          <div className="flex flex-wrap gap-4">
            <Field label="Darts per attempt (1-6)">{() => <TextInput aria-label="Darts per attempt" inputMode="numeric" className="w-24!" value={darts} onChange={(e) => setDarts(e.target.value.replace(/\D/g, ''))} />}</Field>
            <Field label="Attempts">{() => <TextInput aria-label="Attempts" inputMode="numeric" className="w-24!" value={attempts} onChange={(e) => setAttempts(e.target.value.replace(/\D/g, ''))} />}</Field>
          </div>
          <Field label="Finish with">{() => <SegmentedControl ariaLabel="Finish with" value={out} options={OUTS} onChange={setOut} />}</Field>
          {impossible && <Notice tone="danger">No number in this range can be finished with {config.kind === 'CHECKOUT' ? config.darts : ''} dart(s) this way. Widen the range or allow more darts.</Notice>}
        </div>
      )}
      {kind === 'SCORING' && (
        <div className="flex flex-wrap gap-4">
          <Field label="Aim at">
            {() => (
              <select aria-label="Aim at" className={SELECT} value={target} onChange={(e) => setTarget(e.target.value)}>
                {['20', '19', '18', '17', '16', '15'].map((n) => <option key={n} value={n}>{n}s</option>)}
                <option value="TREBLES">Any treble</option>
              </select>
            )}
          </Field>
          <Field label="Visits (3 darts each)">{() => <TextInput aria-label="Visits" inputMode="numeric" className="w-24!" value={visits} onChange={(e) => setVisits(e.target.value.replace(/\D/g, ''))} />}</Field>
        </div>
      )}
      {kind === 'RANDOM' && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-4">
            <Field label="Darts (1-100)">{() => <TextInput aria-label="Random darts" inputMode="numeric" className="w-24!" value={randomDarts} onChange={(e) => setRandomDarts(e.target.value.replace(/\D/g, ''))} />}</Field>
            <Field label="Chance of a double (%)">{() => <TextInput aria-label="Chance of a double" inputMode="numeric" className="w-24!" value={doubleChance} onChange={(e) => setDoubleChance(e.target.value.replace(/\D/g, ''))} />}</Field>
          </div>
          <p className="text-sm text-text-muted">Each dart gets a random number. It is a double that percent of the time, otherwise a treble. Only the exact ring counts as a hit.</p>
        </div>
      )}
      {kind === 'LEG' && (
        <div className="space-y-4">
          <Field label="Start from">{() => <SegmentedControl ariaLabel="Start from" value={startingScore} options={([301, 501, 701] as const).map((n) => ({ value: n, label: String(n) }))} onChange={setStartingScore} />}</Field>
          <Field label="Finish with">{() => <SegmentedControl ariaLabel="Free leg finish" value={out} options={OUTS} onChange={setOut} />}</Field>
        </div>
      )}
      <Button variant="primary" icon={Play} disabled={impossible} onClick={start}>Start</Button>

      {player && (
        <section className="space-y-3">
          <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">{player.name}: best results</h3>
          {records.length === 0 ? <p className="text-sm text-text-muted">Nothing saved yet.</p> : (
            <>
              <ul className="space-y-1 text-sm">
                {bestRecords(records).map((r) => (
                  <li key={r.label} className="flex justify-between gap-3 rounded bg-bg-elevated/60 px-3 py-1.5">
                    <span>{r.label}</span>
                    <strong>{r.headline}</strong>
                  </li>
                ))}
              </ul>
              <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">Latest</h3>
              <ul className="space-y-1 text-sm text-text-muted">
                {records.slice(0, 10).map((r) => (
                  <li key={r.finishedAt} className="flex justify-between gap-3 px-3">
                    <span>{new Date(r.finishedAt).toLocaleDateString()} · {r.label}</span>
                    <span>{r.headline}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  );
}

const pick = ({ headline, stats, metric, lowerIsBetter }: { headline: string; stats: [string, string][]; metric: number; lowerIsBetter: boolean }) => ({ headline, stats, metric, lowerIsBetter });
