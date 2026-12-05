import { FINISH_TYPES, type FinishType } from '../../engine/types.ts';

const LABEL: Record<FinishType, string> = { SINGLE: 'Single', DOUBLE: 'Double', TRIPLE: 'Treble' };

/** Which checkout suggestions are shown on the stage, tablet and phones. */
export function CheckoutRouteSetting({ value = [...FINISH_TYPES], onChange }: { value?: FinishType[]; onChange: (value: FinishType[]) => void }) {
  return (
    <fieldset className="py-3 text-sm">
      <legend className="float-left w-full font-medium">Checkout suggestions</legend>
      <p className="text-xs text-text-muted">One line for each ticked finish the rules allow. Untick all to hide them.</p>
      <div className="mt-2 flex flex-wrap gap-x-6">
        {FINISH_TYPES.map((type) => (
          <label key={type} className="flex min-h-11 cursor-pointer items-center gap-2">
            <input type="checkbox" checked={value.includes(type)} onChange={(e) => onChange(FINISH_TYPES.filter((t) => (t === type ? e.target.checked : value.includes(t))))} />
            {LABEL[type]} out
          </label>
        ))}
      </div>
    </fieldset>
  );
}
