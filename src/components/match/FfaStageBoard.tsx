import { useEffect, useState, type ReactNode } from 'react';
import { checkoutLines } from '../../engine/checkout.ts';
import { DEFAULT_RULES } from '../../engine/defaults.ts';
import { exact } from '../../engine/drills.ts';
import { ffaLabels, ffaOut, ffaScore, ordinal, ffaView, type FfaGame } from '../../engine/ffa.ts';
import { dartLabel, dartPoints } from '../../engine/scoring.ts';
import type { FinishType } from '../../engine/types.ts';
import { dartMarkers } from '../../services/ffaMarkers.ts';
import { DartIcon } from '../DartIcon.tsx';
import { Dartboard } from '../Dartboard.tsx';
import { Avatar } from '../ui.tsx';
import { TITLE } from './CheckoutRoutes.tsx';

/** How long a finished visit stays up before the screen moves on to the next player (ms). */
const HOLD_MS = 3000;
/** Pixels on a 1920 x 940 stage, scaled to the space there is. */
const px = (n: number) => `calc(min(100cqw / 1860, 100cqh / 940) * ${n})`;

/** True for a moment after a visit ends, or until the next dart: otherwise nobody would see the third dart. */
function useHeld(count: number, open: boolean) {
  const [settled, setSettled] = useState(count);
  useEffect(() => {
    if (count <= settled) return setSettled(count);
    const timer = setTimeout(() => setSettled(count), HOLD_MS);
    return () => clearTimeout(timer);
  }, [count, settled]);
  return !open && count > settled;
}

function Stat({ label, value, size }: { label: string; value: ReactNode; size: number }) {
  return (
    <span className="block text-right leading-tight">
      <span className="block font-semibold uppercase opacity-70" style={{ fontSize: px(size * 0.55) }}>{label}</span>
      <span className="block font-bold tabular-nums" style={{ fontSize: px(size) }}>{value}</span>
    </span>
  );
}

