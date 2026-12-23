import { useEffect, useRef, useState } from 'react';
import { Button } from '../../components/ui.tsx';
import { BOARD_RADII } from '../../engine/bullOff.ts';
import { MARKS, ring, validMarks, type Point } from '../../services/replayZoom.ts';

/** Click four points on a still of the board camera. Marks are kept for the unrotated picture. */
export function ZoomSetup({ still, rotated, marks, save, close }: { still: HTMLCanvasElement; rotated: boolean; marks?: Point[]; save: (marks?: Point[]) => void; close: () => void }) {
  const [points, setPoints] = useState<Point[]>(marks ?? []);
  const picture = useRef<HTMLDivElement>(null);
  useEffect(() => { picture.current?.replaceChildren(still); }, [still]);
  const turn = (p: Point) => rotated ? { x: 1 - p.x, y: 1 - p.y } : p;
  const done = points.length === MARKS.length;
  const good = validMarks(points);
  return <section className="space-y-2 rounded-lg border border-border-strong p-3">
    <p role="status" className="font-semibold">
      {!done ? `${points.length + 1} of 4: click the outer edge of the double ring, in the middle of ${MARKS[points.length]}`
        : good ? 'The lines should follow the rings and the bull. If not, start over.' : 'Those points do not fit a board. Start over: 20, 6, 3, 11.'}
    </p>
    <div className="relative cursor-crosshair overflow-hidden rounded-lg" onPointerDown={e => {
      if (done) return;
      const box = e.currentTarget.getBoundingClientRect();
      setPoints([...points, turn({ x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height })]);
    }}>
      <div ref={picture} className="[&_canvas]:block [&_canvas]:w-full" style={rotated ? { transform: 'rotate(180deg)' } : undefined} />
      <svg viewBox="0 0 16 9" className="absolute inset-0 h-full w-full" aria-hidden>
        {good && [1, BOARD_RADII.trebleOut, BOARD_RADII.outerBull].map(r => <polygon key={r} fill="none" stroke="#22d3ee" strokeWidth={0.03}
          points={ring(points, r).map(turn).map(p => p.x * 16 + ',' + p.y * 9).join(' ')} />)}
        {points.map(turn).map((p, i) => <circle key={i} cx={p.x * 16} cy={p.y * 9} r={0.07} fill="#f97316" stroke="#fff" strokeWidth={0.02} />)}
      </svg>
    </div>
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="primary" disabled={!good} onClick={() => save(points)}>Save</Button>
      <Button size="sm" disabled={!points.length} onClick={() => setPoints([])}>Start over</Button>
      <Button size="sm" variant="ghost" onClick={close}>Cancel</Button>
      {marks && <Button size="sm" variant="ghost" onClick={() => save(undefined)}>Remove zoom</Button>}
    </div>
  </section>;
}
