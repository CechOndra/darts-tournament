import { Field, SegmentedControl, Select, Toggle } from '../../components/ui.tsx';
import { RARITY_LABEL, type CardRarity } from '../../engine/cardCatalog.ts';
import type { HandSetup } from '../../engine/types.ts';

type Kind = 'OFF' | 'RANDOM' | 'ENERGY' | 'RARITY' | 'DRAFT';

const DEFAULTS: Record<Exclude<Kind, 'OFF'>, HandSetup> = {
  RANDOM: { method: 'RANDOM', count: 3, hidden: true },
  ENERGY: { method: 'PICK', energy: 6, hidden: true },
  RARITY: { method: 'PICK', perRarity: { LEGENDARY: 1, RARE: 1, UNCOMMON: 2, COMMON: 2 }, hidden: true },
  DRAFT: { method: 'DRAFT', offer: 5, keep: 2, hidden: true },
};

const kindOf = (h: HandSetup | undefined): Kind => (!h ? 'OFF' : h.method !== 'PICK' ? h.method : 'energy' in h ? 'ENERGY' : 'RARITY');

function Count({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      {label}
      <Select className="w-auto!" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </Select>
    </label>
  );
}

/** Power Cards for a one-off match: off, or how each side gets its hand. */
export function HandSetupForm({ value, onChange }: { value: HandSetup | undefined; onChange: (v: HandSetup | undefined) => void }) {
  const kind = kindOf(value);
  return (
    <div className="space-y-3">
      <Field label="Power Cards" hint="Matches with cards are counted separately in the stats.">
        {() => (
          <SegmentedControl
            ariaLabel="Power Cards"
            value={kind}
            options={[{ value: 'OFF', label: 'Off' }, { value: 'RANDOM', label: 'Random' }, { value: 'ENERGY', label: 'Pick: energy' }, { value: 'RARITY', label: 'Pick: rarity' }, { value: 'DRAFT', label: 'Draft' }]}
            onChange={(k: Kind) => onChange(k === 'OFF' ? undefined : { ...DEFAULTS[k], hidden: value?.hidden ?? true })}
          />
        )}
      </Field>
      {value && (
        <>
          <div className="flex flex-wrap gap-4">
            {value.method === 'RANDOM' && <Count label="Cards each" value={value.count} min={1} max={6} onChange={(count) => onChange({ ...value, count })} />}
            {value.method === 'DRAFT' && (
              <>
                <Count label="Offered" value={value.offer} min={2} max={8} onChange={(offer) => onChange({ ...value, offer, keep: Math.min(value.keep, offer) })} />
                <Count label="Keep" value={value.keep} min={1} max={value.offer} onChange={(keep) => onChange({ ...value, keep })} />
              </>
            )}
            {value.method === 'PICK' && 'energy' in value && <Count label="Energy each" value={value.energy} min={1} max={15} onChange={(energy) => onChange({ ...value, energy })} />}
            {value.method === 'PICK' &&
              'perRarity' in value &&
              (Object.keys(value.perRarity) as CardRarity[]).map((r) => (
                <Count key={r} label={RARITY_LABEL[r]} value={value.perRarity[r]} min={0} max={4} onChange={(n) => onChange({ ...value, perRarity: { ...value.perRarity, [r]: n } })} />
              ))}
          </div>
          <Toggle label="Hide hands" description="The tablet shows a hand only after a tap on that side. Phones never show hands." checked={value.hidden} onChange={(hidden) => onChange({ ...value, hidden })} />
        </>
      )}
    </div>
  );
}
