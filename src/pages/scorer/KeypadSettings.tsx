import { Check, Dumbbell } from 'lucide-react';
import { KEYPAD_LABEL } from '../../components/admin/labels.ts';
import { Button, SegmentedControl, Toggle } from '../../components/ui.tsx';
import { BULL_OPTIONS } from '../../components/admin/labels.ts';
import { KEYPAD_LAYOUTS, type BullLabels, type KeypadLayout } from '../../engine/types.ts';
import type { KeypadPrefs } from '../../services/keypadPrefs.ts';

export interface KeypadControl {
  prefs: KeypadPrefs;
  layout: KeypadLayout;
  /** Effective value: this tablet's choice, else the tournament default. */
  bullLabels: BullLabels;
  update: (patch: Partial<KeypadPrefs>) => void;
}

function Choice({ selected, title, description, onClick }: { selected: boolean; title: string; description: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`flex min-h-16 items-start gap-3 rounded-md border p-3 text-left transition ${
        selected ? 'border-accent-gold bg-accent-gold/10' : 'border-border-subtle bg-bg-primary hover:border-border-strong'
      }`}
    >
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-accent-gold bg-accent-gold text-text-inverse' : 'border-border-strong'}`}>
        {selected && <Check size={14} aria-hidden />}
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{title}</span>
        <span className="block text-xs text-text-muted">{description}</span>
      </span>
    </button>
  );
}

/** Per-tablet keypad choice. Stored on this device only; never changes tournament data. */
/** `phone`: phones default to Double/Triple, not the Admin's tablet layout. */
export function KeypadSettings({ keypad, tournamentDefault, phone = false, onPractice }: { keypad: KeypadControl; tournamentDefault: KeypadLayout; phone?: boolean; onPractice?: () => void }) {
  const { prefs, update, layout } = keypad;
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Keypad layout" className="grid gap-2 sm:grid-cols-2">
        <Choice
          selected={prefs.layout === null}
          title={`Default: ${KEYPAD_LABEL[phone ? 'MODIFIER' : tournamentDefault].name}`}
          description={phone ? 'The phone layout.' : 'What the Admin picked for the tablets.'}
          onClick={() => update({ layout: null })}
        />
        {KEYPAD_LAYOUTS.map((l) => (
          <Choice key={l} selected={prefs.layout === l} title={KEYPAD_LABEL[l].name} description={KEYPAD_LABEL[l].description} onClick={() => update({ layout: l })} />
        ))}
      </div>
      {layout === 'MODIFIER' && (
        <Toggle
          label="Keep DOUBLE / TRIPLE switched on"
          description="Off: the modifier applies to one dart, then goes back to singles. On: it stays until you tap it again."
          checked={prefs.stickyModifier}
          onChange={(stickyModifier) => update({ stickyModifier })}
        />
      )}
      <div className="space-y-1">
        <p className="text-sm font-medium">Bull keys</p>
        <SegmentedControl ariaLabel="Bull key text" value={keypad.bullLabels} options={BULL_OPTIONS} onChange={(bullLabels) => update({ bullLabels })} />
        <p className="text-xs text-text-muted">Double BULL is colored like the other doubles.</p>
      </div>
      <p className="text-xs text-text-muted">Saved on this tablet only.</p>
      {onPractice && (
        <Button icon={Dumbbell} onClick={onPractice}>
          Try it in Practice mode
        </Button>
      )}
    </div>
  );
}
