import type { CSSProperties, ReactNode } from 'react';
import { ARM } from '../../engine/arms.ts';
import { DOOR_COLOR, GROUND_LOOK, LEVEL_NAME, MINION_COLOR, ROOM, TRAIT, type BossView } from '../../engine/boss.ts';
import { LEFT, PRIZE, RIGHT, SPECIAL } from '../../engine/bossChoices.ts';
import { spot } from '../../engine/bossMoods.ts';
import { RING_AIM } from '../../engine/bossRings.ts';
import { ffaLabels, ffaView, type FfaGame, type FfaView } from '../../engine/ffa.ts';
import { dartLabel } from '../../engine/scoring.ts';
import { counted, RELIC } from '../../engine/relics.ts';
import { DartIcon } from '../DartIcon.tsx';
import { BetBar, HealthBar, LifeBar, MonsterArt, PlayBar } from './BossBoard.tsx';
import { boardChips, DOOR, GameIcon, GearIcons, RelicIcon, RelicIcons, type Chip } from './GameIcon.tsx';
import { Photo, StageDartboard, useHeld, type BoardMark } from './StageBoardParts.tsx';

/** Pixels on a 1920 x 1080 stage, scaled to the screen. */
const u = (n: number) => `calc(min(100cqw / 1920, 100cqh / 1080) * ${n})`;
/** The light on every floor, and in a single fight. */
const LIGHT = ['#f59e0b', '#84cc16', '#22d3ee', '#f43f5e'];
const ROMAN = ['I', 'II', 'III', 'IV'];

/** The rooms of this floor as a path: done, here, and still to come. */
function Path({ boss }: { boss: BossView }) {
  return (
    <span className="flex items-center" role="img" aria-label={boss.title}>
      {boss.rooms?.map((room, i) => (
        <span key={i} className="flex items-center">
          {i > 0 && <span className={i <= boss.at ? 'bg-(--light)' : 'bg-white/15'} style={{ width: u(26), height: u(4) }} />}
          <span className={`grid place-items-center rounded-full ${i === boss.at ? 'bg-(--light) text-slate-950' : i < boss.at ? 'bg-white/25 text-white/70' : 'bg-white/10 text-white/50'}`} style={{ width: u(i === boss.at ? 62 : 46), height: u(i === boss.at ? 62 : 46), fontSize: u(i === boss.at ? 40 : 28) }}>
            {room ? <GameIcon name={room === 'BOSS' ? 'crowned-skull' : ROOM[room].icon} /> : <span className="font-display leading-none font-bold">?</span>}
          </span>
        </span>
      ))}
    </span>
  );
}

