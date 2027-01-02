import { Field, SegmentedControl, TextInput, Toggle } from '../../components/ui.tsx';
import { ICON_CREDIT } from '../../components/cards/GyroButton.tsx';
import { GameIcon, RelicList } from '../../components/match/GameIcon.tsx';
import { ARM } from '../../engine/arms.ts';
import { BOSSES, GROUND_LOOK, LEVEL_NAME, MONSTERS, type BossRules } from '../../engine/boss.ts';
import { GAME } from '../../engine/bossGames.ts';
import { MOODS, moodText } from '../../engine/bossMoods.ts';
import { NATURE } from '../../engine/bossNature.ts';
import { RING_AIM } from '../../engine/bossRings.ts';
import { ITEM, type ItemKind } from '../../engine/ffaFx.ts';
import { KILLER_LIVES, type KillerRules } from '../../engine/killer.ts';
import { EPICS, RARES } from '../../engine/relics.ts';

const CLASSIC: KillerRules = { lives: KILLER_LIVES, hits: 1, single: false, power: false, selfHeal: false, moving: false, items: [], dodge: 0, ghosts: false, storm: 0 };
const CHAOS: KillerRules = { lives: 5, hits: 2, single: true, power: true, selfHeal: true, moving: false, items: ['CHEST', 'HEART', 'SHIELD', 'TRAP'], dodge: 10, ghosts: true, storm: 6 };
export const DEFAULT_KILLER = CLASSIC;
export const DEFAULT_BOSS: BossRules = { dungeon: false, level: 2, lives: 3, length: 2, floors: 2, rings: 1, steps: true, moods: true, spares: true, magic: true, circles: true };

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
const TURNS = { 1: 14, 2: 31, 3: 48, 4: 68 } as const;
/** What can lie on the board in a monster game. */
const ON_BOARD: ItemKind[] = ['WEAK', 'CHEST', 'HEART', 'SHIELD', 'RUNE', 'MYSTERY', 'ALARM', 'CURE', 'JEWEL', 'RISK', 'FRAGILE'];

/** A list to look things up in. */
function Guide({ title, things }: { title: string; things: { name: string; icon: string; color: string; text: string }[] }) {
  return (
    <details className="text-left text-sm">
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <ul className="grid gap-x-4 gap-y-1 pt-2 sm:grid-cols-2">
        {things.map((t) => <li key={t.name} className="flex items-center gap-2"><span className="inline-flex rounded-md p-1 text-2xl text-slate-900" style={{ background: t.color }}><GameIcon name={t.icon} /></span><span><strong>{t.name}</strong>: {t.text}</span></li>)}
      </ul>
    </details>
  );
}

