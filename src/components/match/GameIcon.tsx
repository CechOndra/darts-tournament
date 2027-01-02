import { and, COMBO_COLOR, DODGE_COLOR, DOOR_COLOR, GROUND_LOOK, MINION_COLOR, PRISON_COLOR, ROOM, type Step } from '../../engine/boss.ts';
import { spot } from '../../engine/bossMoods.ts';
import { REVENGE } from '../../engine/bossNature.ts';
import { RING_AIM } from '../../engine/bossRings.ts';
import type { FfaView } from '../../engine/ffa.ts';
import { GEAR_ICON, GEAR_LABEL, ITEM, type Gear, type ItemKind } from '../../engine/ffaFx.ts';
import { counted, RELIC, type Relic } from '../../engine/relics.ts';

export const gameIconUrl = (name: string) => `${import.meta.env.BASE_URL}game/${name}.svg`;

/** A picture from public/game in the colour of the text around it, and as big unless `className` sets a size. */
export function GameIcon({ name, label, className = 'size-[1em]' }: { name: string; label?: string; className?: string }) {
  return <span className={`inline-block shrink-0 bg-current ${className}`} style={{ mask: `url("${gameIconUrl(name)}") center / contain no-repeat` }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} />;
}

const GEAR_COLOR: Partial<Record<Gear, string>> = { SHIELD: 'bg-indigo-500', DODGE: 'bg-sky-600', RUNE: 'bg-cyan-600', POISON: 'bg-lime-700', CURSE: 'bg-purple-700' };

/** The weapon, the shield (with what it holds) and the spare dodges a player carries, and poison or a curse. */
export function GearIcons({ view, i }: { view: FfaView; i: number }) {
  const gear = view.gear?.[i];
  if (!gear?.length) return null;
  const many = (g: Gear) => (g === 'SHIELD' ? view.boss?.block : g === 'DODGE' ? view.boss?.spare : undefined)?.[i];
  return <span className="inline-flex shrink-0 items-center gap-[0.2em]">{gear.map((g) => <span key={g} className={`inline-flex items-center rounded-md p-[0.12em] leading-none text-white ${GEAR_COLOR[g] ?? 'bg-amber-600'}`}><GameIcon name={GEAR_ICON[g]} label={GEAR_LABEL[g]} />{many(g) !== undefined && <span className="px-[0.1em] font-display text-[0.75em] font-bold tabular-nums">{many(g)}</span>}</span>)}</span>;
}

/** Rare items are purple, epic ones gold. */
export function RelicIcon({ relic, n = 1 }: { relic: Relic; n?: number }) {
  const { name, icon, epic } = RELIC[relic];
  return (
    <span className={`inline-flex items-center rounded-md p-[0.12em] leading-none ${epic ? 'bg-amber-300 text-slate-900 ring-2 ring-amber-500' : 'bg-fuchsia-700 text-white'}`}>
      <GameIcon name={icon} label={n > 1 ? `${name}, ${n} times` : name} />
      {n > 1 && <span className="px-[0.15em] font-display text-[0.7em] font-bold" aria-hidden>{n}</span>}
    </span>
  );
}

/** The rare items of one player, each once with its number. */
export function RelicIcons({ own, className = '' }: { own?: readonly Relic[]; className?: string }) {
  if (!own?.length) return null;
  return <span className={`inline-flex flex-wrap items-center gap-[0.2em] ${className}`}>{counted(own).map(({ relic, n }) => <RelicIcon key={relic} relic={relic} n={n} />)}</span>;
}

/** What rare items do. */
export function RelicList({ relics, title }: { relics: readonly Relic[]; title: string }) {
  if (!relics.length) return null;
  return (
    <details className="text-left text-sm">
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <ul className="grid gap-x-4 gap-y-1 pt-2 sm:grid-cols-2">
        {counted(relics).map(({ relic }) => (
          <li key={relic} className="flex items-center gap-2"><span className="text-2xl"><RelicIcon relic={relic} /></span><span><strong>{RELIC[relic].name}</strong>{RELIC[relic].epic && ' (epic)'}: {RELIC[relic].text}</span></li>
        ))}
      </ul>
    </details>
  );
}

