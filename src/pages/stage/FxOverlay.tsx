import type { CSSProperties } from 'react';
import { GameIcon } from '../../components/match/GameIcon.tsx';
import { ffaEvents, type FfaGame } from '../../engine/ffa.ts';
import { fxMs, GEAR_ICON, TONE, type FxKind, type Weapon } from '../../engine/ffaFx.ts';
import { useFxQueue } from './useFxQueue.ts';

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
  POISON: { color: '#84cc16', icon: 'poison-bottle', move: 'shake' },
  CURE: { color: '#4ade80', icon: 'health-potion', move: 'beat' },
  CURSE: { color: '#c084fc', icon: 'cursed-star', move: 'shake', rays: true },
  ALARM: { color: '#ef4444', icon: 'ringing-bell', move: 'shake', rays: true },
  COMBO: { color: '#a3e635', icon: 'crossed-swords', move: 'burst', rays: true, bits: true },
  WON: { color: '#fde047', icon: 'laurel-crown', move: 'pop', rays: true, bits: true },
};

/** Killer and the monster game: the big moments of the latest dart, one after the other across the whole stage. */
export function FxOverlay({ game }: { game: FfaGame }) {
  const now = useFxQueue(ffaEvents(game));
  if (!now) return null;
  const { event } = now;
  const look = LOOK[event.kind];
  // Good news is light and comes up, bad news is dark and comes down. A hit is good only when it is the monster that takes it.
  const tone = event.bad ? 'bad' : event.kind === 'HIT' && game.config.game === 'BOSS' ? 'good' : TONE[event.kind];
  const color = event.bad ? '#f87171' : tone === 'good' && event.kind === 'HIT' ? '#fbbf24' : look.color;
  const weapon = event.kind === 'CHEST';
  const chest = weapon || event.kind === 'RARE' || event.kind === 'EPIC';
  return (
    <div key={now.key} role="status" className={`fx ${tone ? `fx-${tone}` : ''}`} style={{ '--fx': color, '--fx-ms': `${fxMs(event.kind)}ms` } as CSSProperties}>
      {(tone ? tone === 'good' : look.rays) && <div className="fx-rays" />}
      {tone === 'bad' && Array.from({ length: 22 }, (_, k) => <i key={k} className="fx-ash" style={{ left: `${(k * 37) % 100}%`, '--w': `${(k % 6) * 0.13}s` } as CSSProperties} />)}
      <div className="fx-art">
        {chest && <span className="fx-chest"><GameIcon name="locked-chest" className="size-full" /></span>}
        <span className={`fx-icon fx-${look.move}`}><GameIcon name={weapon ? GEAR_ICON[event.icon as Weapon] : (event.icon ?? look.icon)} className="size-full" /></span>
        {(tone ? tone === 'good' : look.bits) && Array.from({ length: 18 }, (_, k) => <i key={k} className="fx-bit" style={{ '--a': `${k * 20}deg`, '--d': `${30 + ((k * 7) % 5) * 7}vh` } as CSSProperties} />)}
      </div>
      <div className="fx-words">
        <p className="fx-who">{event.who}</p>
        <p className="fx-big" style={{ fontSize: `min(23vh, ${Math.min(14, 130 / event.big.length)}vw)` }}>{event.big}!</p>
        <p className="fx-text">{event.text}</p>
      </div>
    </div>
  );
}
