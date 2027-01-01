import { useState, type FormEvent } from 'react';
import { visitPlan, type VisitPlan } from '../../engine/visitTotal.ts';
import type { DartInput } from '../../engine/scoring.ts';
import type { CheckoutMode } from '../../engine/types.ts';
import { Button, TextInput } from '../ui.tsx';

/** Enter a whole visit as its sum (e.g. 85) instead of tapping 3 darts; asks about darts at a double when it matters. */
export function VisitTotalInput({ remaining, mode, disabled, onDarts }: { remaining: number; mode: CheckoutMode; disabled?: boolean; onDarts: (darts: DartInput[]) => void }) {
  const [value, setValue] = useState('');
  const [bad, setBad] = useState(false);
  const [plan, setPlan] = useState<VisitPlan | null>(null);
  const finish = (darts: DartInput[]) => {
    setValue('');
    setPlan(null);
    onDarts(darts);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = value === '' ? null : visitPlan(Number(value), remaining, mode);
    setBad(!p && value !== '');
    if (!p) return;
    if (p.options.length === 1) finish(p.options[0]!.darts);
    else setPlan(p);
  };
  // The question takes the place of the input, so the keypad below does not move away.
  if (plan) return (
    <div role="group" aria-label="Darts at a double" className="flex flex-wrap items-center justify-center gap-2">
      <span className="text-sm">{Number(value) === remaining ? 'Darts thrown / at the double?' : 'Darts at a double?'}</span>
      {plan.options.map((o) => (
        <Button key={o.label} size="sm" className="min-w-11" aria-label={o.label} onClick={() => finish(o.darts)}>{o.short}</Button>
      ))}
      <Button size="sm" variant="ghost" onClick={() => setPlan(null)}>Cancel</Button>
    </div>
  );
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center justify-center gap-2">
      <label htmlFor="visit-total" className="text-sm text-text-muted">Visit total</label>
      <TextInput id="visit-total" inputMode="numeric" enterKeyHint="done" placeholder="e.g. 85" className="w-24! text-center text-base!" disabled={disabled} value={value} onChange={(e) => { setValue(e.target.value.replace(/\D/g, '').slice(0, 3)); setBad(false); }} />
      <Button type="submit" size="sm" disabled={disabled || value === ''}>Score</Button>
      {bad && <span role="alert" className="text-sm text-accent-danger">Not possible here (0 = bust or no score)</span>}
    </form>
  );
}
