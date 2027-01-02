import { useEffect, useState, type ReactNode } from 'react';
import type { CheckoutLine } from '../../engine/checkout.ts';
import { exact } from '../../engine/drills.ts';
import { ringZones, type RingAttack } from '../../engine/bossRings.ts';
import { ITEM, type BoardItem, type ColouredAim } from '../../engine/ffaFx.ts';
import type { FfaDart } from '../../engine/ffa.ts';
import { dartLabel } from '../../engine/scoring.ts';
import { dartMarkers } from '../../services/ffaMarkers.ts';
import { DartIcon } from '../DartIcon.tsx';
import { Dartboard } from '../Dartboard.tsx';
import { C, ORDER, polar, R, sector } from '../dartboardGeometry.ts';
import { gameIconUrl } from './GameIcon.tsx';
import { Avatar } from '../ui.tsx';
import { ROUTE_COLOR, TITLE } from './CheckoutRoutes.tsx';

/** How long a finished visit stays up before the screen moves on to the next player (ms). */
const HOLD_MS = 3000;
/** Pixels on a 1920 x 940 stage, scaled to the space there is (the parent needs `containerType: 'size'`). */
export const px = (n: number) => `calc(min(100cqw / 1860, 100cqh / 940) * ${n})`;

/** True for a moment after a visit ends, or until the next dart: otherwise nobody would see the third dart. */
export function useHeld(count: number, open: boolean) {
  const [settled, setSettled] = useState(count);
  useEffect(() => {
    if (count <= settled) return setSettled(count);
    const timer = setTimeout(() => setSettled(count), HOLD_MS);
    return () => clearTimeout(timer);
  }, [count, settled]);
  return !open && count > settled;
}

export function Stat({ label, value, size }: { label: string; value: ReactNode; size: number }) {
  return (
    <span className="block text-right leading-tight">
      <span className="block font-semibold uppercase opacity-70" style={{ fontSize: px(size * 0.55) }}>{label}</span>
      <span className="block font-bold tabular-nums" style={{ fontSize: px(size) }}>{value}</span>
    </span>
  );
}

/** One dot per leg needed to win. Nothing for a single-leg game. */
export function LegDots({ won, need, size }: { won: number; need: number; size: number }) {
  if (need < 2) return null;
  return (
    <span className="flex shrink-0" style={{ gap: px(size / 3) }} role="img" aria-label={`${won} of ${need} legs`}>
      {Array.from({ length: need }, (_, k) => (
        <span key={k} className={`rounded-full border-2 border-sky-600 ${k < won ? 'bg-sky-600' : ''}`} style={{ width: px(size), height: px(size) }} />
      ))}
    </span>
  );
}

export function Photo({ name, src, size }: { name: string; src: string | null; size: number }) {
  return <span className="shrink-0 [&_img]:h-full! [&_img]:w-full!" style={{ width: px(size), height: px(size) }}><Avatar name={name} src={src} /></span>;
}

/** A picture on a part of the board (the middle of its numbers): how big, how far out, how many hits it still takes (of how many), and a number in its corner. */
export interface BoardMark { segments: number[]; icon: string; color: string; size?: number; at?: number; pips?: [number, number]; badge?: string }

