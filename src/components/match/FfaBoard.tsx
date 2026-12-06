import { Trophy } from 'lucide-react';
import { checkoutLines } from '../../engine/checkout.ts';
import { DEFAULT_RULES } from '../../engine/defaults.ts';
import type { FinishType } from '../../engine/types.ts';
import { Avatar } from '../ui.tsx';
import { FfaWheelPanel, useRecent } from './FfaWheel.tsx';
import { Route, TITLE } from './CheckoutRoutes.tsx';
import type { ReactNode } from 'react';
import { ffaLabels, ffaView, wheelSeconds, type FfaGame } from '../../engine/ffa.ts';
import { dartLabel, type Multiplier } from '../../engine/scoring.ts';
import { useKeypadPrefs } from '../../hooks/useKeypadPrefs.ts';
import { DartKeypad } from './DartKeypad.tsx';

/** Free-for-all scoreboard: one card per player. `xl` is the stage size. */
export function FfaBoard({ game, size = 'md', routes }: { game: FfaGame; size?: 'md' | 'xl'; routes?: readonly FinishType[] }) {
  const view = ffaView(game);
  const xl = size === 'xl';
  const done = view.winner !== null;
  const n = ffaLabels(game.config).length;
  // Past 4 players the stage goes to two rows with smaller cards.
  const many = n > 4;
  return (
    <div
      className={`grid gap-3 ${xl ? 'flex-1 content-center gap-6' : ffaLabels(game.config).length === 2 ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}
      // The stage always fits every player in one row.
      style={xl ? { gridTemplateColumns: `repeat(${many ? Math.ceil(n / 2) : n}, minmax(0, 1fr))` } : undefined}
    >
      {ffaLabels(game.config).map((name, i) => {
        const active = !done && view.current === i;
        const last = view.lastVisit[i];
        return (
          <div key={i} aria-current={active} className={`surface space-y-1 p-3 text-center ${xl ? (many ? 'space-y-2 p-5' : 'space-y-3 p-8') : ''} ${active ? 'ring-4 ring-accent-gold' : ''} ${done && view.winner === i ? 'ring-4 ring-accent-success' : ''}`}>
            {game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]) && <div className="flex justify-center"><Avatar name={name} src={game.config.avatars?.[i] ?? null} size={xl ? (many ? 72 : 120) : 44} /></div>}
            <p className={`truncate font-display tracking-wide uppercase ${xl ? (many ? 'py-1 text-3xl' : 'py-1 text-4xl') : 'text-sm'}`}>{name}</p>
            <p className={`font-display leading-none font-bold tabular-nums ${xl ? (many ? 'text-[7rem]' : 'text-[10rem]') : 'text-6xl'}`}>{view.remaining[i]}</p>
            <p className={`text-text-muted ${xl ? (many ? 'text-xl' : 'text-2xl') : 'text-xs'}`}>
              Legs {view.legsWon[i]} · Avg {view.stats[i]!.average.toFixed(1)}
              {last && <> · last {last.bust ? 'BUST' : last.scored}</>}
            </p>
            {active && (
              <>
              <div className="flex justify-center gap-1 pt-1">
                {[0, 1, 2].map((d) => (
                  <span key={d} className={`flex items-center justify-center rounded-md border font-mono font-bold ${xl ? (many ? 'h-12 w-20 text-xl' : 'h-14 w-24 text-2xl') : 'h-8 w-14 text-sm'} ${view.visit[d] ? 'border-accent-info/70 bg-accent-info/10' : 'border-dashed border-border-strong text-text-muted'}`}>
                    {view.visit[d] ? dartLabel(view.visit[d]!) : d + 1}
                  </span>
                ))}
              </div>
              {routes?.length !== 0 && view.remaining[i]! <= 170 && (
                <div className="flex flex-col items-center gap-1 pt-1">
                  {checkoutLines(view.remaining[i]!, 3 - view.visit.length, game.config.mode, DEFAULT_RULES.specialRules, routes).map((l) => (
                    <Route key={l.type} labels={l.route.labels} title={TITLE[l.type]} tone="white" xl={xl && !many} />
                  ))}
                </div>
              )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Winner line and per-player table, once the game is decided. */
export function FfaResults({ game, size = 'md', children }: { game: FfaGame; size?: 'md' | 'xl'; children?: ReactNode }) {
  const view = ffaView(game);
  if (view.winner === null) return null;
  const xl = size === 'xl';
  return (
    <div className={`surface space-y-3 p-4 ${xl ? `mx-auto w-full max-w-5xl p-8 ${ffaLabels(game.config).length > 4 ? 'space-y-3 text-xl' : 'space-y-6 text-3xl'}` : ''}`}>
      <p className={`flex items-center gap-2 font-display ${xl ? 'text-6xl' : 'text-2xl'}`}>
        <Trophy className={xl ? 'size-14 text-accent-gold' : 'size-6 text-accent-gold'} aria-hidden /> {ffaLabels(game.config)[view.winner]} wins
      </p>
      <table className={`w-full ${xl ? '' : 'text-sm'}`}>
        <thead className={`text-left text-text-muted uppercase ${xl ? 'text-xl' : 'text-xs'}`}>
          <tr><th>Player</th><th>Legs</th><th>Average</th><th>Best visit</th><th>Darts</th></tr>
        </thead>
        <tbody>
          {ffaLabels(game.config).map((name, i) => (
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
      {children}
    </div>
  );
}

/** Board, then the keypad (or the result once decided). `resultActions` are the buttons shown under the result. `compact` is the all-on-one-screen scorer look. */
export function FfaPlay({ game, routes, compact, onSpin, onSkip, onDart, onUndo, resultActions }: { game: FfaGame; routes?: readonly FinishType[]; compact?: boolean; onSpin?: () => void; onSkip?: () => void; onDart: (segment: number, multiplier: Multiplier) => void; onUndo: () => void; resultActions: ReactNode }) {
  const keypad = useKeypadPrefs(compact ? 'STACKED_ROWS' : 'MODIFIER');
  const turning = useRecent(game.config.spin?.at, wheelSeconds(game.config) * 1000 + 2500);
  const view = ffaView(game);
  const pad = <DartKeypad layout={keypad.layout} stickyModifier={keypad.prefs.stickyModifier} bullLabels={keypad.bullLabels} onDart={onDart} onUndo={onUndo} canUndo={game.darts.length > 0} />;
  // The wheel stays up while it turns and for a moment after, then the keypad takes over.
  if (view.pendingStart || turning) return <FfaWheelPanel game={game} size={compact ? 280 : 360} onSpin={onSpin} onSkip={onSkip} />;
  if (compact && view.winner === null) return <FfaCompact game={game} routes={routes} onDart={onDart} pad={pad} />;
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
            Leg {view.leg + 1}, {ffaLabels(game.config)[view.current]} to throw
          </p>
          <div className="surface mx-auto h-[26rem] max-w-3xl p-3">{pad}</div>
        </div>
      )}
    </div>
  );
}

/**
 * Everything on one screen for the tablet: the darts of this visit on top, every player as a column
 * (picture, name, score), the keypad below and a "Next player" key that fills the visit with misses.
 */
function FfaCompact({ game, routes, onDart, pad }: { game: FfaGame; routes?: readonly FinishType[]; onDart: (segment: number, multiplier: Multiplier) => void; pad: ReactNode }) {
  const view = ffaView(game);
  const n = ffaLabels(game.config).length;
  const left = view.remaining[view.current]!;
  const lines = routes?.length !== 0 && left <= 170 ? checkoutLines(left, 3 - view.visit.length, game.config.mode, DEFAULT_RULES.specialRules, routes) : [];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 truncate font-display text-lg tracking-wide uppercase">
          Leg {view.leg + 1} · <span className="text-accent-gold">{ffaLabels(game.config)[view.current]}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {lines.slice(0, 2).map((l) => <Route key={l.type} labels={l.route.labels} title={TITLE[l.type]} tone="white" xl={false} />)}
          <div className="flex gap-1">
            {[0, 1, 2].map((d) => (
              <span key={d} className={`flex h-10 w-16 items-center justify-center rounded-md border font-mono text-lg font-bold ${view.visit[d] ? 'border-accent-info/70 bg-accent-info/10' : 'border-dashed border-border-strong text-text-muted'}`}>
                {view.visit[d] ? dartLabel(view.visit[d]!) : d + 1}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="grid overflow-hidden rounded-md border border-border-subtle" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {ffaLabels(game.config).map((name, i) => {
          const active = view.current === i;
          return (
            <div key={i} aria-current={active} className={`flex min-w-0 flex-col items-center gap-0.5 border-r border-border-subtle p-1.5 text-center last:border-r-0 ${active ? 'bg-accent-gold text-text-inverse' : 'bg-bg-elevated'}`}>
              {game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]) && <Avatar name={name} src={game.config.avatars?.[i] ?? null} size={n > 5 ? 28 : 40} />}
              <p className={`w-full truncate font-display tracking-wide uppercase ${n > 5 ? 'text-xs' : 'text-sm'}`}>{name}</p>
              <p className={`font-display leading-none font-bold tabular-nums ${n > 5 ? 'text-3xl' : 'text-5xl'}`}>{view.remaining[i]}</p>
              <p className={`w-full truncate ${active ? '' : 'text-text-muted'} ${n > 5 ? 'text-[0.65rem]' : 'text-xs'}`}>
                Avg {view.stats[i]!.average.toFixed(1)}{game.config.legsToWin > 1 ? ` · L${view.legsWon[i]}` : ''}
              </p>
            </div>
          );
        })}
      </div>
      <div className="min-h-[20rem] flex-1">{pad}</div>
      <button
        type="button"
        className="min-h-14 rounded-md bg-accent-gold font-display text-2xl tracking-wide text-text-inverse uppercase transition active:scale-[0.99]"
        onClick={() => Array.from({ length: 3 - view.visit.length }).forEach(() => onDart(0, 0))}
      >
        Next player
      </button>
    </div>
  );
}

/** Read-only screen (guest phones): the wheel while it runs, then the board. */
export function FfaScreen({ game, routes }: { game: FfaGame; routes?: readonly FinishType[] }) {
  const turning = useRecent(game.config.spin?.at, wheelSeconds(game.config) * 1000 + 2500);
  if (ffaView(game).pendingStart || turning) return <FfaWheelPanel game={game} size={260} />;
  return (
    <>
      <FfaBoard game={game} routes={routes} />
      <FfaResults game={game} />
    </>
  );
}
