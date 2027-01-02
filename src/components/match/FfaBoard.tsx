import { useIsPhone } from '../../pages/scorer/PhoneScorer.tsx';
import { Crosshair, Skull, Trophy } from 'lucide-react';
import { checkoutLines } from '../../engine/checkout.ts';
import { DEFAULT_RULES } from '../../engine/defaults.ts';
import type { FinishType } from '../../engine/types.ts';
import { Avatar } from '../ui.tsx';
import { FfaBullPanel } from './FfaBull.tsx';
import type { BullDart } from '../../engine/bullOff.ts';
import { FfaWheelPanel, useRecent } from './FfaWheel.tsx';
import { Route, TITLE } from './CheckoutRoutes.tsx';
import type { ReactNode } from 'react';
import { ffaHandicaps, ffaLabels, ffaOut, ffaRanking, ffaScore, ffaView, wheelSeconds, type FfaGame, type FfaView } from '../../engine/ffa.ts';
import { ffaWhere, legName } from '../../engine/ffaGames.ts';
import { tennisStats } from '../../engine/tennisStats.ts';
import { BossStrip, LifeBar } from './BossBoard.tsx';
import { GearIcons, ItemLegend, RelicIcons, RelicList } from './GameIcon.tsx';
import { dartLabel, type Multiplier } from '../../engine/scoring.ts';
import { useKeypadPrefs } from '../../hooks/useKeypadPrefs.ts';
import { DartKeypad } from './DartKeypad.tsx';
import { TennisBall } from './TennisBall.tsx';
import { TennisDots, TennisStats } from './TennisStats.tsx';

/** One dot per leg needed to win, filled for the legs won. Nothing for a single-leg game. */
function LegDots({ game, won, vertical = false, active = false }: { game: FfaGame; won: number; vertical?: boolean; active?: boolean }) {
  const need = game.config.legsToWin;
  // Tennis has its own (TennisDots).
  if (need < 2 || game.config.game === 'TENNIS') return null;
  return (
    <span className={`flex gap-1 ${vertical ? 'flex-col' : ''}`} role="img" aria-label={`${won} of ${need} legs`}>
      {Array.from({ length: need }, (_, k) => (
        <span key={k} className={`size-2.5 rounded-full border ${active ? 'border-slate-900' : 'border-accent-gold'} ${k < won ? (active ? 'bg-slate-900' : 'bg-accent-gold') : ''}`} />
      ))}
    </span>
  );
}

/** The darts of this visit: three, or two under a curse. */
const slots = (view: FfaView): number[] => Array.from({ length: view.slots ?? 3 }, (_, d) => d);

/** What stands under the score: the damage to the monster, where averages say nothing. Nothing in tennis. */
const underScore = (game: FfaGame, view: FfaView, i: number): string =>
  view.boss ? `${view.boss.damage[i]} damage` : game.config.game === 'TENNIS' ? '' : `Avg ${view.stats[i]!.average.toFixed(1)}`;

/** Tennis: the ball beside the server. Killer: the player's number, red with a skull once they are a killer. Ludo: points for sending others back. As big as the text around it. */
export function PlayerBadge({ view, i }: { view: FfaView; i: number }) {
  if (view.server === i) return <TennisBall label="Serves" />;
  const b = view.badges?.[i];
  if (!b) return null;
  return (
    <span role="img" aria-label={b.label} className={`inline-flex shrink-0 items-center gap-[0.15em] rounded-md px-[0.3em] font-display leading-tight font-bold tabular-nums ${b.skull ? 'bg-red-600 text-white' : 'bg-slate-700 text-white'}`}>
      {b.skull && <Skull className="size-[0.8em]" aria-hidden />}{b.text}
    </span>
  );
}

