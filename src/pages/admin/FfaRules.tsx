import { Field, SegmentedControl, TextInput, Toggle } from '../../components/ui.tsx';
import { ICON_CREDIT } from '../../components/cards/GyroButton.tsx';
import { RelicList } from '../../components/match/GameIcon.tsx';
import { BOSSES, LEVEL_NAME, type BossRules } from '../../engine/boss.ts';
import type { ItemKind } from '../../engine/ffaFx.ts';
import { KILLER_LIVES, type KillerRules } from '../../engine/killer.ts';
import { EPICS, RARES } from '../../engine/relics.ts';

const CLASSIC: KillerRules = { lives: KILLER_LIVES, hits: 1, single: false, power: false, selfHeal: false, moving: false, items: [], dodge: 0, ghosts: false, storm: 0 };
const CHAOS: KillerRules = { lives: 5, hits: 2, single: true, power: true, selfHeal: true, moving: false, items: ['CHEST', 'HEART', 'SHIELD', 'TRAP'], dodge: 10, ghosts: true, storm: 6 };
export const DEFAULT_KILLER = CLASSIC;
export const DEFAULT_BOSS: BossRules = { dungeon: false, level: 2, lives: 3, length: 2, floors: 2 };

const ITEMS: { kind: ItemKind; label: string; text: string }[] = [
  { kind: 'CHEST', label: 'Treasure chest', text: 'A weapon for your next hit: a magic sword (double), a bomb (also hurts everybody else) or vampire fangs (you get the lives it takes).' },
  { kind: 'HEART', label: 'Heart', text: 'Gives a life back.' },
  { kind: 'SHIELD', label: 'Shield', text: 'Blocks the next attack on you.' },
  { kind: 'TRAP', label: 'Trap', text: 'Costs a life if you hit it, but never your last one.' },
];
const same = (a: KillerRules, b: KillerRules) => JSON.stringify({ ...CLASSIC, ...a }) === JSON.stringify({ ...CLASSIC, ...b });

