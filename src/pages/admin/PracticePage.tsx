import { Check, Lightbulb, Palette, Play, RotateCcw, Save, Target, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { keypadHeight, PLAY_KEYPAD, PLAY_SCREEN, PLAY_TOP } from './playScreen.ts';
import { DartKeypad } from '../../components/match/DartKeypad.tsx';
import { VisitTotalInput } from '../../components/match/VisitTotalInput.tsx';
import { DartIcon } from '../../components/DartIcon.tsx';
import { Dartboard, useBoardPref } from '../../components/Dartboard.tsx';
import { Button, Field, Notice, SegmentedControl, TextInput, Toggle } from '../../components/ui.tsx';
import { bestRecords, drillLabel, drillThrow, drillUndo, drillView, finishableNumbers, MEANINGFUL_TREBLE, newDrill, type DrillConfig, type DrillSession, type PracticeRecord } from '../../engine/drills.ts';
import { BOT_LEVELS, BOT_PACES, botGameView, botRecord, botTotals, newBotGame, sdRange, type BotConfig, type BotGame, type BotRecord } from '../../engine/bot.ts';
import type { LibraryItem } from '../../engine/library.ts';
import { dartLabel } from '../../engine/scoring.ts';
import type { CheckoutMode } from '../../engine/types.ts';
import { useControl, useLiveTournamentId } from '../../hooks/ControlProvider.tsx';
import { TournamentScope, useTransportContext } from '../../hooks/TransportProvider.tsx';
import { drillTarget, PRACTICE_EVENT, type PracticeEvent } from '../../services/boardMapEvents.ts';
import { useKeypadPrefs } from '../../hooks/useKeypadPrefs.ts';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { createId, getClientId } from '../../services/transport/ids.ts';
import { PracticeBoard } from '../scorer/PracticeBoard.tsx';
import { BotMatch } from './BotMatch.tsx';
import { BotPicker } from './BotPicker.tsx';
import { BOT_MATCH_PREFIX, botMatchState, botPracticeRecord } from '../../engine/botMatch.ts';
import { syncBotMatches } from '../../services/botMatches.ts';
import { createLiveMatch, randomPin } from '../../services/tournamentOps.ts';
import { describeLibraryError } from './LibrarySection.tsx';

const SELECT = 'min-h-11 w-full rounded-md border border-border-subtle bg-bg-primary px-2 text-sm';
type Kind = DrillConfig['kind'] | 'BOT';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'CLOCK', label: 'Around the clock' },
  { value: 'CHECKOUT', label: 'Checkout' },
  { value: 'SCORING', label: 'Scoring' },
  { value: 'RANDOM', label: 'Random target' },
  { value: 'LEG', label: 'Free leg' },
  { value: 'BOT', label: 'vs Bot' },
];
const RANGES = [
  { value: '20-50', label: '20-50' },
  { value: '50-100', label: '50-100' },
  { value: '100-170', label: '100-170' },
  { value: 'custom', label: 'Custom' },
];
const OUTS: { value: CheckoutMode; label: string }[] = [
  { value: 'DOUBLE_OUT', label: 'Double out' },
  { value: 'SINGLE_DOUBLE_OUT', label: 'Single or double out' },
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
export function PracticePage({ onStarted }: { onStarted?: (id: string, pin: string) => void }) {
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
  const [randomDarts, setRandomDarts] = useState('10');
  const [rings, setRings] = useState({ s: false, d: true, t: true });
  const [doubleChance, setDoubleChance] = useState('25');
  const [tripleChance, setTripleChance] = useState('75');
  const [perTarget, setPerTarget] = useState(3);
  const [usefulTrebles, setUsefulTrebles] = useState(true);
  const [anyRing, setAnyRing] = useState(false);
  const [visuals, setVisuals] = useState(false);
  const [stripTargets, setStripTargets] = useState(() => localStorage.getItem('practice-strip') !== 'ticks');
  const [stripDarts, setStripDarts] = useState(() => localStorage.getItem('practice-strip-empty') !== 'number');
  const [board, setBoard] = useBoardPref();
  const [startingScore, setStartingScore] = useState<301 | 501 | 701>(501);
  const [session, setSession] = useState<DrillSession | null>(null);
  const [botLevel, setBotLevel] = useState('3');
  const [botAvg, setBotAvg] = useState('60');
  const [botDoubles, setBotDoubles] = useState('23');
  const [botSd, setBotSd] = useState('30');
  const [firstTo, setFirstTo] = useState(3);
  const [starter, setStarter] = useState<'you' | 'bot' | 'coin'>('coin');
  const [onStage, setOnStage] = useState(false);
  const [paceStep, setPaceStep] = useState(2);
  const [botGame, setBotGame] = useState<BotGame | null>(null);
  const [statsMode, setStatsMode] = useState<CheckoutMode>('DOUBLE_OUT');
  const [hint, setHint] = useState(false);
  const [saved, setSaved] = useState(false);
  const keypad = useKeypadPrefs('MODIFIER');
  const liveId = useLiveTournamentId();

  useEffect(() => {
    if (!hostToken) return;
    api
      .listLibrary(hostToken)
      // Results of bot matches played on the scorer since the last visit.
      .then(async (items) => {
        const added = await syncBotMatches(api, hostToken).catch(() => []);
        return [...items.filter((i) => !added.some((a) => a.id === i.id)), ...added];
      })
      .then(setLibrary, (err) => setLoadError(describeLibraryError(err)));
  }, [api, hostToken]);

  const players = library.filter((i) => i.kind === 'PLAYER').sort((a, b) => a.name.localeCompare(b.name));
  const player = players.find((p) => p.id === playerId);
  const records = library.flatMap((i) => (i.kind === 'PRACTICE' && i.practice?.playerId === playerId ? [i.practice] : [])).sort((a, b) => b.finishedAt - a.finishedAt);

  const [lo, hi] = range === 'custom' ? [num(min, 1, 170, 20), num(max, 1, 170, 50)] : (range.split('-').map(Number) as [number, number]);
  const config: DrillConfig =
    kind === 'CLOCK'
      ? { kind }
      : kind === 'CHECKOUT'
        ? { kind, min: Math.min(lo, hi), max: Math.max(lo, hi), darts: num(darts, 1, 15, 3), mode: out, attempts: num(attempts, 1, 50, 10) }
        : kind === 'SCORING'
          ? { kind, target: target === 'TREBLES' ? 'TREBLES' : Number(target), visits: num(visits, 1, 30, 10) }
          : kind === 'RANDOM'
            ? { kind, darts: num(randomDarts, 1, 100, 10), perTarget, ...randomChances(rings, num(doubleChance, 0, 100, 25), num(tripleChance, 0, 100, 25)), ...(rings.t && usefulTrebles ? { trebleMin: MEANINGFUL_TREBLE } : {}), ...(rings.s && anyRing ? { anyRing } : {}) }
            : { kind: 'LEG', startingScore, mode: out };
  const ringCount = [rings.s, rings.d, rings.t].filter(Boolean).length;
  const changeRings = (next: typeof rings) => {
    const paired = (r: typeof rings) => !r.s && r.d && r.t;
    if (paired(next)) setTripleChance(String(100 - num(doubleChance, 0, 100, 25)));
    else if (paired(rings) && next.s) setTripleChance('25'); // leave room for singles
    setRings(next);
  };
  // Doubles + trebles without singles share 100%: typing one fills in the other.
  const setChance = (ring: 'd' | 't', raw: string) => {
    const v = raw.replace(/\D/g, '');
    (ring === 'd' ? setDoubleChance : setTripleChance)(v);
    if (!rings.s && rings.d && rings.t && v) (ring === 'd' ? setTripleChance : setDoubleChance)(String(100 - Math.min(100, Number(v))));
  };
  const overMix = config.kind === 'RANDOM' && config.doubleChance + (config.tripleChance ?? 0) > 100;
  const impossible = (config.kind === 'CHECKOUT' && finishableNumbers(config.min, config.max, config.darts, config.mode).length === 0) || (kind === 'RANDOM' && (ringCount === 0 || overMix));

  const view = useMemo(() => (session ? drillView(session) : null), [session]);

  const customAvg = num(botAvg, 15, 120, 60);
  const [sdLo, sdHi] = sdRange(customAvg);
  const botConfig: BotConfig = {
    kind: 'BOT',
    level: botLevel === 'custom' ? null : Number(botLevel),
    skill: botLevel === 'custom' ? { average: customAvg, doublePct: num(botDoubles, 1, 95, 23), sd: Math.min(sdHi, Math.max(sdLo, num(botSd, 0, 80, 30))) } : BOT_LEVELS[Number(botLevel)]!.skill,
    startingScore,
    mode: out,
    firstTo,
    botStarts: starter === 'bot',
    tossed: starter === 'coin',
    pace: BOT_PACES[paceStep]!.pace,
  };

  const start = () => {
    setSaved(false);
    setHint(false);
    // Restart and Play again keep the running match's settings; from the setup screen there is none.
    if (kind === 'BOT') setBotGame((g) => newBotGame(g?.config ?? botConfig));
    else setSession(newDrill(config));
  };
  const startOnStage = () => {
    void run(async () => {
      if (!hostToken || !player) return;
      const id = `${BOT_MATCH_PREFIX}${createId().slice(0, 8).toLowerCase()}`;
      const pin = randomPin();
      await createLiveMatch(api, hostToken, botMatchState({ id, createdAt: Date.now(), config: botConfig, player }), pin, getClientId());
      onStarted?.(id, pin);
    }, describeControlError);
  };
  const saveBot = () => {
    if (!hostToken || !botGame || !player) return;
    const practice = botPracticeRecord(botGame.config, botRecord(botGame), player, Date.now());
    void run(async () => {
      const item: LibraryItem = { id: createId('lib'), kind: 'PRACTICE', name: `${player.name} · ${practice.label}`, practice };
      await api.saveLibrary(hostToken, [item]);
      setLibrary((all) => [...all, item]);
      setSaved(true);
    }, describeControlError);
  };

  if (botGame) {
    return (
      <BotMatch
        game={botGame}
        setGame={setBotGame}
        playerName={player?.name ?? 'You'}
        keypad={keypad}
        onRestart={start}
        onBack={() => setBotGame(null)}
        onSave={player && botGameView(botGame).done ? saveBot : null}
        saved={saved}
        busy={busy}
        error={error}
      />
    );
  }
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
    const showBoard = board && !view.done;
    // A checkout route is only lit once the player asked to see it.
    const aims = view.hint && !hint ? [] : view.aim;
    return (
      <div className={PLAY_SCREEN}>
        {liveId && (
          <TournamentScope tournamentId={liveId}>
            <PracticeBroadcast session={session} />
          </TournamentScope>
        )}
        <div className={PLAY_TOP}>
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-32 truncate font-display tracking-wide uppercase sm:text-lg">
            {player?.name ?? 'Practice'} · {drillLabel(session.config)}
          </p>
          <Button size="sm" icon={Target} aria-label={board ? 'Hide board' : 'Board'} aria-pressed={board} onClick={() => setBoard(!board)}><span className="hidden sm:inline short:hidden">{board ? 'Hide board' : 'Board'}</span></Button>
          <Button size="sm" icon={RotateCcw} aria-label="Restart" onClick={start}><span className="hidden sm:inline short:hidden">Restart</span></Button>
          <Button size="sm" onClick={() => setSession(null)}>Back</Button>
          {/* AutoDarts runs on the laptop, so phones do not get the button. */}
          <div className="max-sm:w-full max-sm:pointer-coarse:hidden short:pointer-coarse:hidden">
            {/* Drills count darts one by one; only legs and scoring need every visit to have three. */}
            <PracticeBoard
              turn={(clear) => (view.done ? null : clear && view.thrown.length && ['LEG', 'SCORING'].includes(session.config.kind) ? 'incomplete' : 'drill')}
              score={(dart) => flushSync(() => setSession((s) => s && drillThrow(s, dart)))}
            />
          </div>
        </div>
        <div className={`surface flex items-center justify-center gap-4 p-2 sm:p-4 short:p-2 ${showBoard ? 'max-lg:flex-row' : ''} flex-col`}>
          {showBoard && <Dartboard aims={aims} className="w-28 shrink-0 sm:w-52 lg:hidden short:hidden" />}
          <div className="min-w-0 space-y-2 text-center">
          <p className="font-display text-6xl leading-none sm:text-7xl short:text-5xl font-bold tabular-nums">{view.prompt}</p>
          <p className="text-sm text-text-muted">{view.detail}</p>
          {session.config.kind === 'RANDOM' ? (
            <DartStrip
              per={session.config.perTarget ?? 1}
              history={view.history ?? []}
              total={session.config.darts * (session.config.perTarget ?? 1)}
              targets={stripTargets}
              darts={stripDarts}
            />
          ) : (
          <div className="flex flex-wrap justify-center gap-2">
            {Array.from({ length: session.config.kind === 'CHECKOUT' ? session.config.darts : 3 }, (_, i) => i).map((i) => {
              const mark = view.marks?.[i];
              if (mark !== undefined) {
                return (
                  <span key={i} aria-label={mark ? 'Hit' : 'Miss'} className={`flex h-10 w-12 sm:w-16 items-center justify-center rounded-md border-2 ${mark ? 'border-accent-success bg-accent-success/20 text-accent-success' : 'border-accent-danger bg-accent-danger/20 text-accent-danger'}`}>
                    {mark ? <Check size={24} strokeWidth={3} /> : <X size={24} strokeWidth={3} />}
                  </span>
                );
              }
              return (
                <span key={i} className={`flex h-10 w-12 sm:w-16 items-center justify-center rounded-md border font-mono text-lg font-bold ${view.thrown[i] ? 'border-accent-info/70 bg-accent-info/10' : 'border-dashed border-border-strong text-text-muted'}`}>
                  {view.thrown[i] ? dartLabel(view.thrown[i]!) : i + 1}
                </span>
              );
            })}
          </div>
          )}
          {view.hint && (
            <p className="text-sm">
              {hint ? <span className="font-mono text-accent-gold">{view.hint}</span> : (
                <Button size="sm" variant="ghost" icon={Lightbulb} onClick={() => setHint(true)}>Show a route</Button>
              )}
            </p>
          )}
          </div>
        </div>
        {!view.done && session.config.kind === 'LEG' && (
          <VisitTotalInput
            remaining={Number(view.prompt)}
            mode={session.config.mode}
            disabled={view.thrown.length > 0}
            onDarts={(darts) => setSession((s) => s && darts.reduce(drillThrow, s))}
          />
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
          <div className={PLAY_KEYPAD}>
            <div className="surface max-h-[36rem] max-w-3xl flex-1 p-2 sm:p-3 short:p-2" style={keypadHeight(keypad.layout)}>
              <DartKeypad
                layout={keypad.layout}
                stickyModifier={keypad.prefs.stickyModifier}
                bullLabels={keypad.bullLabels}
                onDart={(segment, multiplier) => setSession((s) => s && drillThrow(s, { segment, multiplier }))}
                onUndo={() => setSession((s) => s && drillUndo(s))}
                canUndo={session.darts.length > 0}
              />
            </div>
            {showBoard && <Dartboard aims={aims} className="hidden max-h-[26rem] shrink-0 lg:block" />}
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
            <Field label="Darts per attempt (1-15)">{() => <TextInput aria-label="Darts per attempt" inputMode="numeric" className="w-24!" value={darts} onChange={(e) => setDarts(e.target.value.replace(/\D/g, ''))} />}</Field>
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
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4">
            <Field label="Targets (1-100)">{() => <TextInput aria-label="Random targets" inputMode="numeric" className="w-24!" value={randomDarts} onChange={(e) => setRandomDarts(e.target.value.replace(/\D/g, ''))} />}</Field>
            <Field label="Darts at each target">{() => <SegmentedControl ariaLabel="Darts at each target" value={perTarget} options={[3, 2, 1].map((n) => ({ value: n, label: String(n) }))} onChange={setPerTarget} />}</Field>
          </div>
          <div className="max-w-md">
            <Toggle label="Singles" checked={rings.s} onChange={(s) => changeRings({ ...rings, s })} />
            <Toggle label="Doubles" checked={rings.d} onChange={(d) => changeRings({ ...rings, d })} />
            <Toggle label="Trebles" checked={rings.t} onChange={(t) => changeRings({ ...rings, t })} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => changeRings({ s: true, d: false, t: false })}>Only singles</Button>
            <Button size="sm" onClick={() => changeRings({ s: false, d: true, t: false })}>Only doubles</Button>
            <Button size="sm" onClick={() => changeRings({ s: false, d: false, t: true })}>Only trebles</Button>
          </div>
          {config.kind === 'RANDOM' && (rings.d || rings.t) && (
            <div className="flex flex-wrap items-end gap-4">
              {rings.d && <Field label="Doubles (%)">{() => <TextInput aria-label="Chance of a double" inputMode="numeric" className="w-24!" disabled={ringCount === 1} value={ringCount === 1 ? '100' : doubleChance} onChange={(e) => setChance('d', e.target.value)} />}</Field>}
              {rings.t && <Field label="Trebles (%)">{() => <TextInput aria-label="Chance of a treble" inputMode="numeric" className="w-24!" disabled={ringCount === 1} value={ringCount === 1 ? '100' : tripleChance} onChange={(e) => setChance('t', e.target.value)} />}</Field>}
              {rings.s && ringCount > 1 && <p className="pb-3 text-sm text-text-muted">Singles: {Math.max(0, 100 - config.doubleChance - (config.tripleChance ?? 0))}%</p>}
            </div>
          )}
          {ringCount === 0 && <Notice tone="danger">Pick at least one of singles, doubles or trebles.</Notice>}
          {overMix && <Notice tone="danger">Doubles and trebles add up to more than 100%.</Notice>}
          {rings.s && (
            <div className="max-w-md">
              <Toggle label="Double or treble also hits a single" checked={anyRing} onChange={setAnyRing} />
              <p className="text-sm text-text-muted">On a single target, the double or treble of that number counts too, and every hit scores points: single 1, double 2, treble 3.</p>
            </div>
          )}
          {!visuals && <Button size="sm" icon={Palette} onClick={() => setVisuals(true)}>Edit visuals</Button>}
          {visuals && (
            <div className="surface max-w-md p-3">
              <Toggle label="Show the target in each box (off: tick or cross)" checked={stripTargets} onChange={(v) => { localStorage.setItem('practice-strip', v ? 'targets' : 'ticks'); setStripTargets(v); }} />
              <Toggle label="Dart icon in boxes not thrown yet (off: dart number)" checked={stripDarts} onChange={(v) => { localStorage.setItem('practice-strip-empty', v ? 'dart' : 'number'); setStripDarts(v); }} />
              <Button size="sm" variant="ghost" onClick={() => setVisuals(false)}>Done</Button>
            </div>
          )}
          {rings.t && (
            <div className="max-w-md">
              <Toggle label="Only useful trebles (T7-T20)" checked={usefulTrebles} onChange={setUsefulTrebles} />
              <p className="text-sm text-text-muted">T1-T6 are worth 18 or less, the same as a single you would aim at instead. Doubles always use 1-20: you may need to finish on any of them.</p>
            </div>
          )}
          <p className="text-sm text-text-muted">Each target is a random number in one of the rings you picked. After {perTarget === 1 ? 'every dart' : `${perTarget} darts`} the next target comes up. {rings.s && anyRing ? 'Doubles and trebles need the exact ring; singles take any ring of the number.' : 'Only the exact ring counts as a hit.'}</p>
        </div>
      )}
      {kind === 'LEG' && (
        <div className="space-y-4">
          <Field label="Start from">{() => <SegmentedControl ariaLabel="Start from" value={startingScore} options={([301, 501, 701] as const).map((n) => ({ value: n, label: String(n) }))} onChange={setStartingScore} />}</Field>
          <Field label="Finish with">{() => <SegmentedControl ariaLabel="Free leg finish" value={out} options={OUTS} onChange={setOut} />}</Field>
        </div>
      )}
      {kind === 'BOT' && (
        <div className="space-y-4">
          <Field label="Opponent">{() => <BotPicker value={botLevel} onChange={setBotLevel} records={records.flatMap((r) => (r.bot && r.bot.mode === out ? [r.bot] : []))} />}</Field>
          {botLevel === 'custom' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-4">
                <Field label="3-dart average">{() => <TextInput aria-label="Bot average" inputMode="numeric" className="w-24!" value={botAvg} onChange={(e) => setBotAvg(e.target.value.replace(/\D/g, ''))} />}</Field>
                <Field label="Doubles hit (%)">{() => <TextInput aria-label="Bot doubles" inputMode="numeric" className="w-24!" value={botDoubles} onChange={(e) => setBotDoubles(e.target.value.replace(/\D/g, ''))} />}</Field>
                <Field label={`Visit spread (${sdLo}-${sdHi})`}>{() => <TextInput aria-label="Bot visit spread" inputMode="numeric" className="w-24!" value={botSd} onChange={(e) => setBotSd(e.target.value.replace(/\D/g, ''))} />}</Field>
              </div>
              <p className="text-sm text-text-muted">
                Visit spread is how far the bot's visits wander from its average (standard deviation). Low: steady scores close to the average. High: big visits mixed with bad ones. Even a steady thrower scatters a bit, so the range depends on the average.
              </p>
            </div>
          )}
          <Field label="Start from">{() => <SegmentedControl ariaLabel="Bot match start from" value={startingScore} options={([301, 501, 701] as const).map((n) => ({ value: n, label: String(n) }))} onChange={setStartingScore} />}</Field>
          <Field label="Finish with">{() => <SegmentedControl ariaLabel="Bot match finish" value={out} options={OUTS} onChange={setOut} />}</Field>
          <Field label="First to (legs)">{() => <SegmentedControl ariaLabel="First to" value={firstTo} options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: n, label: String(n) }))} onChange={setFirstTo} />}</Field>
          <Field label="Throws first">{() => <SegmentedControl ariaLabel="Throws first" value={starter} options={[{ value: 'coin', label: 'Coin toss' }, { value: 'you', label: player?.name ?? 'You' }, { value: 'bot', label: 'Bot' }]} onChange={setStarter} />}</Field>
          <p className="text-sm text-text-muted">Legs alternate who throws first.</p>
          <Field label={`Bot speed: ${BOT_PACES[paceStep]!.label}`}>
            {() => (
              <input
                type="range"
                aria-label="Bot speed"
                aria-valuetext={BOT_PACES[paceStep]!.label}
                min={0}
                max={BOT_PACES.length - 1}
                step={1}
                value={paceStep}
                onChange={(e) => setPaceStep(Number(e.target.value))}
                className="w-full max-w-md accent-[var(--accent-gold)]"
              />
            )}
          </Field>
          {onStarted && (
            <Toggle
              label="Play on the scorer and stage"
              description={player ? 'Starts a live match: you score on the scorer tablet, which throws the bot\'s darts too, and the stage shows it. The result goes to these practice stats (not the match history) when you open Practice again.' : 'Pick a player first: the result is saved to them.'}
              checked={onStage && !!player}
              disabled={!player}
              onChange={setOnStage}
            />
          )}
        </div>
      )}
      <Button variant="primary" icon={Play} disabled={impossible} busy={busy && kind === 'BOT' && onStage} onClick={kind === 'BOT' && onStage && player ? startOnStage : start}>
        {kind === 'BOT' && onStage && player ? 'Start on the scorer' : 'Start'}
      </Button>
      {kind === 'BOT' && onStage && error && <Notice tone="danger">{error}</Notice>}

      {player && (
        <section className="space-y-3">
          {records.length === 0 ? (
            <>
              <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">{player.name}: best results</h3>
              <p className="text-sm text-text-muted">Nothing saved yet.</p>
            </>
          ) : (
            <>
              {records.some((r) => !r.bot) && (
                <>
                  <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">{player.name}: best results</h3>
                  <ul className="space-y-1 text-sm">
                    {bestRecords(records.filter((r) => !r.bot)).map((r) => (
                      <li key={r.label} className="flex justify-between gap-3 rounded bg-bg-elevated/60 px-3 py-1.5">
                        <span>{r.label}</span>
                        <strong>{r.headline}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <BotStats records={records.flatMap((r) => (r.bot ? [r.bot] : []))} mode={statsMode} onMode={setStatsMode} />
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

/** Your record against each bot level in one finish mode, plus all bots combined. */
function BotStats({ records, mode, onMode }: { records: BotRecord[]; mode: CheckoutMode; onMode: (m: CheckoutMode) => void }) {
  if (records.length === 0) return null;
  const inMode = records.filter((r) => r.mode === mode);
  const rows: [string, BotRecord[]][] = [
    ...BOT_LEVELS.map((l, i): [string, BotRecord[]] => [`${i + 1}. ${l.name}`, inMode.filter((r) => r.level === i)]),
    ['Custom', inMode.filter((r) => r.level === null)] as [string, BotRecord[]],
  ].filter(([, rs]) => rs.length > 0);
  const line = (name: string, rs: BotRecord[], strong = false) => {
    const t = botTotals(rs);
    return (
      <tr key={name} className={strong ? 'border-t border-border-subtle font-semibold' : ''}>
        <td className="py-1 pr-3">{name}</td>
        <td className="py-1 pr-3 tabular-nums">{t.wins}-{t.matches - t.wins}</td>
        <td className="py-1 pr-3 tabular-nums">{t.legsFor}-{t.legsAgainst}</td>
        <td className="py-1 pr-3 tabular-nums">{t.average.toFixed(1)}</td>
        <td className="py-1 tabular-nums">{t.checkoutPct === null ? '-' : `${t.checkoutPct.toFixed(0)}%`}</td>
      </tr>
    );
  };
  return (
    <div className="space-y-2">
      <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">Against the bot</h3>
      <SegmentedControl ariaLabel="Bot stats finish mode" value={mode} options={OUTS} onChange={onMode} />
      {rows.length === 0 ? <p className="text-sm text-text-muted">No bot matches with this finish yet.</p> : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-text-muted uppercase">
              <th className="pr-3">Bot</th>
              <th className="pr-3">Matches</th>
              <th className="pr-3">Legs</th>
              <th className="pr-3">Your avg</th>
              <th>Checkout %</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, rs]) => line(name, rs))}
            {rows.length > 1 && line('All bots combined', inMode, true)}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Several darts per target: the darts at the current target. 1 dart per target: the last 10 darts as hit/miss boxes (or the targets in green/red), the next one highlighted. */
function DartStrip({ history, total, per, targets, darts }: { history: { target: string; hit: boolean }[]; total: number; per: number; targets: boolean; darts: boolean }) {
  const n = history.length;
  const start = per > 1 ? Math.floor(n / per) * per : Math.max(0, Math.min(n + 1, total) - 10);
  const slots = Array.from({ length: Math.max(0, Math.min(per > 1 ? per : 10, total - start)) }, (_, i) => start + i);
  return (
      <div className="flex flex-wrap justify-center gap-2">
        {slots.map((i) => {
          const h = history[i];
          const tone = !h ? (i === n ? 'border-2 border-accent-gold bg-accent-gold/10' : 'border border-dashed border-border-strong text-text-muted') : h.hit ? 'border-2 border-accent-success bg-accent-success/20 text-accent-success' : 'border-2 border-accent-danger bg-accent-danger/20 text-accent-danger';
          return (
            <span key={i} aria-label={h ? `Dart ${i + 1}: ${h.target} ${h.hit ? 'hit' : 'miss'}` : `Dart ${i + 1}`} className={`flex h-10 w-12 items-center justify-center rounded-md font-mono text-lg font-bold sm:w-16 ${tone}`}>
              {h ? (targets ? h.target : h.hit ? <Check size={24} strokeWidth={3} /> : <X size={24} strokeWidth={3} />) : darts ? <DartIcon className="h-7 w-7 opacity-60 grayscale" /> : per > 1 ? i - start + 1 : i + 1}
            </span>
          );
        })}
      </div>
  );
}

/** Doubles and trebles % from the rings picked: one ring = all of it; doubles + trebles without singles share 100%. */
function randomChances(rings: { s: boolean; d: boolean; t: boolean }, d: number, t: number): { doubleChance: number; tripleChance: number } {
  if (!rings.s && rings.d && rings.t) return { doubleChance: d, tripleChance: 100 - d };
  if (!rings.s && rings.d) return { doubleChance: 100, tripleChance: 0 };
  if (!rings.s && rings.t) return { doubleChance: 0, tripleChance: 100 };
  return { doubleChance: rings.d ? d : 0, tripleChance: rings.t ? t : 0 };
}


const pick = ({ headline, stats, metric, lowerIsBetter }: { headline: string; stats: [string, string][]; metric: number; lowerIsBetter: boolean }) => ({ headline, stats, metric, lowerIsBetter });
