import { useState } from 'react';
import { matchNumber, teamName } from '../../engine/selectors.ts';
import type { TournamentState } from '../../engine/state.ts';
import { useDispatch } from '../../hooks/TransportProvider.tsx';
import { appUrl, shareUrl } from '../../services/links.ts';
import { Button, Notice, Select } from '../../components/ui.tsx';

export function BoardSetup({ state }: { state: TournamentState }) {
  const dispatch = useDispatch();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(0);
  if (!state.meta || state.meta.kind || state.ffa) return null;
  const id = state.meta.id;
  const playing = !!(state.live || state.secondLive);
  const setCutoff = async (from: NonNullable<TournamentState['boardOneOnlyFrom']>) => {
    setBusy(true);
    setError('');
    try {
      await dispatch({ type: 'SET_BOARD_CUTOFF', from });
    } catch { setError('Could not save the round selection. Check your connection.'); }
    finally { setBusy(false); }
  };
  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await dispatch({ type: 'SET_TWO_BOARDS', enabled: !state.twoBoards });
      if (!!result.state.twoBoards === !!state.twoBoards) setError('Finish both matches before changing board count.');
    } catch { setError('Could not save board count. Check your connection.'); }
    finally { setBusy(false); }
  };
  return <section className="mb-4 space-y-3 rounded-lg border border-border-subtle bg-bg-primary p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong className="font-display uppercase">{state.twoBoards ? 'Two boards · shared bracket' : 'One board'}</strong>
      <Button size="sm" disabled={playing || busy} onClick={() => void toggle()}>
        {state.twoBoards ? 'Use one board' : 'Enable two boards'}
      </Button>
    </div>
    {playing && <p className="text-xs text-text-muted">Finish both matches to change board count.</p>}
    {error && <Notice tone="danger">{error}</Notice>}
    {state.twoBoards && <>
      <label className="block space-y-1">
        <span className="font-semibold">Reserve matches for Board 1</span>
        <Select disabled={busy} value={state.boardOneOnlyFrom ?? 'NONE'}
          onChange={e => void setCutoff(e.target.value as NonNullable<TournamentState['boardOneOnlyFrom']>)}>
          <option value="NONE">No round restrictions</option>
          <option value="PLAYOFFS">All playoffs</option>
          <option value="SF">Semifinals onward (including third place)</option>
          <option value="FINAL">Final only</option>
        </Select>
      </label>
      <p className="text-xs text-text-muted">Change this at any time. Matches in progress stay on their current board.</p>
      <p className="text-sm text-text-muted">Open one scorer per board. Copy Board 2’s scorer link to the second laptop. Each board has its own camera controls.</p>
      {[state.live, state.secondLive].map((live, i) => <div key={i} className="rounded-md bg-bg-elevated p-3">
        <p className="font-semibold">Board {i + 1} · {live
          ? '#' + matchNumber(state, live.matchId) + ' ' + teamName(state, live.homeTeamId) + ' vs ' + teamName(state, live.awayTeamId)
          : 'Idle'}</p>
        <div className="mt-1 flex gap-4 text-sm">
          {(['scorer', 'stage'] as const).map(route => <a key={route} className="py-2 text-accent-gold underline" target="_blank" rel="noopener"
            href={appUrl(route, id) + '&board=' + (i + 1)}>Board {i + 1} {route}</a>)}
          <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard?.writeText(shareUrl('scorer', id) + '&board=' + (i + 1)).then(() => setCopied(i + 1))}>
            {copied === i + 1 ? 'Copied' : 'Copy scorer link for another device'}</Button>
        </div>
      </div>)}
    </>}
  </section>;
}
