import { useEffect, useRef, useState } from 'react';
import { DOOR_COLOR, ROOM, TRAIT, type BossView } from '../../engine/boss.ts';
import { ffaLabels, ffaScore, ffaView, type FfaGame } from '../../engine/ffa.ts';
import { GameIcon, GearIcons, RelicIcons } from './GameIcon.tsx';
import { FinishPanel, Photo, px, StageDartboard, useHeld, VisitWindow } from './StageBoardParts.tsx';

/** The monster's health. As high as the text around it. */
function HealthBar({ monster }: { monster: NonNullable<BossView['monster']> }) {
  return (
    <span className="relative block h-[1.5em] w-full overflow-hidden rounded-md bg-slate-950 ring-2 ring-slate-950" role="img" aria-label={`${monster.hp} of ${monster.max} health`}>
      <span className="absolute inset-y-0 left-0 transition-[width] duration-700" style={{ width: `${(100 * monster.hp) / monster.max}%`, background: monster.angry ? '#ef4444' : '#22c55e' }} />
      <span className="absolute inset-0 grid place-items-center font-display leading-none font-bold text-white tabular-nums [text-shadow:0_1px_3px_#000]">{monster.hp}</span>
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
function MonsterArt({ monster, className }: { monster: NonNullable<BossView['monster']>; className: string }) {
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
  const { monster } = boss;
  return (
    <div className={`col-span-full flex min-w-0 items-center gap-3 rounded-md bg-slate-900 text-white ${size === 'xl' ? 'p-6 text-4xl' : 'px-2 py-0.5 text-sm'}`}>
      {monster ? <MonsterArt monster={monster} className={size === 'xl' ? 'size-40' : 'size-10'} /> : boss.kind !== 'DOORS' && <GameIcon name={ROOM[boss.kind].icon} className={size === 'xl' ? 'size-40' : 'size-10'} />}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 truncate font-display font-bold tracking-wide uppercase">{monster?.name ?? (boss.kind === 'DOORS' ? 'Choose a door' : ROOM[boss.kind].name)}{monster?.angry && monster.hp > 0 && <span className="text-red-400"> · enraged</span>}{monster?.trait && <span className="font-sans text-[0.85em] font-normal tracking-normal normal-case max-sm:hidden"> · {TRAIT[monster.trait].name}: {TRAIT[monster.trait].text}</span>}</p>
          <RoomMap boss={boss} />
        </div>
        {monster && <HealthBar monster={monster} />}
      </div>
    </div>
  );
}

/** The stage of the monster game: the monster, the board with everything on it, and the team. */
export function BossStage({ game }: { game: FfaGame }) {
  const view = ffaView(game);
  const boss = view.boss!;
  const { monster, strike } = boss;
  const names = ffaLabels(game.config);
  const held = useHeld(game.darts.length, view.visit.length > 0) ? view.latest?.visit : undefined;
  const me = held?.player ?? view.current;
  const darts = held?.darts ?? view.visit;
  const n = names.length;
  // Eight players still fit: the cards share the height.
  const score = n > 6 ? 62 : n > 4 ? 84 : 120;
  return (
    <div className="min-h-0 flex-1" style={{ containerType: 'size' }}>
      <div className="grid h-full" style={{ gridTemplateColumns: `minmax(0, 1fr) ${px(700)} minmax(0, 0.8fr)`, gap: px(28) }}>
        <div className="flex min-h-0 min-w-0 flex-col items-center justify-between overflow-hidden text-center text-white" style={{ padding: px(24), gap: px(12), borderRadius: 'var(--radius-lg)', background: `radial-gradient(circle at 50% 42%, color-mix(in srgb, ${monster?.color ?? '#fbbf24'} 45%, #0b1020), #0b1020 72%)` }}>
          <div className="flex flex-col items-center" style={{ fontSize: px(34), gap: px(10) }}>{boss.floor && <p className="font-display leading-none font-bold tracking-widest uppercase">Floor {boss.floor.n} of {boss.floor.of} · {boss.floor.name}</p>}{boss.rooms ? <RoomMap boss={boss} /> : <p className="font-display tracking-widest uppercase opacity-70">Take it down together</p>}</div>
          {boss.doors ? (
            <div className="flex w-full flex-1 items-center justify-around">
              {boss.doors.map((room, side) => (
                <div key={side} className="flex flex-col items-center" style={{ gap: px(14), color: DOOR_COLOR[side] }}>
                  <p className="font-display font-bold uppercase" style={{ fontSize: px(34) }}>{side ? 'Right half' : 'Left half'}</p>
                  <span style={{ fontSize: px(210) }}><GameIcon name="wooden-door" /></span>
                  <span style={{ fontSize: px(90) }}><GameIcon name={ROOM[room].icon} /></span>
                  <p className="font-display font-bold uppercase" style={{ fontSize: px(32) }}>{ROOM[room].name}</p>
                </div>
              ))}
            </div>
          ) : (
            <span className="min-h-0 flex-1" style={{ fontSize: px(monster?.trait ? 330 : 400) }}>
              {monster ? <MonsterArt monster={monster} className="size-[1em]" /> : boss.kind !== 'DOORS' && <span className="text-amber-400"><GameIcon name={ROOM[boss.kind].icon} className="monster-idle size-[1em]" /></span>}
            </span>
          )}
          {!boss.doors && <p className="font-display leading-none font-bold uppercase" style={{ fontSize: px(64) }}>{monster?.name ?? (boss.kind !== 'DOORS' && ROOM[boss.kind].name)}</p>}
          {monster?.trait && <p className="leading-none font-semibold" style={{ fontSize: px(28) }}>{TRAIT[monster.trait].name}: {TRAIT[monster.trait].text}</p>}
          {monster && <div className="w-full" style={{ fontSize: px(44) }}><HealthBar monster={monster} /></div>}
          {/* Always there, so the monster does not jump between attacks. */}
          {!boss.doors && (
            <div className={`flex w-full flex-col items-center justify-center rounded-xl font-display font-bold uppercase ${!strike || held ? 'bg-white/10 text-slate-300' : strike.dodged ? 'bg-sky-400 text-slate-900' : 'bg-red-600 text-white'}`} style={{ height: px(128), fontSize: px(40) }}>
              {held || !strike ? <p style={{ fontSize: px(32) }}>{held || !monster ? '…' : 'No attack this turn'}</p> : strike.dodged ? <p>Dodged!</p> : (
                <>
                  <p className="leading-tight">{strike.name}</p>
                  <p className="flex items-center leading-tight normal-case" style={{ fontSize: px(28), gap: px(8) }}>{strike.everyone ? 'at everybody' : `at ${names[view.current]}`}: {strike.damage} <GameIcon name="hearts" label={strike.damage > 1 ? 'hearts' : 'heart'} /></p>
                </>
              )}
            </div>
          )}
        </div>
        <div className="flex min-h-0 flex-col justify-between">
          <div className="grid place-items-center"><div style={{ height: px(660) }}><StageDartboard lines={[]} darts={darts} aims={held ? [] : view.aims} items={held ? undefined : view.items} /></div></div>
          <VisitWindow darts={darts} label="Damage" total={held ? held.scored : (view.legs[0]!.at(-1)?.complete === false ? view.legs[0]!.at(-1)!.scored : 0)} />
          <FinishPanel lines={[]}>{held ? held.call : view.hint}</FinishPanel>
        </div>
        <div className="flex min-h-0 min-w-0 flex-col" style={{ gap: px(14) }}>
          {names.map((name, i) => {
            const down = view.scores![i] === 'DOWN';
            return (
              <div key={i} aria-current={i === me} className={`surface flex min-h-0 flex-1 flex-col justify-center overflow-hidden ${i === me ? 'bg-sky-100! text-slate-900 ring-4 ring-sky-500' : ''} ${down ? 'opacity-60' : ''}`} style={{ padding: `0 ${px(24)}`, gap: px(n > 4 ? 4 : 10), maxHeight: px(310) }}>
                <div className="flex items-center" style={{ gap: px(18) }}>
                {n <= 6 && game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]) && <Photo name={name} src={game.config.avatars?.[i] ?? null} size={score * 0.8} />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display leading-tight font-bold uppercase" style={{ fontSize: px(score * 0.4) }}>{name}</p>
                  <p className="flex items-center leading-tight" style={{ fontSize: px(score * 0.28), gap: px(10) }}>{boss.damage[i]} damage <span style={{ fontSize: px(score * 0.45) }}><GearIcons view={view} i={i} /></span></p>
                </div>
                <p className={`font-display leading-none font-bold whitespace-nowrap tabular-nums ${down ? '' : 'text-rose-600'}`} style={{ fontSize: px(score * (down ? 0.45 : 0.6)) }}>{ffaScore(view, i)}</p>
                </div>
                {/* Two rows at most; the small cards of a big team have one. */}
                {!!boss.relics?.[i]!.length && <p className="shrink-0 overflow-hidden leading-none" style={{ fontSize: px(score * 0.29), maxHeight: px(score * (n > 4 ? 0.4 : 0.8)) }}><RelicIcons own={boss.relics[i]} /></p>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
