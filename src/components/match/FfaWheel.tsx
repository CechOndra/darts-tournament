import { Dices } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FfaGame } from '../../engine/ffa.ts';
import { Button } from '../ui.tsx';

const COLORS = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#9b5de5', '#f15bb5', '#43aa8b', '#f9c74f'];
export const WHEEL_SPIN_MS = 5000;
const R = 100;

const point = (deg: number, r = R): [number, number] => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [R + r * Math.cos(a), R + r * Math.sin(a)];
};

/** Final angle that puts segment `pick` under the pointer at the top (several full turns first). */
export const wheelAngle = (pick: number, n: number): number => 360 * 6 - ((pick + 0.5) * 360) / n;

/**
 * Fortune wheel. `pick` undefined = waiting; once set the wheel turns to it. `spunAt` makes a spin that happened
 * long ago (a screen opened later) show the result straight away instead of replaying.
 */
export function FfaWheel({ names, pick, spunAt, size = 320 }: { names: string[]; pick?: number; spunAt?: number; size?: number }) {
  const n = names.length;
  const fresh = pick !== undefined && spunAt !== undefined && Date.now() - spunAt < WHEEL_SPIN_MS + 2000;
  const [deg, setDeg] = useState(pick !== undefined && !fresh ? wheelAngle(pick, n) % 360 : 0);
  const [spinning, setSpinning] = useState(false);
  useEffect(() => {
    if (pick === undefined) {
      setSpinning(false);
      setDeg(0);
      return;
    }
    if (!fresh) return;
    setSpinning(true);
    const f = requestAnimationFrame(() => requestAnimationFrame(() => setDeg(wheelAngle(pick, n))));
    const t = setTimeout(() => setSpinning(false), WHEEL_SPIN_MS);
    return () => {
      cancelAnimationFrame(f);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick, spunAt]);
  const seg = 360 / n;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }} aria-label={pick === undefined ? 'Fortune wheel' : `The wheel picked ${names[pick]}`}>
      <svg viewBox="0 0 200 200" width={size} height={size} className="overflow-visible">
        <g style={{ transform: `rotate(${deg}deg)`, transformOrigin: '100px 100px', transition: spinning ? `transform ${WHEEL_SPIN_MS}ms cubic-bezier(0.12, 0.6, 0.15, 1)` : 'none' }}>
          {names.map((name, i) => {
            const [x1, y1] = point(i * seg);
            const [x2, y2] = point((i + 1) * seg);
            const [tx, ty] = point((i + 0.5) * seg, R * 0.62);
            return (
              <g key={i}>
                <path d={`M${R} ${R} L${x1} ${y1} A${R} ${R} 0 ${seg > 180 ? 1 : 0} 1 ${x2} ${y2} Z`} fill={COLORS[i % COLORS.length]} stroke="#fff" strokeWidth="1.5" />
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

/** The wheel screen of a game: waiting for the spin, spinning, then who goes first. Null when it is not needed. */
export function FfaWheelPanel({ game, size, onSpin }: { game: FfaGame; size: number; onSpin?: () => void }) {
  const { names, starter, spunAt, wheel } = game.config;
  const turning = useRecent(spunAt, WHEEL_SPIN_MS + 2500);
  const pending = !!wheel && starter === undefined;
  if (!pending && !turning) return null;
  const landed = starter !== undefined && spunAt !== undefined && Date.now() - spunAt >= WHEEL_SPIN_MS;
  return (
    <div className="space-y-4 text-center">
      <FfaWheel names={names} pick={starter} spunAt={spunAt} size={size} />
      {landed ? (
        <p className="font-display text-3xl uppercase">{names[starter!]} throws first!</p>
      ) : pending ? (
        <>
          <p className="text-text-muted">The wheel decides who throws first.</p>
          {onSpin && <Button variant="primary" size="lg" icon={Dices} onClick={onSpin}>Spin the wheel</Button>}
        </>
      ) : (
        <p className="font-display text-3xl uppercase">Spinning...</p>
      )}
    </div>
  );
}
