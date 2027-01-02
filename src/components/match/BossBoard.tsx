import { useEffect, useRef, useState } from 'react';
import { ROOM, TRAIT, type BossView } from '../../engine/boss.ts';
import { GameIcon } from './GameIcon.tsx';

/** The monster's health, or the points of a bet. As high as the text around it. */
function Bar({ now, max, color, label, text, mark }: { now: number; max: number; color: string; label: string; text: string | number; /** A line on the bar. */ mark?: number }) {
  return (
    <span className="relative block h-[1.5em] w-full overflow-hidden rounded-md bg-slate-950 ring-2 ring-slate-950" role="img" aria-label={label}>
      <span className="absolute inset-y-0 left-0 transition-[width] duration-700" style={{ width: `${(100 * now) / max}%`, background: color }} />
      {mark !== undefined && <span className="absolute inset-y-0 w-[0.1em] bg-white" style={{ left: `${(100 * mark) / max}%` }} />}
      <span className="absolute inset-0 grid place-items-center font-display leading-none font-bold text-white tabular-nums [text-shadow:0_1px_3px_#000]">{text}</span>
    </span>
  );
}
export const HealthBar = ({ monster: { hp, max, angry, rage } }: { monster: NonNullable<BossView['monster']> }) => <Bar now={hp} max={max} color={angry ? '#ef4444' : '#22c55e'} label={`${hp} of ${max} health`} text={hp} mark={angry ? undefined : rage} />;
export const BetBar = ({ bet }: { bet: NonNullable<BossView['bet']> }) => <Bar now={bet.scored} max={bet.points} color="#f59e0b" label={`${bet.scored} of ${bet.points} points`} text={`${bet.scored} / ${bet.points}`} />;
export const PlayBar = ({ play }: { play: NonNullable<BossView['play']> }) => <Bar now={play.done} max={play.need} color="#f59e0b" label={`${play.done} of ${play.need} hits`} text={`${play.done} / ${play.need}`} />;

/** What is left of a player, in a game with health points. Nothing in a game with hearts. */
export function LifeBar({ boss, i, className, height }: { boss?: BossView; i: number; className?: string; height?: string }) {
  const health = boss?.health?.[i];
  if (!health) return null;
  const part = health.now / health.max;
  return (
    <span className={`block w-full shrink-0 overflow-hidden rounded-full bg-slate-800 ${className ?? ''}`} style={{ height }} role="img" aria-label={`${health.now} of ${health.max} health`}>
      <span className="block h-full transition-[width] duration-700" style={{ width: `${100 * part}%`, background: part > 0.5 ? '#22c55e' : part > 0.25 ? '#f59e0b' : '#ef4444' }} />
    </span>
  );
}

/** The dungeon as a row of rooms: done, here, and still to come. */
function RoomMap({ boss }: { boss: BossView }) {
  if (!boss.rooms) return null;
  return (
    <span className="flex flex-wrap items-center gap-[0.35em]" role="img" aria-label={boss.title}>
      {boss.rooms.map((room, i) => (
        <span key={i} className={`grid size-[1.7em] place-items-center rounded-md ${i === boss.at ? 'bg-amber-400 text-slate-900' : i < boss.at ? 'bg-slate-600 text-slate-300' : 'bg-slate-800 text-slate-400'}`}>
          {room ? <GameIcon name={room === 'BOSS' ? 'crowned-skull' : ROOM[room].icon} className="size-[1.2em]" /> : <span className="font-display leading-none font-bold">?</span>}
        </span>
      ))}
    </span>
  );
}

/** The monster's picture. It shakes when it is hit, and the damage flies off. */
export function MonsterArt({ monster, className }: { monster: NonNullable<BossView['monster']>; className: string }) {
  const [hit, setHit] = useState<{ n: number; key: number } | null>(null);
  const before = useRef(monster);
  useEffect(() => {
    const old = before.current;
    before.current = monster;
    if (old.id === monster.id && old.max === monster.max && old.hp > monster.hp) setHit({ n: old.hp - monster.hp, key: monster.hp });
  }, [monster]);
  return (
    <span className={`relative inline-grid place-items-center ${className}`} style={{ color: monster.color }}>
      <span key={hit?.key} className={hit ? 'monster-hit size-full' : 'size-full'}><GameIcon name={monster.icon} label={monster.name} className={`size-full ${monster.angry ? 'monster-angry' : 'monster-idle'}`} /></span>
      {hit && <span key={`n${hit.key}`} className="monster-damage font-display font-bold tabular-nums" aria-hidden>-{hit.n}</span>}
    </span>
  );
}

/** The monster in one row, above the cards of the scorer, the guests and the "Cards only" stage. */
export function BossStrip({ boss, size = 'md' }: { boss: BossView; size?: 'md' | 'xl' }) {
  const { monster, bet, play, game } = boss;
  const traits = monster && (monster.story ?? (monster.trait && `${TRAIT[monster.trait].name}: ${TRAIT[monster.trait].text}`));
  return (
    <div className={`col-span-full flex min-w-0 items-center gap-3 rounded-md bg-slate-900 text-white ${size === 'xl' ? 'p-6 text-4xl' : 'px-2 py-0.5 text-sm'}`}>
      {monster ? <MonsterArt monster={monster} className={size === 'xl' ? 'size-40' : 'size-10'} /> : boss.kind !== 'DOORS' && <GameIcon name={game?.icon ?? ROOM[boss.kind].icon} className={size === 'xl' ? 'size-40' : 'size-10'} />}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 truncate font-display font-bold tracking-wide uppercase">{monster?.name ?? (boss.kind === 'DOORS' ? 'Choose a door' : (game ?? ROOM[boss.kind]).name)}{monster?.angry && monster.hp > 0 && <span className="text-red-400"> · enraged</span>}{traits && <span className="font-sans text-[0.85em] font-normal tracking-normal normal-case max-sm:hidden"> · {traits}</span>}{(bet ?? play) && ` · ${(bet ?? play)!.left} visits left`}</p>
          <RoomMap boss={boss} />
        </div>
        {monster && <HealthBar monster={monster} />}
        {bet && <BetBar bet={bet} />}
        {play && <PlayBar play={play} />}
      </div>
    </div>
  );
}