/** The board with the first dart of each finish lit in its colour, what lies on it, and this visit's darts as numbered markers. */
export function StageDartboard({ lines, darts, aims, items, marks, shade, rings, dark = false }: { lines: CheckoutLine[]; darts: FfaDart[]; aims?: ColouredAim[]; items?: BoardItem[]; marks?: BoardMark[]; /** Numbers in the dark. */ shade?: readonly number[]; /** How much it hurts, by the distance from something. */ rings?: RingAttack; dark?: boolean }) {
  return (
    <div className="relative aspect-square h-full">
      <Dartboard aims={aims ?? lines.map(({ type, route }) => ({ ...exact(route.darts[0]!), color: ROUTE_COLOR[type] }))} vivid={!dark} dark={dark} className="h-full w-full" />
      <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" aria-hidden>
        {shade?.filter((s) => s <= 20).map((s) => <path key={s} d={sector(16, 170, ORDER.indexOf(s) * 18 - 9, ORDER.indexOf(s) * 18 + 9)} fill="#020617" fillOpacity={0.62} />)}
        {rings && ringZones(rings).map(({ from, to, band }) => {
          const wide = (to - from) * R;
          const at = from ? ((from + to) / 2) * R : 0;
          return (
            <g key={from}>
              <circle cx={C} cy={C} r={from ? at : to * R} fill={from ? 'none' : band.color} stroke={from ? band.color : 'none'} strokeWidth={wide} opacity={band === rings.bands[0] ? 0.95 : 0.62} />
              <circle cx={C} cy={C} r={to * R} fill="none" stroke="#020617" strokeWidth={1.5} />
              {wide > 12 && (at ? [-at, at] : [0]).map((y) => <text key={y} x={C} y={C + y} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(21, wide * 0.85)} fontWeight={900} fill="#fff" stroke="#020617" strokeWidth={4} paintOrder="stroke">{band.damage ? `-${band.damage}` : 0}</text>)}
            </g>
          );
        })}
        {items?.map(({ kind, segment, ring }) => {
          const [x, y] = polar(134, ORDER.indexOf(segment) * 18);
          return (
            <g key={`${kind}${segment}`}>
              <circle cx={x} cy={y} r={19} fill="#0f172a" stroke={ITEM[kind].color} strokeWidth={3} />
              <image href={gameIconUrl(ITEM[kind].icon)} x={x - 13} y={y - 13} width={26} height={26} />
              {ring && (
                <>
                  <circle cx={x + 15} cy={y - 15} r={9} fill={ITEM[kind].color} />
                  <text x={x + 15} y={y - 15} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={900} fill="#0f172a">{ring === 2 ? 'D' : 'T'}</text>
                </>
              )}
            </g>
          );
        })}
        {marks?.map(({ segments, icon, color, size = 19, at = 134, pips, badge }) => {
          const [x, y] = polar(at, (ORDER.indexOf(segments[0]!) + (segments.length - 1) / 2) * 18);
          return (
            <g key={segments[0]}>
              <circle cx={x} cy={y} r={size} fill="#0f172a" stroke={color} strokeWidth={size > 30 ? 4 : 3} />
              <image href={gameIconUrl(icon)} x={x - size * 0.7} y={y - size * (pips ? 0.85 : 0.7)} width={size * 1.4} height={size * 1.4} />
              {pips && Array.from({ length: pips[1] }, (_, k) => <circle key={k} cx={x + (k - (pips[1] - 1) / 2) * 11} cy={y + size * 0.68} r={4.5} fill={k < pips[0] ? '#ef4444' : '#334155'} stroke="#fff" strokeWidth={1} />)}
              {badge && (
                <>
                  <circle cx={x + size * 0.8} cy={y - size * 0.8} r={10} fill="#facc15" />
                  <text x={x + size * 0.8} y={y - size * 0.8} textAnchor="middle" dominantBaseline="central" fontSize={15} fontWeight={900} fill="#0f172a">{badge}</text>
                </>
              )}
            </g>
          );
        })}
        {dartMarkers(darts).map(({ n: number, at: [x, y], exact: precise }) => (
          <g key={number}>
            <circle cx={x} cy={y} r={9} fill="#0284c7" fillOpacity={precise ? 1 : 0.8} stroke="#fff" strokeWidth={2.5} strokeDasharray={precise ? undefined : '4 3'} />
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={12} fontWeight={900} fill="#fff">{number}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/** This visit's darts and what they add up to (`total` null = that means nothing in this game). */
export function VisitWindow({ darts, slots = 3, total, label = 'Visit' }: { darts: FfaDart[]; slots?: number; total: ReactNode; label?: string }) {
  return (
    <div className="surface flex shrink-0 items-stretch text-text-primary" style={{ height: px(124), padding: px(14), gap: px(12) }}>
      {Array.from({ length: slots }, (_, k) => {
        const d = darts[k];
        return (
          <div key={k} className={`flex flex-1 items-center justify-center rounded-lg border-2 ${d ? 'border-sky-600 bg-sky-100 text-slate-900' : 'border-dashed border-border-strong'}`} style={{ gap: px(8) }}>
            <span style={{ width: px(slots > 3 ? 30 : 46), height: px(slots > 3 ? 30 : 46) }} className={d ? '' : 'opacity-30'}><DartIcon className="h-full w-full" /></span>
            {d && <span className="font-display font-bold" style={{ fontSize: px(slots > 3 ? 34 : 44) }}>{dartLabel(d)}</span>}
          </div>
        );
      })}
      {total !== null && <div className="self-center text-center" style={{ width: px(130) }}>
        <p className="font-semibold text-text-muted uppercase" style={{ fontSize: px(22) }}>{label}</p>
        <p className="font-display leading-none font-bold tabular-nums" style={{ fontSize: px(50) }}>{total}</p>
      </div>}
    </div>
  );
}

/** The ways to finish, first dart in the colour it has on the board; `children` is the text when there are none. */
export function FinishPanel({ lines, children }: { lines: CheckoutLine[]; children: ReactNode }) {
  const size = [44, 34, 25][lines.length - 1] ?? 34;
  return (
    <div className="surface flex shrink-0 flex-col items-center justify-center text-text-primary" style={{ height: px(116), gap: px(4) }}>
      {lines.map((l) => (
        <p key={l.type} className="flex items-center font-display font-bold" style={{ gap: px(12) }}>
          <span className="text-text-muted uppercase" style={{ fontSize: px(size * 0.65) }}>{TITLE[l.type]}{l.bonus > 0 && ` +${l.bonus} PT`}</span>
          {l.route.labels.map((label, i) => (
            <span key={i} className={`rounded-md leading-tight ${i ? 'bg-bg-elevated' : 'text-slate-900'}`} style={{ fontSize: px(size), padding: `0 ${px(14)}`, background: i ? undefined : ROUTE_COLOR[l.type] }}>{label}</span>
          ))}
        </p>
      ))}
      {!lines.length && <p className="line-clamp-2 text-center font-display text-text-muted uppercase" style={{ fontSize: px(30), padding: `0 ${px(20)}` }}>{children}</p>}
    </div>
  );
}
