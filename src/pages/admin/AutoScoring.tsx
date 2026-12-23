import { Camera } from 'lucide-react';
import { useState } from 'react';
import { Button, Notice, Select } from '../../components/ui.tsx';
import type { TournamentState } from '../../engine/state.ts';
import { useDispatch } from '../../hooks/TransportProvider.tsx';
import { rememberAutoBoard } from '../../services/boardTurn.ts';
import { ReplayControls } from '../scorer/ReplayControls.tsx';

/** Which board scores by itself, and the cameras of this laptop. Set once, used by every game. */
export function AutoScoring({ state }: { state: TournamentState }) {
  const dispatch = useDispatch();
  const [cameras, setCameras] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (state.meta?.remote) return null;
  const value = state.settings.table.autoBoard ?? 0;
  const choose = async (autoBoard: 0 | 1 | 2) => {
    setBusy(true);
    setError('');
    try {
      await dispatch({ type: 'UPDATE_TABLE_SETTINGS', patch: { autoBoard } }, { persist: 'immediate' });
      rememberAutoBoard(autoBoard > 0);
    } catch { setError('Could not save the setting. Check your connection.'); }
    finally { setBusy(false); }
  };
  return <section className="mb-4 space-y-2 rounded-lg border border-border-subtle bg-bg-primary p-3">
    <label className="block space-y-1">
      <span className="font-display font-bold uppercase">Automatic scoring (AutoDarts)</span>
      <Select disabled={busy} value={state.twoBoards ? value : Math.min(value, 1)} onChange={e => void choose(Number(e.target.value) as 0 | 1 | 2)}>
        <option value={0}>Off, the scorer types every dart</option>
        <option value={1}>{state.twoBoards ? 'Board 1 starts every game on automatic' : 'Every game starts on automatic'}</option>
        {state.twoBoards && <option value={2}>Board 2 starts every game on automatic</option>}
      </Select>
    </label>
    <p className="text-xs text-text-muted">The scorer must run on the laptop with AutoDarts Desktop. It can switch to Manual for one game; the next one is automatic again. New events and practice on this laptop start with the same choice.</p>
    {error && <Notice tone="danger">{error}</Notice>}
    <Button size="sm" icon={Camera} onClick={() => setCameras(true)}>Set up replay cameras on this laptop</Button>
    <p className="text-xs text-text-muted">Pick the cameras, start the buffer and tick "Start these cameras by themselves". Scorer windows use the setup the next time they open.</p>
    {cameras && <ReplayControls open setup close={() => setCameras(false)} />}
  </section>;
}