/** Ludo: the points that send this player back to 0 (orange when one dart can do it), or a green house while they are safe. As big as the text around it. */
export function TargetTag({ view, i }: { view: FfaView; i: number }) {
  const target = view.targets?.[i];
  if (!target) return null;
  if (target === 'SAFE') {
    return (
      <svg role="img" aria-label="Safe under 30" viewBox="0 0 24 24" className="inline-block size-[1.2em] shrink-0 fill-green-600 stroke-green-900" strokeWidth="1.5" strokeLinejoin="round">
        <path d="M4 12.5V21h16v-8.5M1.5 12.5 12 3l10.5 9.5z" />
      </svg>
    );
  }
  return (
    <span role="img" aria-label={`${target.points} sends this player back to 0`} className={`inline-flex shrink-0 items-center gap-[0.2em] rounded-md px-[0.3em] font-display leading-tight font-bold text-slate-900 tabular-nums ${target.oneDart ? 'bg-amber-400' : 'bg-slate-300'}`}>
      <Crosshair className="size-[0.85em]" aria-hidden />{target.points}
    </span>
  );
}

/** Players with their own start or finish. Nothing without handicaps. */
export function FfaHandicaps({ game }: { game: FfaGame }) {
  const text = ffaHandicaps(game.config);
  return text ? <p className="line-clamp-2 text-sm text-text-muted">Handicap: {text}</p> : null;
}

