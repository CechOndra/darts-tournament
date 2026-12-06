import { Dices, FastForward } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ffaLabels, wheelRemaining, wheelSeconds, type FfaGame } from '../../engine/ffa.ts';
import { Button } from '../ui.tsx';

const COLORS = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#9b5de5', '#f15bb5', '#43aa8b', '#f9c74f'];
const R = 100;

const point = (deg: number, r = R): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [R + r * Math.cos(a), R + r * Math.sin(a)];
};

/** Final angle that puts segment `pick` under the pointer at the top (several full turns first). */
export const wheelAngle = (pick: number, n: number): number => 360 * 6 - ((pick + 0.5) * 360) / n;

/**
 * Fortune wheel. `pos` undefined = waiting; once set the wheel turns to that segment over `seconds`.
 * A spin that happened long ago (a screen opened later) shows its result straight away instead of replaying.
 */
export function FfaWheel({ names, pos, at, seconds, size = 320 }: { names: string[]; pos?: number; at?: number; seconds: number; size?: number }) {
  const n = names.length;
  const ms = seconds * 1000;
  const fresh = pos !== undefined && at !== undefined && Date.now() - at < ms + 2000;
  const [deg, setDeg] = useState(pos !== undefined && !fresh ? wheelAngle(pos, n) % 360 : 0);
  const [spinning, setSpinning] = useState(false);
  useEffect(() => {
    if (pos === undefined) {
      setSpinning(false);
      setDeg(0);
      return;
    }
    if (!fresh) return;
    setSpinning(true);
    setDeg(0);
    const f = requestAnimationFrame(() => requestAnimationFrame(() => setDeg(wheelAngle(pos, n))));
    const t = setTimeout(() => setSpinning(false), ms);
    return () => {
      cancelAnimationFrame(f);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, at, n]);
  const seg = 360 / n;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }} aria-label={pos === undefined ? 'Fortune wheel' : `The wheel stopped on ${names[pos]}`}>
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <g style={{ transform: `rotate(${deg}deg)`, transformOrigin: '100px 100px', transition: spinning ? `transform ${ms}ms cubic-bezier(0.12, 0.6, 0.15, 1)` : 'none' }}>
          {names.map((name, i) => {
            const [x1, y1] = point(i * seg);
            const [x2, y2] = point((i + 1) * seg);
            const [tx, ty] = point((i + 0.5) * seg, R * 0.62);
            return (
              <g key={i}>
                <path d={n === 1 ? `M${R} ${R - R} A${R} ${R} 0 1 1 ${R} ${R + R} A${R} ${R} 0 1 1 ${R} ${R - R}` : `M${R} ${R} L${x1} ${y1} A${R} ${R} 0 ${seg > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="1.5" />
                <text x={tx} y={ty} fill="#fff" fontSize={n > 5 ? 8 : 10} fontWeight="700" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${(i + 0.5) * seg - 90} ${tx} ${ty})`}>
                  {name.length > 12 ? `${name.slice(0, 11)}…` : name}
                </text>
              </g>
            );
          })}
          <circle cx={R} cy={R} r="9" fill="#fff" stroke="#222" strokeWidth="2" />
        </g>
        <path d="M100 -4 L92 -20 L108 -20 Z" fill="#222" stroke="#fff" strokeWidth="2" />
      </svg>
    </div>
  );
}

/** True for `ms` after the moment `at` (re-renders when it runs out). */
export function useRecent(at: number | undefined, ms: number): boolean {
  const [, tick] = useState(0);
  const left = at === undefined ? 0 : at + ms - Date.now();
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => tick((x) => x + 1), left + 50);
    return () => clearTimeout(t);
  }, [left]);
  return left > 0;
}

/** The wheel screen of a game: place by place until everyone has a seat. Null when it is not needed. */
export function FfaWheelPanel({ game, size, onSpin, onSkip }: { game: FfaGame; size: number; onSpin?: () => void; onSkip?: () => void }) {
  const { spin, wheel, wheelDone, picked = [] } = game.config;
  const names = ffaLabels(game.config);
  const seconds = wheelSeconds(game.config);
  const turning = useRecent(spin?.at, seconds * 1000 + 2500);
  const pending = !!wheel && !wheelDone;
  if (!pending && !turning) return null;
  const spinning = turning && !!spin && Date.now() - spin.at < seconds * 1000;
  const landed = turning && !!spin && !spinning;
  const waiting = pending && !turning;
  const wheelNames = turning && spin ? spin.names : wheelRemaining(game.config).map((i) => names[i]!);
  // Who has a place so far: while the wheel runs the picked ones, afterwards the whole order.
  // The place the wheel is still turning for stays hidden until it stops (the last spin also fixes the last player's place).
  const all = wheelDone ? names : picked.map((i) => names[i]!);
  const placed = spinning ? all.slice(0, all.length - (wheelDone ? 2 : 1)) : all;
  const who = spin ? spin.names[spin.pos]! : '';
  return (
    <div className="space-y-4 text-center">
      <FfaWheel names={wheelNames} pos={turning ? spin?.pos : undefined} at={turning ? spin?.at : undefined} seconds={seconds} size={size} />
      {spinning && <p className="font-display text-3xl uppercase">Spinning...</p>}
      {landed && <p className="font-display text-3xl uppercase">{who} is number {wheelDone ? names.indexOf(who) + 1 : picked.length}!</p>}
      {waiting && (
        <>
          <p className="text-text-muted">Who throws number {picked.length + 1}?</p>
          <div className="flex flex-wrap justify-center gap-2">
            {onSpin && <Button variant="primary" size="lg" icon={Dices} onClick={onSpin}>Spin the wheel</Button>}
            {onSkip && picked.length > 0 && <Button size="lg" icon={FastForward} onClick={onSkip}>Skip: assign the rest randomly</Button>}
          </div>
        </>
      )}
      {placed.length > 0 && (
        <ol className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-lg">
          {placed.map((name, i) => <li key={name}><span className="text-text-muted">{i + 1}.</span> <strong>{name}</strong></li>)}
        </ol>
      )}
    </div>
  );
}
