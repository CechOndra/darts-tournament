import { useEffect, useRef, useState } from 'react';
import { TennisBall } from '../../components/match/TennisBall.tsx';
import { ffaLabels, ffaView, type FfaGame } from '../../engine/ffa.ts';
import { TENNIS_SAYS, type TennisResult } from '../../engine/ffaGames.ts';

const SHOW_MS = 2800;
type Point = { result: Exclude<TennisResult, 'HIT'>; call: string; who: string; key: number };
/** The great shots belong to who played them, the rest to who missed (also the ball nobody could reach). */
const SHOT: TennisResult[] = ['ACE', 'WINNER', 'LINE'];

/** A ball played short: it drops right behind the net, and the dive comes too late. */
const ShortBall = () => (
  <svg viewBox="0 0 1600 500" className="tennis-drop" aria-hidden>
    <path d="M0 462H1600" stroke="#fff" strokeWidth="10" />
    <path d="M60 330Q440 -190 800 430Q845 350 890 430" fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="4 18" strokeLinecap="round" opacity="0.6" />
    <g stroke="#fff"><path d="M640 460V310" strokeWidth="14" /><path d="M640 312l-60 20M640 360l-60 20M640 410l-60 20M610 322v130M585 330v130" strokeWidth="4" opacity="0.6" /></g>
    <g className="tennis-dive" stroke="#fff" strokeLinecap="round" fill="none">
      <ellipse cx="1060" cy="428" rx="58" ry="30" strokeWidth="9" />
      <path d="M1026 408v40M1060 399v58M1094 408v40M1004 428h112" strokeWidth="3" opacity="0.7" />
      <path d="M1120 428L1178 424" strokeWidth="15" />
      <path d="M1178 424L1290 396L1420 420L1540 384M1420 420L1550 448M1290 396L1230 448" strokeWidth="26" strokeLinejoin="round" />
      <circle cx="1268" cy="350" r="32" fill="#fff" stroke="none" />
    </g>
    <g className="tennis-drop-x"><g className="tennis-drop-y"><TennisBall className="overflow-visible" size={64} /></g></g>
  </svg>
);

/** Tennis: the end of every point, big across the stage for a moment (ace, great shot, failed serve, net, out). Styles in index.css. */
export function TennisOverlay({ game }: { game: FfaGame }) {
  const visit = ffaView(game).lastCompleted?.visit;
  const count = game.darts.length;
  const [point, setPoint] = useState<Point | null>(null);
  const prev = useRef(count);
  useEffect(() => {
    // More than one at once: the "Next player" key fills the visit with misses.
    const added = count > prev.current;
    prev.current = count;
    // The next dart or an undo clears it.
    if (!added || !visit || visit.darts.length !== 3 || !visit.tennis || visit.tennis === 'HIT' || ffaView(game).visit.length) return setPoint(null);
    const names = ffaLabels(game.config);
    setPoint({ result: visit.tennis, call: visit.call ?? '', who: names[SHOT.includes(visit.tennis) ? 1 - visit.player : visit.player]!, key: count });
    const timer = setTimeout(() => setPoint(null), SHOW_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  if (!point) return null;
  const { result } = point;
  return (
    <div key={point.key} role="status" className="tennis-point pointer-events-none fixed inset-0 z-40 overflow-hidden" data-result={result}>
      {(result === 'ACE' || result === 'WINNER') && <div className="tennis-rays" />}
      {(result === 'OUT' || result === 'LINE') && <div className="tennis-line" />}
      {(result === 'FAULT' || result === 'NET') && <div className="tennis-net" />}
      {result === 'LINE' && <div className="tennis-boom" />}
      {result === 'DROP' ? <ShortBall /> : <div className="tennis-ball"><TennisBall className="h-full w-full" /></div>}
      <div className="tennis-words">
        <p className="tennis-who">{point.who}</p>
        <p className="tennis-big">{TENNIS_SAYS[result]}{result === 'FAULT' || result === 'NET' ? '' : '!'}</p>
        <p className="tennis-call">{point.call}</p>
      </div>
    </div>
  );
}
