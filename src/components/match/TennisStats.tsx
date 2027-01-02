import type { ReactNode } from 'react';
import { ffaLabels, type FfaGame, type FfaView } from '../../engine/ffa.ts';
import { averageReturns, type TennisStats as Stats } from '../../engine/tennisStats.ts';

function Dots({ label, won, need, color }: { label: string; won: number; need: number; color: string }) {
  if (need < 2) return null;
  return (
    <span role="img" aria-label={`${won} of ${need} ${label.toLowerCase()}`} className="flex shrink-0 flex-col gap-[0.35em]">
      <span className="text-[0.8em] leading-none font-semibold uppercase opacity-70">{label}</span>
      <span className="flex gap-[0.3em]">
        {Array.from({ length: need }, (_, k) => <span key={k} className={`size-[0.9em] shrink-0 rounded-full border-[0.14em] ${color} ${k < won ? 'bg-current' : ''}`} />)}
      </span>
    </span>
  );
}

/** Tennis, over the top of a player's card: sets won in the left corner, games of this set in the right one. `children` go between them. As big as the text around it, or `fontSize`. */
export function TennisDots({ game: { config }, view, i, className = '', fontSize, children }: { game: FfaGame; view: FfaView; i: number; className?: string; fontSize?: string; children?: ReactNode }) {
  if (config.game !== 'TENNIS') return children;
  return (
    <div className={`flex items-start justify-between gap-[1em] text-left empty:hidden ${className}`} style={{ fontSize }}>
      <Dots label="Sets" won={view.sets?.[i] ?? 0} need={config.setsToWin ?? 1} color="border-amber-500 text-amber-500" />
      {children}
      {config.legsToWin > 1 && <span className="ml-auto shrink-0"><Dots label="Games" won={view.legsWon[i]!} need={config.legsToWin} color="border-emerald-500 text-emerald-500" /></span>}
    </div>
  );
}

type Row = [string, (p: Stats['players'][0], i: number) => ReactNode];
const share = (part: number, all: number) => (all ? `${Math.round((100 * part) / all)}%` : '–');
const counted = (part: number, all: number) => (all ? `${part} · ${share(part, all)}` : '–');

/** Both players side by side, then how often the ball came back: in each game of the latest set, in each set, and in all. Sized by the text around it. */
export function TennisStats({ game, view, stats }: { game: FfaGame; view: FfaView; stats: Stats }) {
  const names = ffaLabels(game.config);
  const rows = ([
    ...(view.sets ? [['Sets', (_, i) => view.sets![i]] as Row] : []),
    ['Games won', (_, i) => view.stats[i]!.legs],
    ['Points won', (p) => p.points],
    ['Aces', (p) => counted(p.aces, p.served)],
    ['Points won on own serve', (p) => share(p.servedWon, p.served)],
    ['Failed serves', (p) => counted(p.faults, p.served)],
    ["Games won on the other's serve", (p) => p.breaks],
    ['Darts on target', (p) => share(p.hits, p.darts)],
  ] satisfies Row[]);
  const sets = [...new Set(stats.games.map((g) => g.set))];
  const latest = stats.games.filter((g) => g.set === sets.at(-1));
  const cell = (label: string, games: Stats['games'], strong = false) => (
    <div key={label} className={`min-w-[3.3em] flex-1 rounded-md px-[0.4em] py-[0.25em] text-center ${strong ? 'bg-accent-info/20' : 'bg-bg-elevated'}`}>
      <p className="text-[0.65em] whitespace-nowrap text-text-muted">{label}</p>
      <p className="font-display text-[1.3em] leading-tight font-bold tabular-nums">{averageReturns(games).toFixed(1)}</p>
    </div>
  );
  return (
    <div className="space-y-[0.7em]">
      <table className="w-full table-fixed text-center">
        <thead className="font-display uppercase"><tr><th className="truncate">{names[0]}</th><td className="w-[46%]" /><th className="truncate">{names[1]}</th></tr></thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-t border-border-subtle">
              <td className="font-bold tabular-nums">{value(stats.players[0]!, 0)}</td>
              <th scope="row" className="py-[0.2em] text-[0.8em] leading-tight font-normal text-text-muted">{label}</th>
              <td className="font-bold tabular-nums">{value(stats.players[1]!, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="space-y-[0.3em]">
        <p className="text-[0.8em]">
          Average returns of one ball
          {stats.longest && <> · the most: <b>{stats.longest.returns}</b>, won by {names[stats.longest.winner]}</>}
        </p>
        <div className="flex flex-wrap gap-[0.3em]">
          {latest.map((g, k) => cell(`Game ${k + 1}`, [g]))}
          {sets.length > 1 && <span className="basis-full" />}
          {sets.length > 1 && sets.map((s) => cell(`Set ${s + 1}`, stats.games.filter((g) => g.set === s), true))}
          {stats.games.length > 1 && cell('All games', stats.games, true)}
        </div>
      </div>
    </div>
  );
}
