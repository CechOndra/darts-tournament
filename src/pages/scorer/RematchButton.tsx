import { Repeat } from 'lucide-react';
import { useState } from 'react';
import { AdminPinGate } from '../../components/AdminPinGate.tsx';
import { Button, Field, SegmentedControl } from '../../components/ui.tsx';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useTournamentState } from '../../hooks/TransportProvider.tsx';
import { isRemote, rematchState } from '../../engine/oneOff.ts';
import { recallPin } from '../../services/pinMemory.ts';
import { MATCH_FORMATS, type MatchFormat, type StartingScore } from '../../engine/types.ts';
import { sessionStore } from '../../services/control/sessionStore.ts';
import { createLiveMatch, randomPin } from '../../services/tournamentOps.ts';
import { createId, getClientId } from '../../services/transport/ids.ts';

/**
 * Rematch from the tablet: the admin approves with the Admin PIN, the same players play again
 * (match length and 301/501 can change) and this tablet moves on to the new match already unlocked.
 */
export function RematchButton({ className }: { className?: string }) {
  const state = useTournamentState()!;
  const { api } = useControl();
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<MatchFormat>(state.settings.structure.groupFormat);
  const [score, setScore] = useState<StartingScore>(state.settings.rules.startingScore);
  const start = async (hostToken: string) => {
    const base = { ...state, settings: { ...state.settings, rules: { ...state.settings.rules, startingScore: score }, structure: { ...state.settings.structure, groupFormat: format } } };
    const next = rematchState(base, `match-${createId().slice(0, 8).toLowerCase()}`, Date.now());
    // Remote phones follow to the new match on their own when the PIN stays the same.
    const pin = (isRemote(state) && recallPin(state.meta!.id)) || randomPin();
    await createLiveMatch(api, hostToken, next, pin, getClientId());
    // Log this tablet in to the new match, so it carries straight on.
    sessionStore.setScorer(next.meta!.id, await api.scorerLogin(next.meta!.id, pin));
  };
  return (
    <>
      <Button size="lg" icon={Repeat} className={className} onClick={() => setOpen(true)}>Rematch (admin)</Button>
      {open && (
        <AdminPinGate title="Rematch" confirmLabel="Start rematch" onClose={() => setOpen(false)} onConfirm={start}>
          <div className="space-y-3">
            <p>Same players and settings, a fresh match.</p>
            <Field label="Match length">{() => <SegmentedControl ariaLabel="Match length" value={format} options={MATCH_FORMATS.map((f) => ({ value: f, label: f }))} onChange={setFormat} />}</Field>
            <Field label="Start score">{() => <SegmentedControl ariaLabel="Start score" value={score} options={[{ value: 301 as StartingScore, label: '301' }, { value: 501 as StartingScore, label: '501' }]} onChange={setScore} />}</Field>
          </div>
        </AdminPinGate>
      )}
    </>
  );
}
