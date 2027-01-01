import { useEffect, useRef, useState } from 'react';
import { TennisBall } from '../../components/match/TennisBall.tsx';
import { ffaLabels, ffaView, type FfaGame } from '../../engine/ffa.ts';
import { TENNIS_SAYS, type TennisResult } from '../../engine/ffaGames.ts';

const SHOW_MS = 2800;
type Point = { result: Exclude<TennisResult, 'HIT'>; call: string; who: string; key: number };

/** Tennis: the end of every point, big across the stage for a moment (ace, failed serve, net, out). Styles in index.css. */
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
    // The ace belongs to the server, the other ways to the player who missed.
    setPoint({ result: visit.tennis, call: visit.call ?? '', who: names[visit.tennis === 'ACE' ? 1 - visit.player : visit.player]!, key: count });
    const timer = setTimeout(() => setPoint(null), SHOW_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  if (!point) return null;
  const { result } = point;
  return (
    <div key={point.key} role="status" className="tennis-point pointer-events-none fixed inset-0 z-40 overflow-hidden" data-result={result}>
      {result === 'ACE' && <div className="tennis-rays" />}
      {result === 'OUT' ? <div className="tennis-line" /> : result !== 'ACE' && <div className="tennis-net" />}
      <div className="tennis-ball"><TennisBall className="h-full w-full" /></div>
      <div className="tennis-words">
        <p className="tennis-who">{point.who}</p>
        <p className="tennis-big">{TENNIS_SAYS[result]}{result === 'ACE' || result === 'OUT' ? '!' : ''}</p>
        <p className="tennis-call">{point.call}</p>
      </div>
    </div>
  );
}