export interface Chip { key: string; icon: string; color: string; label: string; text: string; value: string; /** The words say more than the picture. */ words?: boolean; /** Seen for the first time. */ fresh?: boolean }
const RING_ITEMS: ItemKind[] = ['JEWEL', 'RISK', 'FRAGILE'];
/** What a door to the games room says. */
export const DOOR = { ...ROOM, GAME: { name: 'Games room', icon: 'rolling-dices', text: 'Win the game, win the prize' } };
/** Everything that can be hit right now, and what it does. */
export function boardChips(view: FfaView): Chip[] {
  const { strike, combo, doors, choice, minions, ground, play, slips, gone, dazed, monster, news, health, spare, circle } = view.boss ?? {};
  const only = spot(slips ?? []);
  /** What lies on top of these numbers. */
  const covered = (on: number[]) => (slips ? (['LOCK', 'FIRE'] as const).map((kind) => {
    const under = on.filter((s) => ground?.some((g) => g.segment === s && g.kind === kind));
    return under.length ? ` ${and(under)} ${kind === 'LOCK' ? (under.length > 1 ? 'are locked: open one first.' : 'is locked: open it first.') : 'burns you.'}` : '';
  }).join('') : '');
  const isNew = (step: Step) => news?.includes(step);
  const withNote = (text: string, on: number[]) => ((note) => (note ? `${text}.${note}` : text))(covered(on));
  const takes = (damage: number) => (!damage ? 'Does not hurt' : health ? `Takes ${damage} health` : damage > 1 ? `Takes ${damage} hearts` : 'Takes a heart');
  if (circle) return [
    { key: 'circle', icon: 'targeted', color: '#fff', label: circle.name, text: `First dart: as close to ${RING_AIM[circle.at].label} as you can. It does nothing else, then the turn goes on`, value: '' },
    ...circle.bands.map((b, i) => ({ key: `ring${i}`, icon: 'hearts', color: b.color, label: `Ring ${i + 1}`, text: takes(b.damage), value: b.damage ? `-${b.damage}` : '0' })),
    { key: 'off', icon: 'tombstone', color: '#e2e8f0', label: 'Off the board', text: `Leaves you with ${health ? `${circle.left} health` : 'one heart'}`, value: 'miss' },
  ];
  return [
    ...(play?.targets ?? []).map((t) => ({ key: t.label, icon: t.icon, color: t.color, label: t.label, text: t.text, value: t.segments.length > 6 ? 'left' : t.segments.join(' ') })),
    ...(gone ? [{ key: 'gone', icon: monster!.icon, color: monster!.color, label: 'Gone', text: 'Nothing hits it this turn', value: '' }]
      : only ? [{ key: 'side', icon: monster!.icon, color: monster!.color, label: monster!.name, text: only.text, value: only.where }] : []),
    ...(dazed ? [{ key: 'dazed', icon: 'star-swirl', color: '#facc15', label: 'Double damage', text: 'It cannot fight back now', value: '' }] : []),
    ...(monster?.parts?.[2] && !choice ? [{ key: 'heads', icon: monster.icon, color: monster.color, label: 'Three heads', text: 'Odd numbers hit the left one, even ones the right one. The middle one takes half of every dart', value: '' }] : []),
    ...(strike && !strike.dodged && strike.zone.length ? [{ key: 'dodge', icon: 'dodging', color: DODGE_COLOR, label: strike.left === 2 ? 'Dodge twice' : 'Dodge', text: withNote(!spare ? 'The attack misses' : strike.left === 2 ? 'A double or a triple does both at once' : 'A double keeps one more for later, a triple two', strike.zone), value: strike.zone.join(' ') }] : []),
    ...(combo ? [{ key: 'combo', icon: 'crossed-swords', color: COMBO_COLOR, label: `Combo ${combo.step + 1} of 3`, text: 'Hit it with all three darts', value: combo.zone.join(' '), fresh: isNew('COMBO') }] : []),
    ...(minions ?? []).map((m) => ({ key: `minion${m.segment}`, icon: m.icon, color: MINION_COLOR, label: `${m.name}, ${m.hp} hit${m.hp > 1 ? 's' : ''}`, text: m.ward ? 'While it burns, nothing hurts the monster' : `In ${m.left} turn${m.left > 1 ? 's' : ''} it ${REVENGE[m.revenge]}`, value: String(m.segment) })),
    ...[...new Set(ground?.map((g) => g.kind))].map((kind) => ({ key: kind, ...GROUND_LOOK[kind], value: ((on) => (on.length > 3 ? `${on.length}×` : on.join(' ')))(ground!.filter((g) => g.kind === kind).map((g) => g.segment)) })),
    ...(doors ?? []).map((room, side) => ({ key: `door${side}`, color: DOOR_COLOR[side]!, label: DOOR[room].name, text: DOOR[room].text, icon: DOOR[room].icon, value: side ? 'right' : 'left', words: true })),
    ...(doors && view.aims?.some((a) => a.color === PRISON_COLOR) ? [{ key: 'prison', icon: ROOM.PRISON.icon, color: '#fca5a5', label: ROOM.PRISON.name, text: ROOM.PRISON.text, value: '20 3 miss' }] : []),
    ...(choice?.options ?? []).map((o) => ({ key: o.where, icon: o.icon, color: o.color, label: o.name, text: o.text, value: o.where, words: true })),
    ...[...new Set(view.items?.map((x) => x.kind))].map((kind) => {
      const on = view.items!.filter((x) => x.kind === kind);
      const text = kind === 'SHIELD' && slips ? (health ? 'Takes 40 off the attacks. You can carry two' : 'Stops a whole attack. You can carry two') : ITEM[kind].text;
      return { key: kind, ...ITEM[kind], text: withNote(text, on.map((x) => x.segment)), value: kind === 'INK' ? `${on.length}×` : on.map((x) => `${x.ring ? ['D', 'T'][x.ring - 2] : ''}${x.segment}`).join(' '), fresh: isNew(RING_ITEMS.includes(kind) ? 'RINGS' : (kind as Step)) };
    }),
  ];
}

/** Which number does what right now, for the screens without a drawn board. `short`: no words, or none on a phone. */
export function ItemLegend({ view, className = 'text-sm', short }: { view: FfaView; className?: string; short?: 'phone' | 'always' }) {
  if (view.winner !== null) return null;
  const chips = boardChips(view);
  if (!chips.length) return null;
  return (
    <p className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 ${className}`}>
      {chips.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-[0.3em] rounded-md px-[0.4em] py-[0.1em] font-bold text-slate-900" style={{ background: c.color }}>
          <GameIcon name={c.icon} label={c.label} /> <span className={c.words ? '' : short === 'always' ? 'hidden' : short ? 'max-sm:hidden' : ''} aria-hidden>{c.label}</span> <span className="font-display text-[1.2em] tabular-nums">{c.value}</span>
        </span>
      ))}
    </p>
  );
}
