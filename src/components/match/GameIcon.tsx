import { DODGE_COLOR, DOOR_COLOR, ROOM } from '../../engine/boss.ts';
import type { FfaView } from '../../engine/ffa.ts';
import { GEAR_ICON, GEAR_LABEL, ITEM } from '../../engine/ffaFx.ts';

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

/** Which number does what right now, for the screens without a drawn board. `short`: no words on a phone. */
export function ItemLegend({ view, className = 'text-sm', short = false }: { view: FfaView; className?: string; short?: boolean }) {
  if (view.winner !== null) return null;
  const strike = view.boss?.strike;
  const chips = [
    ...(strike && !strike.dodged ? [{ key: 'dodge', icon: 'dodging', color: DODGE_COLOR, label: 'Dodge', value: strike.zone.join(' ') }] : []),
    ...(view.boss?.doors ?? []).map((room, side) => ({ key: `door${side}`, icon: ROOM[room].icon, color: DOOR_COLOR[side]!, label: ROOM[room].name, value: side ? 'right' : 'left' })),
    ...(view.items ?? []).map((x) => ({ key: x.kind + x.segment, icon: ITEM[x.kind].icon, color: ITEM[x.kind].color, label: ITEM[x.kind].label, value: String(x.segment) })),
  ];
  if (!chips.length) return null;
  return (
    <p className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 ${className}`}>
      {chips.map((c) => (
        <span key={c.key} className="inline-flex items-center gap-[0.3em] rounded-md px-[0.4em] py-[0.1em] font-bold text-slate-900" style={{ background: c.color }}>
          <GameIcon name={c.icon} label={c.label} /> <span className={short ? 'max-sm:hidden' : ''} aria-hidden>{c.label}</span> <span className="font-display text-[1.2em] tabular-nums">{c.value}</span>
        </span>
      ))}
    </p>
  );
}