function Panel({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={`dungeon-panel ${className}`} style={{ padding: `${u(12)} ${u(18)}`, ...style }}>{children}</div>;
}

/** Something this fight brings in. */
const New = () => <span className="ml-2 inline-block rounded bg-yellow-300 px-1.5 align-middle font-display text-[0.8em] leading-tight font-bold text-slate-950 uppercase">New</span>;

/** What the monster is about to do to the player on the oche. `held`: how much their shield stops, `spare`: the dodges they have kept. */
function Intent({ boss, name, held, spare }: { boss: BossView; name: string; held: number; spare: number }) {
  const { strike, circle } = boss;
  if (circle) {
    const [least, most] = [circle.bands[0]!.damage, circle.bands.at(-1)!.damage];
    return (
      <Panel className="dungeon-danger flex items-center text-left" style={{ height: u(132), gap: u(18) }}>
        <span className="shrink-0" style={{ fontSize: u(82) }}><GameIcon name="targeted" /></span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-display font-bold uppercase" style={{ fontSize: u(36) }}>{circle.name}</p>
          <p className="flex items-center font-display font-bold" style={{ fontSize: u(36), gap: u(8) }}><span className="shrink-0 tabular-nums">{least} to {most}</span><GameIcon name="hearts" label={boss.health ? 'health' : 'hearts'} /><span className="min-w-0 truncate font-normal opacity-85" style={{ fontSize: u(28) }}>at {name}</span></p>
          <p style={{ fontSize: u(22) }}><strong>Cannot be dodged</strong>: aim at {RING_AIM[circle.at].label}</p>
        </div>
      </Panel>
    );
  }
  if (boss.dazed && (!strike || strike.dodged)) {
    return (
      <Panel className="dungeon-safe flex items-center text-left" style={{ height: u(132), gap: u(18) }}>
        <span className="shrink-0" style={{ fontSize: u(82) }}><GameIcon name="star-swirl" /></span>
        <div className="min-w-0 flex-1 leading-tight"><p className="font-display font-bold uppercase" style={{ fontSize: u(36) }}>Double damage</p><p style={{ fontSize: u(26) }}>It cannot fight back now</p></div>
      </Panel>
    );
  }
  if (!strike) return <Panel className="text-white/60" style={{ height: u(132), fontSize: u(30) }}><p className="grid h-full place-items-center font-display uppercase">{boss.gone ? 'It is gone this turn' : boss.charge?.flees ? 'No attack: it runs' : boss.slips ? 'No attack yet' : 'No attack this turn'}</p></Panel>;
  const safe = strike.dodged;
  return (
    <Panel className={`flex items-center text-left ${safe ? 'dungeon-safe' : 'dungeon-danger'}`} style={{ height: u(132), gap: u(18) }}>
      <span className="shrink-0" style={{ fontSize: u(82) }}><GameIcon name={safe ? 'dodging' : strike.special ? SPECIAL[strike.special].icon : 'crossed-swords'} /></span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate font-display font-bold uppercase" style={{ fontSize: u(36) }}>{safe ? 'Dodged' : strike.name}</p>
        {!safe && <p className="flex items-center font-display font-bold" style={{ fontSize: u(36), gap: u(8) }}>{strike.left === 2 && '2 × '}{strike.upTo ? <><span className="shrink-0 tabular-nums">{strike.damage} to {strike.upTo}</span><GameIcon name="hearts" label="health" /></> : <>{Array.from({ length: strike.damage }, (_, k) => <GameIcon key={k} name="hearts" label={k ? undefined : `${strike.damage} hearts`} />)}</>}<span className="min-w-0 truncate font-normal opacity-85" style={{ fontSize: u(28) }}>at {strike.everyone ? 'everybody' : name}</span></p>}
        {!safe && (strike.block ? <p className="flex items-center" style={{ fontSize: u(23), gap: u(6) }}><GameIcon name="magic-shield" /><strong>Your magic shield takes {strike.block} off it</strong></p>
          : spare > 0 && strike.special !== 'CRUSH' && strike.special !== 'MAGIC' ? <p className="flex items-center" style={{ fontSize: u(23), gap: u(6) }}><GameIcon name="dodging" /><strong>{spare < (strike.left ?? 1) ? 'Your spare dodge stops half of it' : 'Your spare dodge will stop it'}</strong></p>
          : boss.slips && held > 0 && strike.special !== 'PIERCE' && strike.special !== 'MAGIC' ? <p className="flex items-center" style={{ fontSize: u(23), gap: u(6) }}><GameIcon name="shield" /><strong>{boss.health ? `Your shield takes ${held} off it` : strike.left === 2 && held === 1 ? 'Your shield stops half of it' : 'Your shield will stop it'}</strong></p>
          : strike.special && <p style={{ fontSize: u(22) }}><strong>{SPECIAL[strike.special].name}</strong>: {SPECIAL[strike.special].text}{boss.news?.includes(strike.special === 'MAGIC' ? 'MAGIC' : 'SPECIAL') && <New />}</p>)}
      </div>
    </Panel>
  );
}

/** The great attack that builds up: how long, and how much damage still stops it. */
function ChargeClock({ charge, hp, fresh }: { charge: NonNullable<BossView['charge']>; hp: boolean; fresh?: boolean }) {
  const missing = Math.max(0, charge.need - charge.dealt);
  return (
    <Panel className={`dungeon-charge flex items-center text-left ${charge.left === 1 ? 'dungeon-last' : ''}`} style={{ gap: u(18) }}>
      <span className="grid shrink-0 place-items-center rounded-full bg-amber-400 font-display font-bold text-slate-950 tabular-nums" style={{ width: u(84), height: u(84), fontSize: u(54) }}>{charge.left}</span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate font-display font-bold uppercase" style={{ fontSize: u(34) }}>{charge.name}{fresh && <New />}</p>
        <p style={{ fontSize: u(23) }}>In {charge.left} turn{charge.left === 1 ? '' : 's'} it {charge.flees ? 'is gone, with its loot' : `hits everybody for ${charge.damage}${hp ? '' : charge.damage > 1 ? ' hearts' : ' heart'}`}. <strong className="text-amber-300">{missing} more damage {charge.flees ? 'kills' : 'stops'} it</strong></p>
        <span className="block overflow-hidden rounded-full bg-black/60" style={{ height: u(13), marginTop: u(6) }}><span className="block h-full bg-amber-400 transition-[width] duration-700" style={{ width: `${Math.min(100, (100 * charge.dealt) / charge.need)}%` }} /></span>
      </div>
    </Panel>
  );
}

/** The monster, or the room when there is none. */
function Foe({ boss, me, name, held }: { boss: BossView; me: number; name: string; held: boolean }) {
  const { monster, bet, play, charge, choice, doors } = boss;
  if (!monster) {
    const room = boss.kind === 'DOORS' ? { name: 'Two doors', icon: 'wooden-door', text: 'Your dart chooses where everybody goes' } : (boss.game ?? ROOM[boss.kind]);
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center" style={{ gap: u(18) }}>
        <span className="leading-none text-(--light)" style={{ fontSize: u(bet || play ? 260 : 340) }}><GameIcon name={room.icon} className="monster-idle size-[1em]" /></span>
        <p className="dungeon-title" style={{ fontSize: u(84) }}>{room.name}</p>
        <p className="text-balance" style={{ fontSize: u(30) }}>{bet ? <>You win: <strong>{bet.prize}</strong></> : room.text}{play && play.id !== 'LUCK' && <><br />You win: <strong>{PRIZE[1].name}</strong></>}</p>
        {bet && <div className="w-full" style={{ fontSize: u(60) }}><BetBar bet={bet} /></div>}
        {play && <div className="w-full" style={{ fontSize: u(60) }}><PlayBar play={play} /></div>}
        {doors && <p className="flex items-center" style={{ fontSize: u(26), gap: u(10) }}><GameIcon name={ROOM.PRISON.icon} /> Miss the board, or hit 20 or 3: prison</p>}
      </div>
    );
  }
  const story = monster.story ?? (monster.trait && `${TRAIT[monster.trait].name}: ${TRAIT[monster.trait].text}`);
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center text-center" style={{ gap: u(10) }}>
      <div className="min-h-0 w-full flex-1" style={{ containerType: 'size' }}>
        <span className="grid h-full place-items-center leading-none" style={{ fontSize: 'min(94cqh, 86cqw)' }}><MonsterArt monster={monster} className={`size-[1em] transition-opacity duration-700 ${boss.gone ? 'opacity-15' : ''}`} /></span>
      </div>
      <p className="dungeon-title" style={{ fontSize: u(monster.name.length > 12 ? 66 : 84) }}>{monster.name}</p>
      {story && <p className="leading-tight text-balance" style={{ fontSize: u(26) }}>{story}</p>}
      <div className="w-full" style={{ fontSize: u(44) }}><HealthBar monster={monster} /></div>
      {monster.angry && monster.hp > 0 && <p className="w-full rounded-md bg-red-600 font-display leading-tight font-bold text-white uppercase" style={{ fontSize: u(26), padding: u(4) }}>{boss.slips ? 'Enraged: it strikes any time' : monster.story ? 'Enraged: every turn, and harder' : 'Enraged'}</p>}
      {monster.lines?.[0] && monster.hp > 0 && <p className="leading-tight text-balance" style={{ fontSize: u(23) }}>{monster.lines[0].at !== undefined && <>At <strong>{monster.lines[0].at}</strong> it </>}{monster.lines[0].text}</p>}
      {monster.rage && !monster.angry && monster.hp > 0 && <p style={{ fontSize: u(23) }}>At <strong>{monster.rage}</strong> it gets angry, and strikes at once</p>}
      {/* Always there, so the monster does not jump between attacks. */}
      {!choice && <div className="w-full">{held ? <Panel style={{ height: u(132) }}>{null}</Panel> : <Intent boss={boss} name={name} held={boss.block?.[me] ?? 0} spare={boss.spare?.[me] ?? 0} />}</div>}
      {charge && <div className="w-full"><ChargeClock charge={charge} hp={!!boss.health} fresh={boss.news?.includes('CHARGE')} /></div>}
    </div>
  );
}

