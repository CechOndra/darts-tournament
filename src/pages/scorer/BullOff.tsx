import { Check, RotateCcw } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { Button } from '../../components/ui.tsx';
import { BOARD_RADII, bullDartsNeeded, type BullDart } from '../../engine/bullOff.ts';
import type { MatchView } from '../../engine/match.ts';
import { teamName } from '../../engine/selectors.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { Side } from '../../engine/types.ts';
import { useDispatch } from '../../hooks/TransportProvider.tsx';
import { useMayScore } from './RemoteSeat.tsx';

const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
/** Zoomed to just past the treble ring: a bull-off dart rarely lands further out, and the bull gets big enough to tap. */
const VIEW = 0.7;
const SIDE_COLOR: Record<Side, string> = { home: '#2563eb', away: '#f97316' };

function wedge(r0: number, r1: number, i: number): string {
  const a0 = ((i * 18 - 99) * Math.PI) / 180;
  const a1 = ((i * 18 - 81) * Math.PI) / 180;
  const p = (r: number, a: number) => `${(r * Math.cos(a)).toFixed(4)} ${(r * Math.sin(a)).toFixed(4)}`;
  return `M${p(r0, a0)} L${p(r1, a0)} A${r1} ${r1} 0 0 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
}

/** The middle of a dartboard; tap it to say where a dart landed. */
function Board({ marks, pending, onTap, size = 'min(100%, 36vh)' }: { marks: { side: Side; dart: BullDart }[]; pending: BullDart | null; onTap?: (d: BullDart) => void; size?: string }) {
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
      {marks.map(({ side, dart }, i) => (
        <circle key={i} cx={dart.x} cy={dart.y} r={0.02} fill={SIDE_COLOR[side]} stroke="#fff" strokeWidth={0.006} />
      ))}
      {pending && <circle cx={pending.x} cy={pending.y} r={0.024} fill="none" stroke="#fff" strokeWidth={0.008} />}
    </svg>
  );
}

/**
 * Bull-off: each side taps where its dart landed (on one tablet in turn; remote, each phone its own side).
 * Once every dart is in, the closest decides who throws first.
 */
export function BullOffPanel({ state, view, onManual }: { state: TournamentState; view: MatchView; onManual: (s: Side) => void }) {
  const dispatch = useDispatch();
  const mayScore = useMayScore();
  const [pending, setPending] = useState<BullDart | null>(null);
  const [manual, setManual] = useState(false);
  const setup = view.setup!;
  const legIndex = view.currentLegIndex;
  const sides: Side[] = ['home', 'away'];
  const name = (s: Side) => teamName(state, view.teamIds[s]);
  const players = (s: Side) => state.teams.find((t) => t.id === view.teamIds[s])?.playerIds.length ?? 1;
  const need = (s: Side) => bullDartsNeeded(setup.decision, players(s));
  const darts = (s: Side) => setup.bullOff?.[s] ?? [];
  const open = sides.filter((s) => darts(s).length < need(s));
  const inputSide = open.find((s) => mayScore(view.teamIds[s]));
  const marks = sides.flatMap((s) => darts(s).map((dart) => ({ side: s, dart })));
  const confirm = () => {
    if (!pending || !inputSide) return;
    void dispatch({ type: 'BULL_OFF_DART', legIndex, side: inputSide, x: pending.x, y: pending.y }, { persist: 'immediate' });
    setPending(null);
  };
  return (
    <div className="space-y-2">
      <ul className="grid grid-cols-2 gap-2 text-sm">
        {sides.map((s) => (
          <li key={s} className="flex items-center justify-between gap-2 rounded-md border border-border-subtle px-2 py-1">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: SIDE_COLOR[s] }} />
              <span className="truncate font-semibold">{name(s)}</span>
            </span>
            <span className="shrink-0 text-text-muted">
              {darts(s).length}/{need(s)}
            </span>
          </li>
        ))}
      </ul>
      {(setup.bullOffTies ?? 0) > 0 && marks.length === 0 && <p className="rounded-md bg-accent-warning/15 px-3 py-1 text-center text-sm font-semibold">Level! Throw the bull again.</p>}
      <p className="text-center font-semibold">
        {inputSide
          ? `${name(inputSide)}${need(inputSide) > 1 ? ` (dart ${darts(inputSide).length + 1} of ${need(inputSide)})` : ''}: tap where the dart landed`
          : `Waiting for ${open.map(name).join(' and ')}`}
      </p>
      <Board marks={marks} pending={pending} onTap={inputSide ? setPending : undefined} />
      <div className="grid grid-cols-2 gap-2">
        <Button
          icon={RotateCcw}
          disabled={!sides.some((s) => darts(s).length && mayScore(view.teamIds[s]))}
          onClick={() => {
            const s = [...sides].reverse().find((x) => darts(x).length && mayScore(view.teamIds[x]));
            if (s) void dispatch({ type: 'BULL_OFF_UNDO', legIndex, side: s }, { persist: 'immediate' });
          }}
        >
          Undo
        </Button>
        <Button variant="primary" icon={Check} disabled={!pending} onClick={confirm}>
          Confirm
        </Button>
      </div>
      <button type="button" className="mx-auto block text-xs text-text-muted underline" onClick={() => setManual(!manual)}>
        {manual ? 'Hide' : 'Or just pick the winner'}
      </button>
      {manual && (
        <div className="grid grid-cols-2 gap-2">
          {sides.map((s) => (
            <Button key={s} size="sm" onClick={() => onManual(s)}>
              <span className="truncate">{name(s)} won</span>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** After the bull-off: who won, with both darts on the board (shown until the game starts). */
export function BullOffResult({ state, view }: { state: TournamentState; view: MatchView }) {
  const setup = view.setup;
  if (!setup?.firstTeam || !setup.bullOff || setup.resolvedBy !== 'BULL_UP') return null;
  const marks = (['home', 'away'] as Side[]).flatMap((s) => (setup.bullOff?.[s] ?? []).map((dart) => ({ side: s, dart })));
  if (!marks.length) return null;
  return (
    <div className="space-y-2 text-center">
      <p className="font-display text-xl font-bold uppercase">
        <span style={{ color: SIDE_COLOR[setup.firstTeam] }}>{teamName(state, view.teamIds[setup.firstTeam])}</span> wins the bull-off
      </p>
      <Board marks={marks} pending={null} size="min(100%, 28vh)" />
    </div>
  );
}