export function BossSetup({ rules, onChange }: { rules: BossRules; onChange: (rules: BossRules) => void }) {
  const set = (patch: Partial<BossRules>) => onChange({ ...rules, ...patch });
  return (
    <div className="space-y-4">
      <Field label="Adventure" hint={rules.dungeon ? 'Fight from room to room, down to the boss of every floor. Between the monsters a dart chooses the door: treasure, a campfire, a trapped vault, a dark altar, an elite monster, or a surprise. Some doors lead to a mini game. Miss the doors and you land in prison, where you have to give something up. A dead boss leaves a treasure, and everybody is healed.' : 'One big monster.'}>
        {() => <SegmentedControl ariaLabel="Adventure" value={rules.dungeon ? 'D' : 'M'} options={[{ value: 'M', label: 'Monster fight' }, { value: 'D', label: 'Dungeon' }]} onChange={(v) => set({ dungeon: v === 'D' })} />}
      </Field>
      <Field label="Difficulty" hint="How often and how hard the monster strikes, and how many numbers dodge it (3, 2 or 1). Easy is right for beginners. On normal, average players win about half of the runs with one floor, and beginners 1 in 5; with a health bar it is a bit easier. Hard is for good players.">
        {() => <SegmentedControl ariaLabel="Difficulty" value={rules.level} options={([1, 2, 3] as const).map((n) => ({ value: n, label: LEVEL_NAME[n] }))} onChange={(level) => set({ level })} />}
      </Field>
      {rules.dungeon
        ? <Field label="Length" hint={`About ${TURNS[rules.floors ?? 1]} turns for each player. Every floor is tougher than the one before.`}>{() => <SegmentedControl ariaLabel="Length" value={rules.floors ?? 1} options={([1, 2, 3, 4] as const).map((n) => ({ value: n, label: n > 1 ? `${n} floors` : '1 floor' }))} onChange={(floors) => set({ floors })} />}</Field>
        : <Field label="Length">{() => <SegmentedControl ariaLabel="Length" value={rules.length} options={([1, 2, 3] as const).map((n) => ({ value: n, label: ['Short', 'Normal', 'Long'][n - 1]! }))} onChange={(length) => set({ length })} />}</Field>}
      <Field label="Life" hint={rules.hp ? 'Attacks take more or less, sometimes a critical hit. A shield takes 40 off the attacks, and you can carry two. Wherever something says "a heart", it is a quarter of 100 health.' : undefined}>
        {() => <SegmentedControl ariaLabel="Life" value={rules.hp ? 'HP' : 'HEARTS'} options={[{ value: 'HEARTS', label: 'Hearts' }, { value: 'HP', label: 'Health bar' }]} onChange={(v) => set(v === 'HP' ? { hp: true, lives: 100 } : { hp: undefined, lives: 3 })} />}
      </Field>
      {rules.hp
        ? <Field label="Health per player">{() => <SegmentedControl ariaLabel="Health per player" value={rules.lives} options={[50, 75, 100, 150, 200].map((n) => ({ value: n, label: String(n) }))} onChange={(lives) => set({ lives })} />}</Field>
        : <Field label="Hearts per player (1-20)">{() => <Lives value={rules.lives} onChange={(lives) => set({ lives })} />}</Field>}
      <Field label="Doubles and triples" hint="How many numbers every round want a double or a triple: a jewel that counts only there, a cursed chest (a single hurts you) and a glass heart (a double or triple hurts you).">
        {() => <SegmentedControl ariaLabel="Doubles and triples" value={rules.rings ?? 1} options={([0, 1, 2] as const).map((n) => ({ value: n, label: ['None', 'Some', 'Many'][n]! }))} onChange={(rings) => set({ rings })} />}
      </Field>
      {rules.dungeon && <Toggle label="New things one by one" description="It starts simple: dodge, shields, weak spots, hearts and a chest. Then every fight brings something new. Off: everything from the first dart." checked={!!rules.steps} onChange={(steps) => set({ steps })} />}
      <Toggle label="Ring attacks (only with automatic scoring)" description="Some monsters look how far your first dart is from the bull, the triple ring or the double ring. Close is safe, far away hurts, and a dart off the board leaves you almost dead. They need AutoDarts: in a game scored by hand they never come." checked={!!rules.circles} onChange={(circles) => set({ circles })} />
      <Field label={rules.dungeon ? 'The boss at the end' : 'Monster'}>{() => <SegmentedControl ariaLabel="Monster" value={rules.monster ?? ''} options={[{ value: '', label: 'Surprise' }, ...BOSSES.map((b) => ({ value: b.id, label: b.name }))]} onChange={(monster) => set({ monster: monster || undefined })} />}</Field>
      <Guide title="What lies on the board" things={[...ON_BOARD.map((kind) => ({ ...ITEM[kind], name: ITEM[kind].label })), ...Object.values(GROUND_LOOK).map((g) => ({ ...g, name: g.label }))]} />
      <Guide title="All monsters" things={[...MONSTERS, ...BOSSES].map((m) => ({ ...m, text: `${MOODS[m.id]!.text ?? NATURE[m.id]!.text}.${moodText(m.id)}${((r) => (r && rules.circles ? ` ${r.name}: how far your first dart is from ${RING_AIM[r.at].label} decides how much it hurts.` : ''))(NATURE[m.id]!.rings)}` }))} />
      <Guide title="All mini games" things={Object.values(GAME).map((g) => ({ ...g, color: '#34d399' }))} />
      <Guide title="All weapons" things={Object.values(ARM).map((a) => ({ ...a, color: '#fbbf24' }))} />
      <RelicList relics={[...RARES, ...EPICS]} title="All rare and epic items" />
      <p className="text-xs text-text-muted">{ICON_CREDIT}</p>
    </div>
  );
}
