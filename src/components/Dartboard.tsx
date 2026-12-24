import { useState } from 'react';
import type { Aim } from '../engine/drills.ts';
import { BLACK, C, ORDER, RINGS, polar, sector } from './dartboardGeometry.ts';

const GOLD = '#facc15';
const lit = (aims: Aim[], segment: number, ring: 1 | 2 | 3) => aims.some((a) => a.segment === segment && (a.ring === 0 || a.ring === ring));
const bullLit = (aims: Aim[], inner: boolean) => aims.some((a) => (a.segment === 25 && (a.ring === 0 || !inner)) || (a.segment === 50 && inner));

/** A flat dartboard with the beds to aim at lit up and everything else dimmed (`vivid`: nothing dimmed). */
export function Dartboard({ aims, vivid = false, className = '' }: { aims: Aim[]; vivid?: boolean; className?: string }) {
  const dim = !vivid && aims.length > 0;
  const targets: string[] = [];
  const bed = (on: boolean, base: string, d: string, key: string) => {
    if (on) targets.push(d);
    return <path key={key} d={d} fill={base} fillOpacity={dim ? 0.25 : 1} stroke="#9ca3af" strokeWidth={0.5} />;
  };
  const beds = ORDER.flatMap((seg, i) => {
    const [a0, a1] = [i * 18 - 9, i * 18 + 9];
    const single = BLACK.has(seg) ? '#1f2937' : '#f3e8c8';
    const ring = BLACK.has(seg) ? '#dc2626' : '#16a34a';
    return [
      bed(lit(aims, seg, 1), single, sector(...RINGS.inner, a0, a1), `i${seg}`),
      bed(lit(aims, seg, 3), ring, sector(...RINGS.triple, a0, a1), `t${seg}`),
      bed(lit(aims, seg, 1), single, sector(...RINGS.outer, a0, a1), `o${seg}`),
      bed(lit(aims, seg, 2), ring, sector(...RINGS.double, a0, a1), `d${seg}`),
    ];
  });
  const label = aims.length ? `Dartboard, aim at ${aims.map((a) => (a.segment === 50 ? 'bull' : a.segment === 25 ? (a.ring ? 'outer bull' : 'bull') : `${a.ring ? ['', 'single', 'double', 'treble'][a.ring] + ' ' : ''}${a.segment}`)).join(', ')}` : 'Dartboard';
  return (
    <svg viewBox="0 0 400 400" role="img" aria-label={label} className={className}>
      <circle cx={C} cy={C} r={198} fill="#111827" />
      {beds}
      <circle cx={C} cy={C} r={RINGS.outerBull[1]} fill={bullLit(aims, false) ? GOLD : '#16a34a'} fillOpacity={dim && !bullLit(aims, false) ? 0.25 : 1} stroke={bullLit(aims, false) ? GOLD : '#9ca3af'} strokeWidth={bullLit(aims, false) ? 5 : 0.5} />
      <circle cx={C} cy={C} r={RINGS.bull[1]} fill={bullLit(aims, true) ? GOLD : '#dc2626'} fillOpacity={dim && !bullLit(aims, true) ? 0.25 : 1} stroke={bullLit(aims, true) ? GOLD : '#9ca3af'} strokeWidth={bullLit(aims, true) ? 5 : 0.5} />
      {/* Targets last, with a thick outline, so even a thin treble bed shows on a small board. */}
      {targets.map((d) => <path key={d} d={d} fill={GOLD} stroke={GOLD} strokeWidth={7} strokeLinejoin="round" className="animate-pulse" />)}
      {ORDER.map((seg, i) => {
        const [x, y] = polar(184, i * 18);
        const on = aims.some((a) => a.segment === seg);
        return (
          <text key={`n${seg}`} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={on ? 22 : 17} fontWeight={on ? 800 : 600} fill={on ? GOLD : dim ? '#6b7280' : '#e5e7eb'}>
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
