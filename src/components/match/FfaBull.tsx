import { Check, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { BOARD_RADII, bullDistance, bullOrder, type BullDart } from '../../engine/bullOff.ts';
import { ffaLabels, type FfaGame } from '../../engine/ffa.ts';
import { Button } from '../ui.tsx';
import { BullBoard } from './BullBoard.tsx';

const COLORS = ['#2563eb', '#f97316', '#a855f7', '#06b6d4', '#ec4899', '#eab308', '#78716c', '#14b8a6'];

/** Bull-off for the throwing order: one dart each, the closest starts. Without `onBull` it only shows the darts. */
export function FfaBullPanel({ game, size, onBull, onUndo, onSkip, waiting }: { game: FfaGame; size?: string; onBull?: (d: BullDart) => void; onUndo?: () => void; onSkip?: () => void; waiting?: string }) {
  const [pending, setPending] = useState<BullDart | null>(null);
  const names = ffaLabels(game.config);
  const darts = game.config.bullOff ?? [];
  const { group, thrown, next, place, again } = bullOrder(names.length, darts);
  const tap = onBull && !waiting;
  return (
    <div className="mx-auto w-full max-w-2xl space-y-3 text-center">
      {again && <p className="rounded-md bg-accent-warning/15 px-3 py-1 font-semibold">Level! {group.map((p) => names[p]).join(' and ')} throw again for place {place}.</p>}
      <p role="status" className="font-display text-2xl uppercase">{next !== null && `${names[next]}: one dart at the bull`}</p>
      <BullBoard marks={thrown.map((dart, i) => ({ color: COLORS[group[i]!]!, dart }))} pending={pending} onTap={tap ? setPending : undefined} size={size} />
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1">
        {group.map((p, i) => (
          <li key={p} className={`flex items-center gap-1.5 ${p === next ? 'font-bold' : ''}`}>
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: COLORS[p] }} />
            {names[p]}
            {thrown[i] && <span className="text-text-muted">{bullDistance(thrown[i]) <= BOARD_RADII.innerBull ? 'Bullseye' : `${Math.round(bullDistance(thrown[i]) * 170)} mm`}</span>}
          </li>
        ))}
      </ul>
      {onBull && (
        <>
          {waiting && <p className="font-semibold">Waiting for {waiting} to throw</p>}
          <p className="text-sm text-text-muted">
            Tap where the dart landed. With AutoDarts on Auto it appears by itself: do not tap.{group.length > 3 && ' After three darts take them out, then the next players throw. The drawing remembers them.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button icon={RotateCcw} disabled={!darts.length} onClick={onUndo}>Undo</Button>
            <Button
              variant="primary"
              icon={Check}
              disabled={!pending || !tap}
              onClick={() => {
                if (pending) onBull(pending);
                setPending(null);
              }}
            >
              Confirm
            </Button>
            <Button variant="ghost" onClick={onSkip}>Skip: throw as listed</Button>
          </div>
        </>
      )}
    </div>
  );
}