/** Free-for-all scoreboard: one card per player. `xl` is the stage size. */
export function FfaBoard({ game, size = 'md', routes }: { game: FfaGame; size?: 'md' | 'xl'; routes?: readonly FinishType[] }) {
  const view = ffaView(game);
  const xl = size === 'xl';
  const done = view.winner !== null;
  // Only X01, Killer and Ludo have a last visit worth showing.
  const plain = !view.boss && game.config.game !== 'TENNIS';
  const n = ffaLabels(game.config).length;
  // Past 4 players the stage goes to two rows with smaller cards.
  const many = n > 4;
  return (
    <div
      className={`grid gap-3 ${xl ? 'flex-1 content-center gap-6' : ffaLabels(game.config).length === 2 ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}
      // The stage always fits every player in one row.
      style={xl ? { gridTemplateColumns: `repeat(${many ? Math.ceil(n / 2) : n}, minmax(0, 1fr))` } : undefined}
    >
      {view.boss && <BossStrip boss={view.boss} size={size} />}
      {ffaLabels(game.config).map((name, i) => {
        const active = !done && view.current === i;
        const last = view.lastVisit[i];
        return (
          <div key={i} aria-current={active} className={`surface space-y-1 p-3 text-center ${xl ? (many ? 'space-y-2 p-5' : 'space-y-3 p-8') : ''} ${active ? '!bg-sky-100 text-slate-900 ring-2 ring-sky-300' : ''} ${done && view.winner === i && view.boss?.won !== false ? 'ring-4 ring-accent-success' : ''}`}>
            <TennisDots game={game} view={view} i={i} className={xl ? 'text-3xl' : 'text-xs'} />
            {/* The line is always there, so the cards do not jump. */}
            {view.targets && <div className={`flex items-center justify-center ${xl ? 'h-16 text-5xl' : 'h-7 text-xl'}`}><TargetTag view={view} i={i} /></div>}
            <div className="flex items-center justify-center gap-2">
              {game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]) && <Avatar name={name} src={game.config.avatars?.[i] ?? null} size={xl ? (many ? 72 : 120) : 44} />}
              <LegDots game={game} won={view.legsWon[i]!} vertical active={active} />
            </div>
            <p className={`truncate font-display tracking-wide uppercase ${xl ? (many ? 'py-1 text-3xl' : 'py-1 text-4xl') : 'text-sm'}`}><PlayerBadge view={view} i={i} /> {name} <GearIcons view={view} i={i} /></p>
            <p className={`font-display leading-none font-bold tabular-nums ${xl ? (many ? 'text-[7rem]' : String(ffaScore(view, i)).length > 3 ? 'text-[6rem]' : 'text-[10rem]') : ffaScore(view, i) === 'DOWN' ? 'text-4xl' : 'text-6xl'}`}>{ffaScore(view, i)}</p>
            <LifeBar boss={view.boss} i={i} className={xl ? 'h-8' : 'h-2'} />
            <p className={`${active ? '' : 'text-text-muted'} ${xl ? (many ? 'text-xl' : 'text-2xl') : 'text-xs'}`}>
              {game.config.legsToWin < 2 && plain && <>{legName(game.config)}s {view.legsWon[i]} · </>}{underScore(game, view, i)}
              {last && plain && <> · last {last.bust ? 'BUST' : last.scored}</>}
            </p>
            {!!view.boss?.relics?.[i]!.length && <p className={xl ? 'text-4xl' : 'text-xl'}><RelicIcons own={view.boss.relics[i]} className="justify-center" /></p>}
            {active && (
              <>
              <div className="flex justify-center gap-1 pt-1">
                {slots(view).map((d) => (
                  <span key={d} className={`flex items-center justify-center rounded-md border font-mono font-bold ${xl ? (many ? 'h-12 w-20 text-xl' : 'h-14 w-24 text-2xl') : 'h-8 w-14 text-sm'} ${view.visit[d] ? 'border-slate-900/60 bg-white' : 'border-dashed border-slate-900/40'}`}>
                    {view.visit[d] ? dartLabel(view.visit[d]!) : d + 1}
                  </span>
                ))}
              </div>
              {view.hint && <p className={`font-semibold ${xl ? 'text-2xl' : 'text-sm'}`}>{view.hint}</p>}
              {routes?.length !== 0 && view.remaining[i]! <= 170 && (
                <div className="flex flex-col items-center gap-1 pt-1">
                  {checkoutLines(view.remaining[i]!, 3 - view.visit.length, ffaOut(game.config, i), DEFAULT_RULES.specialRules, routes).map((l) => (
                    <Route key={l.type} labels={l.route.labels} title={TITLE[l.type]} tone="white" xl={xl && !many} />
                  ))}
                </div>
              )}
              </>
            )}
          </div>
        );
      })}
      <div className="col-span-full empty:hidden"><ItemLegend view={view} className={xl ? 'text-3xl' : 'text-sm'} /></div>
      {!xl && <div className="col-span-full empty:hidden"><RelicList relics={view.boss?.relics?.flat() ?? []} title="What the items do" /></div>}
    </div>
  );
}

/** Winner line and per-player table, once the game is decided. In tennis the statistics so far, which the stage shows after each game. */
export function FfaResults({ game, size = 'md', children }: { game: FfaGame; size?: 'md' | 'xl'; children?: ReactNode }) {
  const view = ffaView(game);
  // Tennis has its statistics all along, from the first finished point.
  const tennis = game.config.game === 'TENNIS' ? tennisStats(game.config, view) : null;
  if (view.winner === null && !tennis?.games.length) return null;
  const { boss } = view;
  const xl = size === 'xl';
  return (
    <div className={`surface space-y-3 p-4 ${xl ? `mx-auto w-full p-8 ${tennis ? 'max-w-[104rem] space-y-4 text-[2.2rem]' : `max-w-5xl ${ffaLabels(game.config).length > 4 ? 'space-y-3 text-xl' : 'space-y-6 text-3xl'}`}` : ''}`}>
      <p className={`flex items-center gap-2 font-display ${xl ? 'text-6xl' : 'text-2xl'}`}>
        {view.winner !== null && <Trophy className={xl ? 'size-14 text-accent-gold' : 'size-6 text-accent-gold'} aria-hidden />}
        {boss ? (boss.won ? 'You win together!' : `The ${boss.monster?.name.toLowerCase() ?? 'dungeon'} wins`)
          : view.winner !== null ? `${ffaLabels(game.config)[view.winner]} wins`
          : view.legs[view.leg]!.length ? 'So far' : <>{view.lastCompleted!.visit.call}<span className="ml-auto flex items-center gap-2 text-[0.6em]"><TennisBall /> {ffaLabels(game.config)[view.current]} serves</span></>}
      </p>
      {tennis ? <TennisStats game={game} view={view} stats={tennis} /> : <table className={`w-full ${xl ? '' : 'text-sm'}`}>
        <thead className={`text-left text-text-muted uppercase ${xl ? 'text-xl' : 'text-xs'}`}>
          <tr><th>Player</th>{boss ? <th>Damage</th> : <th>{legName(game.config)}s</th>}{!boss && <><th>Average</th><th>Best visit</th></>}<th>Darts</th></tr>
        </thead>
        <tbody>
          {(boss ? view.finishers[0]! : ffaRanking(view)).map((i, k) => (
            <tr key={i}>
              <td>{k + 1}. {ffaLabels(game.config)[i]}</td>
              <td>{boss ? boss.damage[i] : view.stats[i]!.legs}</td>
              {!boss && <><td>{view.stats[i]!.average.toFixed(1)}</td><td>{view.stats[i]!.highestVisit}</td></>}
              <td>{view.stats[i]!.darts}</td>
            </tr>
          ))}
        </tbody>
      </table>}
      {children}
    </div>
  );
}

/** Board, then the keypad (or the result once decided). `resultActions` are the buttons shown under the result. `compact` is the all-on-one-screen scorer look. */
export type FfaLook = 'normal' | 'compact' | 'focus';

/** `waiting`: remote play, not this phone's turn (the keypad is locked and says who is up). `canUndo` overrides the default. */
export function FfaPlay({ game, routes, look = 'normal', onSpin, onSkip, onBull, onDart, onUndo, resultActions, waiting, canUndo, undoLabel, notice }: { game: FfaGame; routes?: readonly FinishType[]; look?: FfaLook; onSpin?: () => void; onSkip?: () => void; onBull?: (d: BullDart) => void; onDart: (segment: number, multiplier: Multiplier) => void; onUndo: () => void; resultActions: ReactNode; waiting?: string; canUndo?: boolean; undoLabel?: string; notice?: ReactNode }) {
  const compact = look !== 'normal';
  const phone = useIsPhone();
  const keypad = useKeypadPrefs(compact && !phone ? 'STACKED_ROWS' : 'MODIFIER', phone ? 'numbers' : undefined);
  const turning = useRecent(game.config.spin?.at, wheelSeconds(game.config) * 1000 + 2500);
  const view = ffaView(game);
  const keys = <DartKeypad layout={keypad.layout} stickyModifier={keypad.prefs.stickyModifier} bullLabels={keypad.bullLabels} onDart={onDart} onUndo={onUndo} disabled={!!waiting} canUndo={canUndo ?? game.darts.length > 0} undoLabel={undoLabel} />;
  const pad = waiting || notice ? (
    <div className="flex min-h-0 flex-col gap-2">
      {waiting && <p role="status" className="rounded-md bg-accent-info/15 px-3 py-2 text-center font-semibold">Waiting for {waiting} to throw</p>}
      {notice}
      {keys}
    </div>
  ) : (
    keys
  );
  if (game.config.bullOff) return <FfaBullPanel game={game} onBull={onBull} onUndo={onUndo} onSkip={onSkip} waiting={waiting} />;
  // The wheel stays up while it turns and for a moment after, then the keypad takes over.
  if (view.pendingStart || turning) return <FfaWheelPanel game={game} size={compact ? 280 : 360} onSpin={onSpin} onSkip={onSkip} />;
  if (compact && view.winner === null) return look === 'focus' ? <FfaFocus game={game} routes={routes} onDart={onDart} pad={pad} /> : <FfaCompact game={game} routes={routes} onDart={onDart} pad={pad} />;
  return (
    <div className="space-y-4">
      {!compact && <FfaBoard game={game} routes={routes} />}
      {view.winner !== null ? (
        <>
          {compact && <FfaBoard game={game} />}
          <FfaResults game={game}>
            <div className="flex flex-wrap gap-2">{resultActions}</div>
          </FfaResults>
        </>
      ) : (
        <div className="space-y-2">
          <p className="text-center text-sm text-text-muted">
            {ffaWhere(game.config, view)}, {ffaLabels(game.config)[view.current]} to throw
          </p>
          <div className="surface mx-auto h-[26rem] max-w-3xl p-3">{pad}</div>
        </div>
      )}
    </div>
  );
}

const checkoutFor = (game: FfaGame, routes: readonly FinishType[] | undefined) => {
  const view = ffaView(game);
  const left = view.remaining[view.current]!;
  return routes?.length !== 0 && left <= 170 ? checkoutLines(left, 3 - view.visit.length, ffaOut(game.config, view.current), DEFAULT_RULES.specialRules, routes) : [];
};

/** The finishing routes of the player on the oche, in one row under the board. */
function RouteRow({ game, routes }: { game: FfaGame; routes?: readonly FinishType[] }) {
  const lines = checkoutFor(game, routes);
  if (!lines.length) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
      {lines.slice(0, 2).map((l) => <Route key={l.type} labels={l.route.labels} title={TITLE[l.type]} tone="white" xl={false} />)}
    </div>
  );
}

function VisitSlotsRow({ game }: { game: FfaGame }) {
  const view = ffaView(game);
  const { visit } = view;
  return (
    <div className="flex gap-1">
      {slots(view).map((d) => (
        <span key={d} className={`flex h-10 w-16 items-center justify-center rounded-md border font-mono text-lg font-bold ${visit[d] ? 'border-accent-info/70 bg-accent-info/10' : 'border-dashed border-border-strong text-text-muted'}`}>
          {visit[d] ? dartLabel(visit[d]!) : d + 1}
        </span>
      ))}
    </div>
  );
}

const nextPlayerKey = (view: ReturnType<typeof ffaView>, onDart: (segment: number, multiplier: Multiplier) => void) => (
  <button
    type="button"
    className="min-h-14 rounded-md bg-accent-gold font-display text-2xl tracking-wide text-text-inverse uppercase transition active:scale-[0.99]"
    onClick={() => Array.from({ length: (view.slots ?? 3) - view.visit.length }).forEach(() => onDart(0, 0))}
  >
    Next player
  </button>
);

/**
 * Everything on one screen for the tablet: the darts of this visit on top, every player as a column
 * (picture, name, score), the keypad below, the finishing route and a "Next player" key that fills the visit with misses.
 */
function FfaCompact({ game, routes, onDart, pad }: { game: FfaGame; routes?: readonly FinishType[]; onDart: (segment: number, multiplier: Multiplier) => void; pad: ReactNode }) {
  const view = ffaView(game);
  const n = ffaLabels(game.config).length;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 truncate font-display text-lg tracking-wide uppercase">
          {ffaWhere(game.config, view)} · <span className="text-sky-600">{ffaLabels(game.config)[view.current]}</span>
          {view.hint && <span className="font-sans text-base font-semibold normal-case"> · {view.hint}</span>}
        </p>
        <VisitSlotsRow game={game} />
      </div>
      {/* Beside the monster, so the keypad keeps its room. */}
      {view.boss ? <div className="flex items-center gap-2 max-sm:flex-col"><div className="min-w-0 flex-1 max-sm:w-full"><BossStrip boss={view.boss} /></div><ItemLegend view={view} className="text-sm sm:max-w-[45%]" short={view.items!.length > 4 ? 'always' : undefined} /></div> : <ItemLegend view={view} />}
      <div className="grid shrink-0 overflow-hidden rounded-md border border-border-subtle" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {ffaLabels(game.config).map((name, i) => {
          const active = view.current === i;
          return (
            <div key={i} aria-current={active} className={`flex min-w-0 flex-col items-center gap-0.5 border-r border-border-subtle p-1.5 text-center last:border-r-0 ${active ? 'bg-sky-100 text-slate-900' : 'bg-bg-elevated'}`}>
              <TennisDots game={game} view={view} i={i} className="w-full px-1 text-xs" />
              <div className="flex items-center gap-1.5">
                {game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]) && <Avatar name={name} src={game.config.avatars?.[i] ?? null} size={n > 5 ? 28 : 40} />}
                <LegDots game={game} won={view.legsWon[i]!} vertical active={active} />
              </div>
              <p className={`w-full truncate font-display tracking-wide uppercase ${n > 5 ? 'text-xs' : 'text-sm'}`}><PlayerBadge view={view} i={i} /> {name} <GearIcons view={view} i={i} /></p>
              <p className={`font-display leading-none font-bold tabular-nums ${n > 5 || view.gear ? 'text-3xl' : 'text-5xl'}`}>{ffaScore(view, i)}</p>
              <LifeBar boss={view.boss} i={i} className="h-1.5" />
              {/* With a monster or items above, this line would push the last key off the screen. */}
              {view.gear ? null : view.targets?.[i] ? <p className="h-5 text-sm"><TargetTag view={view} i={i} /></p> : <p className={`w-full truncate ${view.targets ? 'h-5' : ''} ${active ? '' : 'text-text-muted'} ${n > 5 ? 'text-[0.65rem]' : 'text-xs'}`}>{underScore(game, view, i)}</p>}
            </div>
          );
        })}
      </div>
      <div className={`flex-1 ${view.gear ? 'min-h-[21.5rem]' : 'min-h-[20rem]'}`}>{pad}</div>
      {!view.hint && <RouteRow game={game} routes={routes} />}
      {nextPlayerKey(view, onDart)}
    </div>
  );
}

/**
 * The thrower gets the screen: everyone else is one line of name, score, average and last visit on top;
 * below, the thrower's big card (score, this visit, the visits so far this leg) beside the keypad.
 */
function FfaFocus({ game, routes, onDart, pad }: { game: FfaGame; routes?: readonly FinishType[]; onDart: (segment: number, multiplier: Multiplier) => void; pad: ReactNode }) {
  const view = ffaView(game);
  const labels = ffaLabels(game.config);
  const me = view.current;
  const photo = (i: number, size: number) => game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]) ? <Avatar name={labels[i]!} src={game.config.avatars?.[i] ?? null} size={size} /> : null;
  const others = labels.map((_, i) => i).filter((i) => i !== me);
  const mine = (view.legs[view.leg] ?? []).filter((v) => v.player === me && v.complete).slice(-8).reverse();
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {view.boss && <BossStrip boss={view.boss} />}
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${others.length}, minmax(0, 1fr))` }}>
        {others.map((i) => (
          <div key={i} className="flex min-w-0 items-center gap-2 rounded-md bg-bg-elevated p-2">
            {photo(i, 44)}
            <LegDots game={game} won={view.legsWon[i]!} vertical />
            <div className="min-w-0 flex-1 leading-tight">
              <TennisDots game={game} view={view} i={i} className="text-xs">
                <p className="truncate font-display text-base tracking-wide uppercase"><PlayerBadge view={view} i={i} /> {labels[i]} <GearIcons view={view} i={i} /></p>
              </TennisDots>
              {/* Three hearts or three digits do not fit a narrow phone column at full size. */}
              <p className={`font-display text-4xl font-bold tabular-nums ${view.scores && others.length > 3 ? 'max-sm:text-[0.7rem]' : others.length > 4 ? 'max-sm:text-lg' : ''}`}>{ffaScore(view, i)}</p>
              <LifeBar boss={view.boss} i={i} className="h-1.5" />
              {view.targets?.[i] ? <p className="h-6 text-lg max-sm:text-xs"><TargetTag view={view} i={i} /></p> : <p className={`truncate text-sm text-text-muted ${view.targets ? 'h-6' : ''} ${view.gear ? 'max-lg:hidden' : ''}`}>{underScore(game, view, i)}{view.lastVisit[i] && !view.boss && game.config.game !== 'TENNIS' && <> · {view.lastVisit[i]!.bust ? 'BUST' : view.lastVisit[i]!.scored}</>}</p>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 lg:flex-row">
        <div className={`flex flex-col items-center rounded-md bg-sky-100 text-center text-slate-900 lg:w-5/12 ${view.gear ? 'gap-3 p-4 max-lg:shrink-0 max-lg:gap-1.5 max-lg:p-2 lg:min-h-0' : 'min-h-0 gap-3 p-4 max-sm:min-h-fit max-sm:flex-[1_0_auto] max-sm:gap-1.5 max-sm:p-2'}`}>
          <TennisDots game={game} view={view} i={me} className="w-full text-sm lg:text-lg">
            <div className="flex min-w-0 items-center gap-4">
              {photo(me, 84)}
              <LegDots game={game} won={view.legsWon[me]!} vertical active />
              <p className="truncate font-display text-4xl tracking-wide uppercase max-sm:text-2xl"><PlayerBadge view={view} i={me} /> {labels[me]}</p>
              <span className="text-4xl"><TargetTag view={view} i={me} /><GearIcons view={view} i={me} /></span>
            </div>
          </TennisDots>
          <p className={`font-display leading-none font-bold tabular-nums ${view.gear ? 'text-7xl max-lg:text-5xl' : 'text-[clamp(7rem,15vw,13rem)] max-sm:text-[clamp(3rem,26vh-8rem,7rem)]'}`}>{view.scores?.[me] ?? view.remaining[me]}</p>
          <LifeBar boss={view.boss} i={me} className="h-3 max-lg:h-1.5" />
          <div className="flex gap-2">
            {slots(view).map((d) => (
              <span key={d} className={`flex h-14 w-20 items-center justify-center rounded-md border font-mono text-2xl font-bold ${view.visit[d] ? 'border-slate-900/60 bg-white' : 'border-dashed border-slate-900/40'}`}>
                {view.visit[d] ? dartLabel(view.visit[d]!) : d + 1}
              </span>
            ))}
          </div>
          <ItemLegend view={view} short="phone" />
          <p className="text-xl font-semibold">{view.hint ?? `Avg ${view.stats[me]!.average.toFixed(1)} · Leg ${view.leg + 1}`}</p>
          {mine.length > 0 && (
            <ul className={`min-h-0 w-full flex-[1_1_0px] space-y-1 overflow-y-auto text-xl ${view.gear ? 'max-lg:hidden' : ''}`}>
              {mine.map((v) => (
                <li key={v.visitIndex} className="flex justify-between gap-2 rounded-md bg-white/70 px-3 py-1.5">
                  <span className="truncate font-mono">{v.darts.map((d) => dartLabel(d)).join(' ')}</span>
                  <span className="font-bold">{v.tennis ? (v.tennis === 'HIT' ? 'Hit' : 'Miss') : v.bust ? 'BUST' : v.scored}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {/* On a phone the keys decide how high this is, so "Next player" never covers the last row. */}
        <div className={`flex min-h-[20rem] flex-1 flex-col gap-2 max-sm:min-h-fit ${view.gear ? '' : 'max-sm:flex-none'}`}>
          <div className="min-h-0 flex-1 max-sm:min-h-fit">{pad}</div>
          {!view.hint && <RouteRow game={game} routes={routes} />}
          {nextPlayerKey(view, onDart)}
        </div>
      </div>
    </div>
  );
}

/** Read-only screen (guest phones): the wheel while it runs, then the board. */
export function FfaScreen({ game, routes }: { game: FfaGame; routes?: readonly FinishType[] }) {
  const turning = useRecent(game.config.spin?.at, wheelSeconds(game.config) * 1000 + 2500);
  if (game.config.bullOff) return <FfaBullPanel game={game} />;
  if (ffaView(game).pendingStart || turning) return <FfaWheelPanel game={game} size={260} />;
  return (
    <>
      <FfaHandicaps game={game} />
      <FfaBoard game={game} routes={routes} />
      <FfaResults game={game} />
    </>
  );
}