/** A whole number typed by hand; an empty field counts as the smallest. */
function Lives({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return <TextInput aria-label="Lives" inputMode="numeric" className="w-24!" value={value || ''} onChange={(e) => onChange(Math.min(20, Number(e.target.value.replace(/\D/g, ''))))} />;
}

export function KillerSetup({ rules, doublesOnly, onChange }: { rules: KillerRules; doublesOnly: boolean; onChange: (rules: KillerRules) => void }) {
  const set = (patch: KillerRules) => onChange({ ...rules, ...patch });
  const items = rules.items ?? [];
  const style = same(rules, CLASSIC) ? 'CLASSIC' : same(rules, CHAOS) ? 'CHAOS' : 'OWN';
  return (
    <div className="space-y-4">
      <Field label="Style" hint="Chaos turns on the wild stuff below. Change anything to make it your own. With five or more players Chaos gets long: take fewer lives or allow several killers.">
        {() => <SegmentedControl ariaLabel="Style" value={style} options={[{ value: 'CLASSIC', label: 'Classic' }, { value: 'CHAOS', label: 'Chaos' }, { value: 'OWN', label: 'My own' }]} onChange={(v) => v !== 'OWN' && onChange(v === 'CHAOS' ? CHAOS : CLASSIC)} />}
      </Field>
      <Field label="Lives (1-20)">{() => <Lives value={rules.lives ?? 0} onChange={(lives) => set({ lives })} />}</Field>
      <Field label="Hits on your number to become a killer">{() => <SegmentedControl ariaLabel="Hits to become a killer" value={rules.hits ?? 1} options={[1, 2, 3, 5].map((n) => ({ value: n, label: String(n) }))} onChange={(hits) => set({ hits })} />}</Field>
      <Toggle label="Only one killer at a time" description="A new killer takes the crown, and the old one has to earn it again. The killer's hits take two lives." checked={!!rules.single} onChange={(single) => set({ single })} />
      {!doublesOnly && <Toggle label="Doubles and triples count more" description="A double counts as two hits and a triple as three: for lives, for becoming a killer and for healing." checked={!!rules.power} onChange={(power) => set({ power })} />}
      <Toggle label="Killers heal on their own number" description={`Up to the lives you started with.`} checked={!!rules.selfHeal} onChange={(selfHeal) => set({ selfHeal })} />
      <Toggle label="New player numbers every round" description="Off: your number stays the same the whole game." checked={!!rules.moving} onChange={(moving) => set({ moving })} />
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">On the board</legend>
        <p className="text-xs text-text-muted">Each lies on a free number, shown on the board, and moves to another one every round.</p>
        {ITEMS.map(({ kind, label, text }) => <Toggle key={kind} label={label} description={text} checked={items.includes(kind)} onChange={(on) => set({ items: ITEMS.map((x) => x.kind).filter((k) => (k === kind ? on : items.includes(k))) })} />)}
      </fieldset>
      <Field label="Lucky dodge" hint="The chance that an attack misses you.">{() => <SegmentedControl ariaLabel="Lucky dodge" value={rules.dodge ?? 0} options={[0, 10, 25].map((n) => ({ value: n, label: n ? `${n}%` : 'Off' }))} onChange={(dodge) => set({ dodge })} />}</Field>
      <Toggle label="Ghosts" description="Players who are out keep throwing. Hit your number (as often as for a killer) to come back once, with one life." checked={!!rules.ghosts} onChange={(ghosts) => set({ ghosts })} />
      <Field label="Sudden death" hint="From then on nobody heals and every hit counts double, so the game ends.">{() => <SegmentedControl ariaLabel="Sudden death" value={rules.storm ?? 0} options={[0, 6, 10, 15].map((n) => ({ value: n, label: n ? `After ${n} rounds` : 'Off' }))} onChange={(storm) => set({ storm })} />}</Field>
      <p className="text-xs text-text-muted">{ICON_CREDIT}</p>
    </div>
  );
}

/** Turns of each player in a run that is won (simulated games, 2 to 4 players). */
const TURNS = { 1: 12, 2: 26, 3: 45, 4: 60 } as const;

export function BossSetup({ rules, onChange }: { rules: BossRules; onChange: (rules: BossRules) => void }) {
  const set = (patch: Partial<BossRules>) => onChange({ ...rules, ...patch });
  return (
    <div className="space-y-4">
      <Field label="Adventure" hint={rules.dungeon ? 'Fight from room to room, down to the boss of every floor. Between the monsters a dart chooses the door: treasure, a campfire, a trapped vault, a dark altar or an elite monster. A dead boss leaves a rare chest, and everybody gets all hearts back.' : 'One big monster.'}>
        {() => <SegmentedControl ariaLabel="Adventure" value={rules.dungeon ? 'D' : 'M'} options={[{ value: 'M', label: 'Monster fight' }, { value: 'D', label: 'Dungeon' }]} onChange={(v) => set({ dungeon: v === 'D' })} />}
      </Field>
      <Field label="Difficulty" hint="How often and how hard the monster strikes, and how many numbers dodge it (3, 2 or 1). On one floor, beginners win about 2 runs in 3 on normal and hardly ever on hard. Hard is for good players.">
        {() => <SegmentedControl ariaLabel="Difficulty" value={rules.level} options={([1, 2, 3] as const).map((n) => ({ value: n, label: LEVEL_NAME[n] }))} onChange={(level) => set({ level })} />}
      </Field>
      {rules.dungeon
        ? <Field label="Length" hint={`About ${TURNS[rules.floors ?? 1]} turns for each player. Every floor is tougher than the one before.`}>{() => <SegmentedControl ariaLabel="Length" value={rules.floors ?? 1} options={([1, 2, 3, 4] as const).map((n) => ({ value: n, label: n > 1 ? `${n} floors` : '1 floor' }))} onChange={(floors) => set({ floors })} />}</Field>
        : <Field label="Length">{() => <SegmentedControl ariaLabel="Length" value={rules.length} options={([1, 2, 3] as const).map((n) => ({ value: n, label: ['Short', 'Normal', 'Long'][n - 1]! }))} onChange={(length) => set({ length })} />}</Field>}
      <Field label="Hearts per player (1-20)">{() => <Lives value={rules.lives} onChange={(lives) => set({ lives })} />}</Field>
      <Field label={rules.dungeon ? 'The boss at the end' : 'Monster'}>{() => <SegmentedControl ariaLabel="Monster" value={rules.monster ?? ''} options={[{ value: '', label: 'Surprise' }, ...BOSSES.map((b) => ({ value: b.id, label: b.name }))]} onChange={(monster) => set({ monster: monster || undefined })} />}</Field>
      <RelicList relics={[...RARES, ...EPICS]} title="All rare and epic items" />
      <p className="text-xs text-text-muted">{ICON_CREDIT}</p>
    </div>
  );
}
