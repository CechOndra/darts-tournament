import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { GameIcon } from '../../components/match/GameIcon.tsx';
import { ffaEvents, type FfaGame } from '../../engine/ffa.ts';
import { GEAR_ICON, type FxEvent, type FxKind, type Weapon } from '../../engine/ffaFx.ts';

/** How long one moment stays. DartSounds plays their sounds in the same rhythm. */
export const FX_MS = 1900;

/** Colour, picture and the way it comes in (index.css, `.fx-*`). */
const LOOK: Record<FxKind, { color: string; icon: string; move: string; bits?: boolean; rays?: boolean }> = {
  KILLER: { color: '#ef4444', icon: 'crowned-skull', move: 'rise', rays: true, bits: true },
  HIT: { color: '#f87171', icon: 'wolverine-claws', move: 'slash' },
  OUT: { color: '#f97316', icon: 'tombstone', move: 'slam', bits: true, rays: true },
  HEAL: { color: '#4ade80', icon: 'hearts', move: 'beat' },
  CHEST: { color: '#fbbf24', icon: 'locked-chest', move: 'pop', rays: true, bits: true },
  SHIELD: { color: '#a5b4fc', icon: 'shield', move: 'rise' },
  BLOCK: { color: '#a5b4fc', icon: 'shield', move: 'shake', bits: true },
  DODGE: { color: '#38bdf8', icon: 'dodging', move: 'dash' },
  TRAP: { color: '#c084fc', icon: 'thunder-skull', move: 'shake', bits: true },
  BACK: { color: '#fef9c3', icon: 'angel-wings', move: 'rise', rays: true },
  STORM: { color: '#e0e7ff', icon: 'heavy-lightning', move: 'flash', rays: true },
  CRIT: { color: '#facc15', icon: 'targeted', move: 'shake', bits: true },
  HURT: { color: '#ef4444', icon: 'thunder-skull', move: 'lunge' },
  RAGE: { color: '#ef4444', icon: 'thunder-skull', move: 'shake', rays: true },
  DOWN: { color: '#94a3b8', icon: 'tombstone', move: 'slam' },
  SLAIN: { color: '#facc15', icon: 'thunder-skull', move: 'burst', rays: true, bits: true },
  DOOR: { color: '#fb923c', icon: 'wooden-door', move: 'zoom' },
  LOST: { color: '#ef4444', icon: 'thunder-skull', move: 'lunge', rays: true },
  RARE: { color: '#e879f9', icon: 'gems', move: 'pop', rays: true, bits: true },
  EPIC: { color: '#fde047', icon: 'jewel-crown', move: 'pop', rays: true, bits: true },
};

/** Killer and the monster game: the big moments of the latest dart, one after the other across the whole stage. */
export function FxOverlay({ game }: { game: FfaGame }) {
  const all = ffaEvents(game);
  const [queue, setQueue] = useState<{ key: number; event: FxEvent }[]>([]);
  const seen = useRef(all.length);
  useEffect(() => {
    const fresh = all.slice(seen.current);
    const undone = all.length < seen.current;
    seen.current = all.length;
    // A new moment replaces what is still waiting: the next dart matters more than the last one. An undo clears everything.
    if (undone) setQueue([]);
    else if (fresh.length) setQueue(fresh.slice(-5).map((event, i) => ({ key: all.length * 10 + i, event })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all.length]);
  const now = queue[0];
  useEffect(() => {
    if (!now) return;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), FX_MS);
    return () => clearTimeout(timer);
  }, [now]);
  if (!now) return null;
  const { event } = now;
  const look = LOOK[event.kind];
  const weapon = event.kind === 'CHEST';
  const chest = weapon || event.kind === 'RARE' || event.kind === 'EPIC';
  return (
    <div key={now.key} role="status" className="fx" style={{ '--fx': look.color, '--fx-ms': `${FX_MS}ms` } as CSSProperties}>
      {look.rays && <div className="fx-rays" />}
      <div className="fx-art">
        {chest && <span className="fx-chest"><GameIcon name="locked-chest" className="size-full" /></span>}
        <span className={`fx-icon fx-${look.move}`}><GameIcon name={weapon ? GEAR_ICON[event.icon as Weapon] : (event.icon ?? look.icon)} className="size-full" /></span>
        {look.bits && Array.from({ length: 18 }, (_, k) => <i key={k} className="fx-bit" style={{ '--a': `${k * 20}deg`, '--d': `${30 + ((k * 7) % 5) * 7}vh` } as CSSProperties} />)}
      </div>
      <div className="fx-words">
        <p className="fx-who">{event.who}</p>
        <p className="fx-big" style={{ fontSize: `min(23vh, ${Math.min(14, 130 / event.big.length)}vw)` }}>{event.big}!</p>
        <p className="fx-text">{event.text}</p>
      </div>
    </div>
  );
}
