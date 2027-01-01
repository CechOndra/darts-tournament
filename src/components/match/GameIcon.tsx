import { DODGE_COLOR, DOOR_COLOR, ROOM } from '../../engine/boss.ts';
import type { FfaView } from '../../engine/ffa.ts';
import { GEAR_ICON, GEAR_LABEL, ITEM } from '../../engine/ffaFx.ts';
import { counted, RELIC, type Relic } from '../../engine/relics.ts';

export const gameIconUrl = (name: string) => `${import.meta.env.BASE_URL}game/${name}.svg`;

/** A picture from public/game in the colour of the text around it, and as big unless `className` sets a size. */
export function GameIcon({ name, label, className = 'size-[1em]' }: { name: string; label?: string; className?: string }) {
  return <span className={`inline-block shrink-0 bg-current ${className}`} style={{ mask: `url("${gameIconUrl(name)}") center / contain no-repeat` }} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} />;
}

/** The weapon and the shield a player carries. */
export function GearIcons({ view, i }: { view: FfaView; i: number }) {
  const gear = view.gear?.[i];
  if (!gear?.length) return null;
  return <span className="inline-flex shrink-0 items-center gap-[0.2em]">{gear.map((g) => <span key={g} className={`inline-flex rounded-md p-[0.12em] text-white ${g === 'SHIELD' ? 'bg-indigo-500' : 'bg-amber-600'}`}><GameIcon name={GEAR_ICON[g]} label={GEAR_LABEL[g]} /></span>)}</span>;
}

/** Rare items are purple, epic ones gold. */
function RelicIcon({ relic, n = 1 }: { relic: Relic; n?: number }) {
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

/** Which number does what right now, for the screens without a drawn board. `short`: no words, or none on a phone. */
export function ItemLegend({ view, className = 'text-sm', short }: { view: FfaView; className?: string; short?: 'phone' | 'always' }) {
  if (view.winner !== null) return null;
  const strike = view.boss?.strike;
  const chips = [
    ...(strike && !strike.dodged ? [{ key: 'dodge', icon: 'dodging', color: DODGE_COLOR, label: 'Dodge', value: strike.zone.join(' ') }] : []),
    ...(view.boss?.doors ?? []).map((room, side) => ({ key: `door${side}`, icon: ROOM[room].icon, color: DOOR_COLOR[side]!, label: ROOM[room].name, value: side ? 'right' : 'left' })),
    ...[...new Set(view.items?.map((x) => x.kind))].map((kind) => ({ key: kind, ...ITEM[kind], value: view.items!.filter((x) => x.kind === kind).map((x) => x.segment).join(' ') })),
  ];
  if (!chips.length) return null;
  return (
    <p className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 ${className}`}>
      {chips.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-[0.3em] rounded-md px-[0.4em] py-[0.1em] font-bold text-slate-900" style={{ background: c.color }}>
          <GameIcon name={c.icon} label={c.label} /> <span className={short === 'always' ? 'hidden' : short ? 'max-sm:hidden' : ''} aria-hidden>{c.label}</span> <span className="font-display text-[1.2em] tabular-nums">{c.value}</span>
        </span>
      ))}
    </p>
  );
}
