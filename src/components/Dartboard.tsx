import { useState } from 'react';
import type { Aim } from '../engine/drills.ts';
import { BLACK, C, ORDER, RINGS, polar, sector } from './dartboardGeometry.ts';

const GOLD = '#facc15';
type ColouredAim = Aim & { color?: string };
const colours = (aims: ColouredAim[], hit: (a: Aim) => boolean) => [...new Set(aims.filter(hit).map((a) => a.color ?? GOLD))];
const lit = (aims: ColouredAim[], segment: number, ring: 1 | 2 | 3) => colours(aims, (a) => a.segment === segment && (a.ring === 0 || a.ring === ring));
const bullLit = (aims: ColouredAim[], inner: boolean) => colours(aims, (a) => (a.segment === 25 && (a.ring === 0 || !inner)) || (a.segment === 50 && inner));
/** A flat dartboard with the beds to aim at lit up (gold unless the aim has its own colour) and everything else dimmed (`vivid`: nothing dimmed; `dark`: a board of stone, where only the lit beds have a colour and nothing blinks). */
export function Dartboard({ aims, vivid = false, dark = false, className = '' }: { aims: ColouredAim[]; vivid?: boolean; dark?: boolean; className?: string }) {
  const dim = !vivid && !dark && aims.length > 0;
  const targets: { d: string; color: string; width: number }[] = [];
  const bed = (on: string[], base: string, [r0, r1]: readonly [number, number], a0: number, key: string) => {
    // A bed that several aims share is split between their colours. Thin rings get a thick outline to show on a small board.
    const slice = 18 / on.length;
    on.forEach((color, i) => targets.push({ d: sector(r0, r1, a0 + i * slice, a0 + (i + 1) * slice), color, width: r1 - r0 < 10 ? 7 : 1 }));
    return <path key={key} d={sector(r0, r1, a0, a0 + 18)} fill={base} fillOpacity={dim ? 0.25 : 1} stroke="#9ca3af" strokeWidth={0.5} />;
  };
  const beds = ORDER.flatMap((seg, i) => {
    const a0 = i * 18 - 9;
    const single = BLACK.has(seg) ? (dark ? '#17171c' : '#1f2937') : dark ? '#3b3a40' : '#f3e8c8';
    const ring = BLACK.has(seg) ? (dark ? '#7f1d1d' : '#dc2626') : dark ? '#14532d' : '#16a34a';
    return [
      bed(lit(aims, seg, 1), single, RINGS.inner, a0, `i${seg}`),
      bed(lit(aims, seg, 3), ring, RINGS.triple, a0, `t${seg}`),
      bed(lit(aims, seg, 1), single, RINGS.outer, a0, `o${seg}`),
      bed(lit(aims, seg, 2), ring, RINGS.double, a0, `d${seg}`),
    ];
  });
  const label = aims.length ? `Dartboard, aim at ${aims.map((a) => (a.segment === 50 ? 'bull' : a.segment === 25 ? (a.ring ? 'outer bull' : 'bull') : `${a.ring ? ['', 'single', 'double', 'treble'][a.ring] + ' ' : ''}${a.segment}`)).join(', ')}` : 'Dartboard';
  return (
    <svg viewBox="0 0 400 400" role="img" aria-label={label} className={className}>
      <circle cx={C} cy={C} r={198} fill="#111827" />
      {beds}
      {[false, true].map((inner) => {
        const on = bullLit(aims, inner);
        // Shared bull: one ring per colour, the widest at the back.
        const circles = on.length ? on.map((color, k) => ({ fill: color, stroke: color, strokeWidth: 5 + k * 8 })).reverse() : [{ fill: inner ? '#dc2626' : '#16a34a', fillOpacity: dim ? 0.25 : 1, stroke: '#9ca3af', strokeWidth: 0.5 }];
        return circles.map((look, i) => <circle key={`${inner}${i}`} cx={C} cy={C} r={(inner ? RINGS.bull : RINGS.outerBull)[1]} {...look} />);
      })}
      {/* Targets last, so no other bed covers their outline. */}
      {targets.map(({ d, color, width }) => <path key={d} d={d} fill={color} stroke={color} strokeWidth={width} strokeLinejoin="round" fillOpacity={dark ? 0.85 : 1} className={dark ? undefined : 'animate-pulse'} />)}
      {ORDER.map((seg, i) => {
        const [x, y] = polar(184, i * 18);
        const [on] = colours(aims, (a) => a.segment === seg);
        return (
          <text key={`n${seg}`} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={on ? 22 : 17} fontWeight={on ? 800 : 600} fill={on ? on : dim ? '#6b7280' : '#e5e7eb'}>
            {seg}
          </text>
        );
      })}
    </svg>
  );
}

/** "Show the dartboard" is remembered per device. */
export function useBoardPref(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    const saved = localStorage.getItem('practice-board');
    return saved === null ? DEFAULT_BOARD() : saved === '1';
  });
  return [on, (v) => {
    localStorage.setItem('practice-board', v ? '1' : '0');
    setOn(v);
  }];
}
// Off by default on phones: the board is small there and pushes the keypad down.
const DEFAULT_BOARD = () => window.matchMedia('(min-width: 640px)').matches;