/** Free-for-all stage around a drawn dartboard: everyone at the sides (BOARD), or the thrower large and the rest below (SPOTLIGHT). */
export function FfaStageBoard({ game, routes, spotlight }: { game: FfaGame; routes?: readonly FinishType[]; spotlight: boolean }) {
  const view = ffaView(game);
  const names = ffaLabels(game.config);
  const n = names.length;
  const held = useHeld(game.darts.length, view.visit.length > 0) ? view.latest?.visit : undefined;
  const me = held?.player ?? view.current;
  const darts = held?.darts ?? view.visit;
  const lines = !held && routes?.length !== 0 && view.remaining[me]! <= 170
    ? checkoutLines(view.remaining[me]!, 3 - darts.length, ffaOut(game.config, me), DEFAULT_RULES.specialRules, routes) : [];
  const aims = lines.map(({ route }) => exact(route.darts[0]!));
  const last = (i: number) => (view.lastVisit[i] ? (view.lastVisit[i]!.bust ? 'BUST' : view.lastVisit[i]!.scored) : '–');

  const dots = (i: number, size: number) => game.config.legsToWin > 1 && (
    <span className="flex shrink-0" style={{ gap: px(size / 3) }} role="img" aria-label={`${view.legsWon[i]} of ${game.config.legsToWin} legs`}>
      {Array.from({ length: game.config.legsToWin }, (_, k) => (
        <span key={k} className={`rounded-full border-2 border-sky-600 ${k < view.legsWon[i]! ? 'bg-sky-600' : ''}`} style={{ width: px(size), height: px(size) }} />
      ))}
    </span>
  );
  const photo = (i: number, size: number) => game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]) && (
    <span className="shrink-0 [&_img]:h-full! [&_img]:w-full!" style={{ width: px(size), height: px(size) }}><Avatar name={names[i]!} src={game.config.avatars?.[i] ?? null} /></span>
  );

  /** `score`: size of the number; everything else in the card follows it. `narrow`: seven across the bottom, so no picture. */
  const player = (i: number, score: number, narrow = false) => {
    const active = i === me;
    // With two players each has a whole side.
    const tall = score > 200;
    const stat = narrow ? 21 : tall ? 60 : Math.max(30, score / 4.4);
    return (
      <div key={i} aria-current={active} className={`surface flex min-h-0 min-w-0 flex-1 flex-col justify-center overflow-hidden ${active ? 'bg-sky-100! text-slate-900 ring-4 ring-sky-500' : ''}`} style={{ padding: `${px(8)} ${px(narrow ? 16 : 28)}`, gap: px(score / 14) }}>
        <div className={`flex min-w-0 items-center ${tall ? 'flex-col' : ''}`} style={{ gap: px(narrow ? 8 : 14) }}>
          {!narrow && photo(i, tall ? 170 : Math.min(84, score * 0.55))}
          <p className={`min-w-0 truncate font-display font-bold uppercase ${tall ? 'max-w-full' : 'flex-1'}`} style={{ fontSize: px(tall ? 64 : Math.min(48, 16 + score / 5)) }}>{names[i]}</p>
          {dots(i, narrow ? 10 : tall ? 24 : 16)}
        </div>
        <div className={`flex ${tall ? 'flex-col items-center' : 'items-end justify-between'}`} style={{ gap: px(14) }}>
          <p className="font-display leading-none font-bold tabular-nums" style={{ fontSize: px(score) }}>{ffaScore(view, i)}</p>
          <div className={tall || (score < 100 && !narrow) ? 'flex' : ''} style={{ gap: px(tall ? 60 : 22) }}>
            <Stat label="Avg" value={view.stats[i]!.average.toFixed(1)} size={stat} />
            <Stat label="Last" value={last(i)} size={stat} />
          </div>
        </div>
      </div>
    );
  };

  const board = (
    <div className="relative aspect-square h-full">
      <Dartboard aims={aims} vivid className="h-full w-full" />
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" aria-hidden>
        {dartMarkers(darts).map(({ n: number, at: [x, y], exact: precise }) => (
          <g key={number}>
            <circle cx={x} cy={y} r={9} fill="#0284c7" fillOpacity={precise ? 1 : 0.8} stroke="#fff" strokeWidth={2.5} strokeDasharray={precise ? undefined : '4 3'} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={900} fill="#fff">{number}</text>
          </g>
        ))}
      </svg>
    </div>
  );

  const total = held ? (held.bust ? 'BUST' : held.scored) : darts.reduce((sum, d) => sum + dartPoints(d), 0);
  const visitWindow = (
    <div className="surface flex shrink-0 items-stretch text-text-primary" style={{ height: px(124), padding: px(14), gap: px(12) }}>
      {[0, 1, 2].map((k) => {
        const d = darts[k];
        return (
          <div key={k} className={`flex flex-1 items-center justify-center rounded-lg border-2 ${d ? 'border-sky-600 bg-sky-100 text-slate-900' : 'border-dashed border-border-strong'}`} style={{ gap: px(8) }}>
            <span style={{ width: px(46), height: px(46) }} className={d ? '' : 'opacity-30'}><DartIcon className="h-full w-full" /></span>
            {d && <span className="font-display font-bold" style={{ fontSize: px(44) }}>{dartLabel(d)}</span>}
          </div>
        );
      })}
      <div className="self-center text-center" style={{ width: px(130) }}>
        <p className="font-semibold text-text-muted uppercase" style={{ fontSize: px(22) }}>Visit</p>
        <p className="font-display leading-none font-bold tabular-nums" style={{ fontSize: px(50) }}>{total}</p>
      </div>
    </div>
  );
  const size = [44, 34, 25][lines.length - 1] ?? 34;
  const finish = (
    <div className="surface flex shrink-0 flex-col items-center justify-center text-text-primary" style={{ height: px(116), gap: px(4) }}>
      {lines.map((l) => (
        <p key={l.type} className="flex items-center font-display font-bold" style={{ gap: px(12) }}>
          <span className="text-text-muted uppercase" style={{ fontSize: px(size * 0.65) }}>{TITLE[l.type]}</span>
          {l.route.labels.map((label, i) => (
            <span key={i} className={`rounded-md leading-tight ${i ? 'bg-bg-elevated' : 'bg-yellow-400 text-slate-900'}`} style={{ fontSize: px(size), padding: `0 ${px(14)}` }}>{label}</span>
          ))}
        </p>
      ))}
      {!lines.length && <p className="font-display text-text-muted uppercase" style={{ fontSize: px(30) }}>{held?.checkout ? (held.place! > 1 || view.finished.length ? `${names[held.player]} finishes ${ordinal(held.place!)}` : 'Leg won') : routes?.length === 0 ? `Leg ${view.leg + 1}` : held ? 'Next: ' + names[view.current] : 'No checkout yet'}</p>}
    </div>
  );

  const seats = names.map((_, i) => i);
  const half = Math.ceil(n / 2);
  const side = (list: number[]) => <div className="flex min-h-0 min-w-0 flex-col" style={{ gap: px(18) }}>{list.map((i) => player(i, half > 3 ? 92 : half > 2 ? 130 : half > 1 ? 190 : 240))}</div>;
  // The next to throw comes first.
  const others = seats.slice(1).map((k) => (me + k) % n);
  return (
    <div className="min-h-0 flex-1" style={{ containerType: 'size' }}>
      {spotlight ? (
        <div className="flex h-full flex-col" style={{ gap: px(20) }}>
          <div className="grid min-h-0 flex-1" style={{ gridTemplateColumns: `minmax(0, 1fr) ${px(730)}`, gap: px(28) }}>
            <div aria-current className="surface flex min-h-0 min-w-0 flex-col justify-between bg-sky-100! text-slate-900 ring-4 ring-sky-500" style={{ padding: px(24) }}>
              <div className="flex min-w-0 items-center" style={{ gap: px(20) }}>
                {photo(me, 96)}
                <p className="min-w-0 flex-1 truncate font-display font-bold uppercase" style={{ fontSize: px(64) }}>{names[me]}</p>
                {dots(me, 24)}
              </div>
              <div className="flex items-end justify-between">
                <p className="font-display leading-none font-bold tabular-nums" style={{ fontSize: px(280) }}>{view.remaining[me]}</p>
                <div className="flex flex-col" style={{ gap: px(12) }}><Stat label="Avg" value={view.stats[me]!.average.toFixed(1)} size={56} /><Stat label="Last" value={last(me)} size={56} /></div>
              </div>
              <div className="flex flex-col" style={{ gap: px(12) }}>{visitWindow}{finish}</div>
            </div>
            <div className="grid place-items-center"><div style={{ height: px(720) }}>{board}</div></div>
          </div>
          <div className="flex shrink-0" style={{ gap: px(14), height: px(180) }}>{others.map((i) => player(i, others.length > 4 ? 62 : 92, others.length > 4))}</div>
        </div>
      ) : (
        <div className="grid h-full" style={{ gridTemplateColumns: `minmax(0, 1fr) ${px(720)} minmax(0, 1fr)`, gap: px(28) }}>
          {side(seats.slice(0, half))}
          <div className="flex min-h-0 flex-col justify-between"><div className="grid place-items-center"><div style={{ height: px(664) }}>{board}</div></div>{visitWindow}{finish}</div>
          {side(seats.slice(half))}
        </div>
      )}
    </div>
  );
}