/** The things one dart can choose, each in the colour of its part of the board. */
function Options({ chips, title }: { chips: Chip[]; title: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center" style={{ gap: u(chips.length > 3 ? 10 : 16) }}>
      <p className="dungeon-title" style={{ fontSize: u(title.length > 20 ? 38 : 48) }}>{title}</p>
      {chips.map((c) => (
        <div key={c.key} className="flex items-center rounded-xl bg-black/55 text-left" style={{ gap: u(14), padding: `${u(chips.length > 3 ? 9 : 16)} ${u(14)}`, borderLeft: `${u(12)} solid ${c.color}` }}>
          <span className="shrink-0" style={{ fontSize: u(70), color: c.color }}><GameIcon name={c.icon} /></span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-display font-bold uppercase" style={{ fontSize: u(18), color: c.color }}>{c.value}</p>
            <p className="font-display font-bold uppercase" style={{ fontSize: u(c.label.length > 16 ? 26 : 30) }}>{c.label}</p>
            <p style={{ fontSize: u(21) }}>{c.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/** A mini game: the time, and what is still missing. */
function Countdown({ left, togo, what }: { left: number; togo: number; what: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center font-display font-bold uppercase" style={{ fontSize: u(36), gap: u(12) }}>
      <p className="leading-none text-(--light) tabular-nums" style={{ fontSize: u(220) }}>{left}</p>
      <p>visit{left === 1 ? '' : 's'} left for the team</p>
      <p className="leading-none tabular-nums" style={{ fontSize: u(110), marginTop: u(30) }}>{togo}</p>
      <p>{what}</p>
    </div>
  );
}

/** What lies on the board and what it does, and below it the lasting items of the player on the oche. */
function Guide({ view, me, name }: { view: FfaView; me: number; name: string }) {
  const chips = boardChips(view);
  // As many of the newest items as the list above leaves room for; the cards below show them all as pictures.
  const own = counted(view.boss?.relics?.[me] ?? []).slice(-Math.max(1, Math.floor((680 - chips.length * 54) / 48)));
  const room = chips.length < 11 && !view.boss?.play;
  return (
    <>
      <ul className="flex shrink-0 flex-col" style={{ gap: u(8) }}>
        {chips.map((c) => (
          <li key={c.key} className="flex min-w-0 items-center text-left" style={{ gap: u(12) }}>
            <span className="flex shrink-0 items-center justify-center rounded-md font-display leading-none font-bold text-slate-950 tabular-nums" style={{ background: c.color, fontSize: u(29), padding: `${u(6)} ${u(8)}`, gap: u(7), minWidth: u(92) }}><GameIcon name={c.icon} />{c.value}</span>
            <span className="min-w-0 leading-[1.1]" style={{ fontSize: u(21) }}><strong>{c.label}.</strong> <span className="text-white/80">{c.text}</span>{c.fresh && <New />}</span>
          </li>
        ))}
      </ul>
      {room && own.length > 0 && (
        <div className="mt-auto min-h-0 shrink overflow-hidden border-t border-white/20 text-left" style={{ paddingTop: u(10) }}>
          <p className="truncate font-display font-bold text-white/60 uppercase" style={{ fontSize: u(20) }}>{name} carries</p>
          {own.map(({ relic, n }) => (
            <p key={relic} className="flex items-center leading-[1.1]" style={{ fontSize: u(20), gap: u(10), marginTop: u(6) }}><span className="shrink-0" style={{ fontSize: u(30) }}><RelicIcon relic={relic} n={n} /></span><span className="min-w-0"><strong>{RELIC[relic].name}.</strong> <span className="text-white/80">{RELIC[relic].text}</span></span></p>
          ))}
        </div>
      )}
    </>
  );
}

/** One player of the party. */
function Hero({ game, view, i, active, size }: { game: FfaGame; view: FfaView; i: number; active: boolean; /** 1 for two players, smaller for more. */ size: number }) {
  const boss = view.boss!;
  const name = ffaLabels(game.config)[i]!;
  const down = view.scores![i] === 'DOWN';
  const photo = game.config.photos && (game.config.ids?.[i] || game.config.avatars?.[i]);
  const hand = boss.arms?.[i]?.hand;
  const life = String(view.scores![i]);
  return (
    <div aria-current={active} className={`dungeon-hero flex min-w-0 flex-1 items-center text-left ${active ? 'dungeon-turn' : ''} ${down ? 'opacity-50 grayscale' : ''}`} style={{ padding: `${u(10)} ${u(16)}`, gap: u(16) }}>
      {photo && size > 0.5 && <Photo name={name} src={game.config.avatars?.[i] ?? null} size={128 * size} />}
      <div className="flex min-w-0 flex-1 flex-col justify-center" style={{ gap: u(5) }}>
        <p className="truncate font-display leading-tight font-bold uppercase" style={{ fontSize: u(size > 0.5 ? 26 + 18 * size : 28) }}>{name}</p>
        {down ? <p className="flex items-center font-display leading-none font-bold text-white/70 uppercase" style={{ fontSize: u(size > 0.5 ? 38 : 30), gap: u(8) }}><GameIcon name="tombstone" /> Down</p>
          : boss.health ? <div className="flex items-center" style={{ gap: u(10) }}><span className="font-display leading-none font-bold tabular-nums" style={{ fontSize: u(46) }}>{life}</span><span className="min-w-0 flex-1"><LifeBar boss={boss} i={i} height={u(22)} /></span></div>
            : <p className="flex items-center leading-none text-rose-500" style={{ fontSize: u(30 + 24 * size), gap: u(5) }} role="img" aria-label={`${life} hearts`}>{/\d/.test(life) ? <><span className="font-display font-bold tabular-nums">{Number.parseInt(life)}</span><GameIcon name="hearts" /></> : [...life].map((_, k) => <GameIcon key={k} name="hearts" />)}</p>}
        <div className="flex min-w-0 items-center overflow-hidden" style={{ gap: u(8), fontSize: u(30) }}>
          {hand && size < 0.5 && <span className="leading-none text-(--light)"><GameIcon name={ARM[hand].icon} label={ARM[hand].name} /></span>}
          <GearIcons view={view} i={i} />
          <RelicIcons own={boss.relics?.[i]} className="flex-nowrap!" />
        </div>
      </div>
      {hand && size > 0.5 && (
        <div className="flex min-w-0 shrink-0 items-center rounded-lg bg-black/40" style={{ padding: u(8), gap: u(10), width: u(size > 0.9 ? 330 : 190) }}>
          <span className="shrink-0 text-(--light)" style={{ fontSize: u(size > 0.9 ? 78 : 50) }}><GameIcon name={ARM[hand].icon} label={ARM[hand].name} /></span>
          <p className="min-w-0 leading-[1.05]" style={{ fontSize: u(size > 0.9 ? 21 : 17) }}><strong className="font-display uppercase" style={{ fontSize: u(size > 0.9 ? 25 : 19) }}>{ARM[hand].name}</strong><br />{ARM[hand].text}</p>
        </div>
      )}
    </div>
  );
}

/** The end: won or lost together, and who did how much. */
function Ending({ game, view }: { game: FfaGame; view: FfaView }) {
  const names = ffaLabels(game.config);
  const boss = view.boss!;
  const order = names.map((_, i) => i).sort((a, b) => boss.damage[b]! - boss.damage[a]!);
  const best = Math.max(1, ...boss.damage);
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center" style={{ gap: u(26) }}>
      <span className="leading-none" style={{ fontSize: u(190), color: boss.won ? '#fde047' : '#ef4444' }}><GameIcon name={boss.won ? 'laurel-crown' : 'tombstone'} className="monster-idle size-[1em]" /></span>
      <p className="dungeon-title" style={{ fontSize: u(170), color: boss.won ? '#fde047' : '#ef4444' }}>{boss.won ? 'Victory' : 'Defeat'}</p>
      <p style={{ fontSize: u(36) }}>{boss.won ? `The ${boss.monster!.name.toLowerCase()} is dead` : `${boss.monster ? `The ${boss.monster.name.toLowerCase()}` : 'The dungeon'} was too strong`}{boss.floor && ` · Floor ${boss.floor.n} of ${boss.floor.of}`}</p>
      <ol className="flex flex-col" style={{ width: u(1100), gap: u(10) }}>
        {order.map((i) => (
          <li key={i} className="flex items-center font-display font-bold" style={{ fontSize: u(names.length > 5 ? 30 : 42), gap: u(20) }}>
            <span className="truncate text-right uppercase" style={{ width: u(380) }}>{names[i]}</span>
            <span className="block flex-1 overflow-hidden rounded-full bg-white/10" style={{ height: u(26) }}><span className="block h-full bg-(--light)" style={{ width: `${(100 * boss.damage[i]!) / best}%` }} /></span>
            <span className="text-left whitespace-nowrap tabular-nums" style={{ width: u(280) }}>{boss.damage[i]} damage</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The whole stage screen of the monster game: a dungeon with the monster, the board, and the party below. */
export function DungeonStage({ game }: { game: FfaGame }) {
  const view = ffaView(game);
  const boss = view.boss!;
  const names = ffaLabels(game.config);
  const visit = useHeld(game.darts.length, view.visit.length > 0) ? view.latest?.visit : undefined;
  const me = visit?.player ?? view.current;
  const darts = visit?.darts ?? view.visit;
  const scored = visit ? visit.scored : view.legs[0]!.at(-1)?.complete === false ? view.legs[0]!.at(-1)!.scored : 0;
  const last = visit?.events?.at(-1);
  const light = boss.floor ? LIGHT[boss.floor.n - 1]! : (boss.monster?.color ?? LIGHT[0]!);
  const choosing = !visit && (boss.choice || boss.doors);
  const only = spot(boss.slips ?? [])?.segments;
  // The rings stay for a moment, so that everybody sees where the dart landed.
  const landing = useHeld(game.darts.length, !boss.landed);
  const rings = landing ? boss.landed : visit ? undefined : boss.circle;
  const marks: BoardMark[] = visit || rings ? [] : boss.doors ? [LEFT, RIGHT].map((segments, side) => ({ segments, icon: DOOR[boss.doors![side]!].icon, color: DOOR_COLOR[side]!, size: 36, at: 112 }))
    : boss.choice ? boss.choice.options.map((o) => ({ ...o, size: 36, at: 112 }))
      : boss.play ? boss.play.targets.flatMap((t) => (t.each ? t.segments.map((s) => ({ ...t, segments: [s], size: 22 })) : [{ ...t, size: 26, at: 118 }]))
      : [
        ...(only ? [{ segments: only, icon: boss.monster!.icon, color: boss.monster!.color, size: 36, at: 62 }] : []),
        // Further in when there is something good below it, so that both can be seen.
        ...(boss.ground ?? []).map(({ segment, kind }) => ({ segments: [segment], icon: GROUND_LOOK[kind].icon, color: GROUND_LOOK[kind].color, ...(view.items?.some((x) => x.segment === segment) && { size: 15, at: 92 }) })),
        ...(boss.minions ?? []).map((m) => ({ segments: [m.segment], icon: m.icon, color: MINION_COLOR, size: 26, pips: [m.hp, m.max] as [number, number], badge: m.ward ? undefined : String(m.left) })),
      ];
  const n = names.length;
  const size = n <= 2 ? 1 : n <= 4 ? 0.7 : 0.4;
  return (
    <div className="dungeon relative h-full overflow-hidden text-white" style={{ '--light': light, containerType: 'size' } as CSSProperties}>
      <div className="dungeon-wall" />
      <div className="dungeon-torch" style={{ left: '4%' }} />
      <div className="dungeon-torch" style={{ right: '4%', animationDelay: '-1.3s' }} />
      <div className="relative flex h-full flex-col" style={{ padding: `${u(20)} ${u(34)}`, gap: u(16) }}>
        <header className="flex shrink-0 items-center justify-between" style={{ height: u(66) }}>
          <p className="dungeon-title flex-1 text-left" style={{ fontSize: u(50) }}>{boss.floor ? `Floor ${ROMAN[boss.floor.n - 1]} · ${boss.floor.name}` : boss.rooms ? 'Dungeon' : 'Monster fight'}</p>
          <Path boss={boss} />
          <p className="flex-1 text-right font-display text-white/60 uppercase" style={{ fontSize: u(26) }}>{LEVEL_NAME[game.config.boss!.level]}{boss.floor && ` · ${boss.floor.of} floor${boss.floor.of > 1 ? 's' : ''}`}</p>
        </header>
        {view.winner !== null && !visit ? <Ending game={game} view={view} /> : (
          <main className="grid min-h-0 flex-1" style={{ gridTemplateColumns: `${u(560)} minmax(0, 1fr) ${u(500)}`, gap: u(28) }}>
            <div className="flex min-h-0 min-w-0 flex-col"><Foe boss={boss} me={me} name={names[me]!} held={!!visit} /></div>
            <div className="flex min-h-0 min-w-0 flex-col items-center" style={{ gap: u(12) }}>
              <div className="min-h-0 w-full flex-1" style={{ containerType: 'size' }}><div className="mx-auto" style={{ width: 'min(100cqh, 100cqw)', height: 'min(100cqh, 100cqw)' }}><StageDartboard lines={[]} darts={darts} aims={visit || rings ? [] : view.aims} items={visit || rings ? undefined : view.items} marks={marks} shade={visit || rings || boss.gone ? undefined : boss.slips} rings={rings} dark /></div></div>
              <div className="flex shrink-0 items-center" style={{ height: u(78), gap: u(12) }}>
                {Array.from({ length: Math.max(darts.length, view.slots ?? 3) }, (_, k) => (
                  <span key={k} className={`grid place-items-center rounded-lg font-display font-bold ${darts[k] ? 'bg-(--light) text-slate-950' : 'border-2 border-dashed border-white/35'}`} style={{ width: u(140), height: u(74), fontSize: u(48) }}>{darts[k] ? dartLabel(darts[k]!) : <span className="opacity-35" style={{ width: u(38), height: u(38) }}><DartIcon className="h-full w-full" /></span>}</span>
                ))}
                {(boss.monster || boss.bet) && !boss.choice && !boss.play && <p className="font-display leading-none font-bold tabular-nums" style={{ fontSize: u(64), minWidth: u(150), marginLeft: u(8) }}>{scored}<span className="block font-normal text-white/60 uppercase" style={{ fontSize: u(18) }}>{boss.bet ? 'points' : 'damage'}</span></p>}
              </div>
              <p className="line-clamp-2 flex shrink-0 items-center justify-center text-center font-display leading-tight font-semibold uppercase" style={{ fontSize: u(30), height: u(70) }}>{visit ? last && [last.big, last.text].filter(Boolean).join(' · ') : `${names[view.current]}: ${view.hint ?? ''}`}</p>
            </div>
            <div className={`dungeon-panel flex min-h-0 min-w-0 flex-col overflow-hidden ${visit ? '*:invisible' : ''}`} style={{ padding: u(18), gap: u(14) }}>
              {choosing ? <Options chips={boardChips(view)} title={boss.choice?.title ?? 'Choose a door'} /> : boss.bet ? <Countdown left={boss.bet.left} togo={boss.bet.points - boss.bet.scored} what="points to go" /> : <Guide view={view} me={me} name={names[me]!} />}
              {boss.play && <Countdown left={boss.play.left} togo={boss.play.need - boss.play.done} what={boss.play.id === 'LUCK' ? 'hits to the best prize' : 'hits to go'} />}
            </div>
          </main>
        )}
        {(view.winner === null || visit) && <footer className="flex shrink-0" style={{ height: u(178), gap: u(14) }}>
          {names.map((_, i) => <Hero key={i} game={game} view={view} i={i} active={i === me} size={size} />)}
        </footer>}
      </div>
    </div>
  );
}
