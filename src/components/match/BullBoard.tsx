import { useRef, type PointerEvent } from 'react';
import { BOARD_RADII, type BullDart } from '../../engine/bullOff.ts';

const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
/** Zoomed to just past the treble ring: a bull-off dart rarely lands further out, and the bull gets big enough to tap. */
const VIEW = 0.7;

function wedge(r0: number, r1: number, i: number): string {
  const a0 = ((i * 18 - 99) * Math.PI) / 180;
  const a1 = ((i * 18 - 81) * Math.PI) / 180;
  const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(4)} ${(r * Math.sin(a)).toFixed(4)}`;
  return `M${p(r0, a0)} L${p(r1, a0)} A${r1} ${r1} 0 0 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
}

/** The middle of a dartboard; tap it to say where a dart landed. */
export function BullBoard({ marks, pending, onTap, size = 'min(100%, 36vh)' }: { marks: { color: string; dart: BullDart }[]; pending: BullDart | null; onTap?: (d: BullDart) => void; size?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const tap = (e: PointerEvent<SVGSVGElement>) => {
    const svg = ref.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m || !onTap) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    onTap({ x: pt.x, y: pt.y });
  };
  const R = BOARD_RADII;
  return (
    <svg
      ref={ref}
      viewBox={`${-VIEW} ${-VIEW} ${2 * VIEW} ${2 * VIEW}`}
      className={`mx-auto block aspect-square touch-none rounded-full bg-[#1b1b1b] ${onTap ? 'cursor-crosshair' : ''}`}
      style={{ width: size }}
      onPointerDown={tap}
      role="img"
      aria-label="Dartboard: tap where the dart landed"
    >
      {ORDER.map((n, i) => (
        <g key={n}>
          <path d={wedge(R.outerBull, R.trebleIn, i)} fill={i % 2 ? '#efe3c4' : '#1b1b1b'} />
          <path d={wedge(R.trebleIn, R.trebleOut, i)} fill={i % 2 ? '#1f8f4e' : '#d23a3a'} />
          <path d={wedge(R.trebleOut, VIEW, i)} fill={i % 2 ? '#efe3c4' : '#1b1b1b'} />
          <text
            x={0.655 * Math.cos(((i * 18 - 90) * Math.PI) / 180)}
            y={0.655 * Math.sin(((i * 18 - 90) * Math.PI) / 180)}
            fontSize={0.055}
            fontWeight={700}
            textAnchor="middle"
            dominantBaseline="central"
            fill={i % 2 ? '#1b1b1b' : '#efe3c4'}
          >
            {n}
          </text>
        </g>
      ))}
      <circle r={R.outerBull} fill="#1f8f4e" />
      <circle r={R.innerBull} fill="#d23a3a" />
      {marks.map(({ color, dart }, i) => (
        <circle key={i} cx={dart.x} cy={dart.y} r={0.02} fill={color} stroke="#fff" strokeWidth={0.006} />
      ))}
      {pending && <circle cx={pending.x} cy={pending.y} r={0.024} fill="none" stroke="#fff" strokeWidth={0.008} />}
    </svg>
  );
}
