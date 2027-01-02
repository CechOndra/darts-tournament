import { Camera, Crosshair } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../../components/ui.tsx';
import { useTournamentState, useTransportContext } from '../../hooks/TransportProvider.tsx';
import { setDetection } from '../../services/autodarts.ts';
import { boardGame, boardTurn, bullTurn, isAutoBoard } from '../../services/boardTurn.ts';
import { throwDart } from '../../services/matchOps.ts';
import { lastDartId } from '../../services/replayMoment.ts';
import { ReplayControls, type DartSpot } from './ReplayControls.tsx';
import { RestartDetection } from './RestartDetection.tsx';
import { useAutoDarts, type BoardMode } from './useAutoDarts.ts';

// The game this scorer chose to score by hand. Survives a refresh, ends with the game.
const MANUAL_KEY = 'darts-go:manual-game';
const manualGame = (value?: string) => {
  try {
    if (value !== undefined) sessionStorage.setItem(MANUAL_KEY, value);
    return sessionStorage.getItem(MANUAL_KEY);
  } catch { return null; }
};

export function BoardControls() {
  const { transport } = useTransportContext();
  const state = useTournamentState()!;
  const boardNumber = state.viewingBoard;
  const assigned = isAutoBoard(state);
  const game = boardGame(state);
  const opening = () => assigned && manualGame() !== game ? 'Auto' : 'Manual';
  const [mode, setMode] = useState<BoardMode>(opening);
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState('');
  const [video, setVideo] = useState(false);
  function select(next: BoardMode) {
    setMode(next);
    setProblem('');
    manualGame(next === 'Manual' ? game : '');
  }
  // Where and when AutoDarts saw each dart, for replay close-ups.
  const spots = useRef(new Map<string, DartSpot>());
  const { status, recent } = useAutoDarts(mode, {
    turn: clear => boardTurn(transport.getSnapshot()?.state, clear),
    score: async ({ segment, multiplier }, at) => {
      const time = performance.now();
      const now = transport.getSnapshot()?.state;
      const bull = bullTurn(now);
      if (bull) return at && transport.dispatch(bull.action(at), { persist: 'immediate' });
      await (now?.ffa
        ? transport.dispatch({ type: 'FFA_THROW', segment, multiplier, ...at }, { persist: 'immediate' })
        : throwDart(transport, segment, multiplier, at));
      const after = transport.getSnapshot()?.state;
      const id = after && lastDartId(after);
      if (id && at) spots.current.set(id, { at, time });
    },
    failed: () => {
      setMode('Manual');
      setProblem('Sync failed. Check the score before continuing.');
    },
    startDetection: assigned,
  });

  // The admin's setting starts every game, unless this scorer chose Manual for it.
  const before = useRef({ assigned, game });
  useEffect(() => {
    const old = before.current;
    before.current = { assigned, game };
    if (old.assigned === assigned && old.game === game) return;
    if (assigned) { setMode(opening()); setProblem(''); }
    else if (old.assigned) setMode('Manual');
  }, [assigned, game]);
  // "Play again" is a new game under the same id.
  const thrown = state.ffa?.darts.length ?? 0;
  const over = !!state.ffa && boardTurn(state, false) === null && thrown > 0;
  const wasOver = useRef(over);
  useEffect(() => {
    if (wasOver.current && !thrown && assigned) select('Auto');
    wasOver.current = over;
  }, [over, thrown]);

  const detection = async (command: 'start' | 'stop') => {
    setProblem('');
    try { await setDetection(command); }
    catch { setProblem('Could not control AutoDarts. Check Desktop and local network access.'); }
  };

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle bg-bg-surface px-2 py-1 text-xs">
      {boardNumber && <strong className="px-2 font-display text-accent-gold uppercase">Board {boardNumber}</strong>}
      <Button size="sm" icon={Crosshair} onClick={() => setOpen(true)} variant={mode === 'Auto' ? 'gold' : 'secondary'}>
        {mode === 'Manual' ? 'AutoDarts' : mode}
      </Button>
      {mode !== 'Manual' && <>
        <span role="status" className={status === 'Ready' ? 'text-accent-primary' : 'text-accent-warning'}>{status}</span>
        <span className="font-mono">{recent.slice(-3).join(' ')}</span>
        <RestartDetection />
        <Button size="sm" onClick={() => select('Manual')}>{assigned ? 'Manual this game' : 'Manual'}</Button>
      </>}
      {problem && <span role="alert" className="text-accent-warning">{problem}</span>}
      <Button size="sm" icon={Camera} onClick={() => setVideo(true)}>Replays</Button>
      <ReplayControls open={video} close={() => setVideo(false)} automatic={mode === 'Auto'} spots={spots.current} />
      {open && <Modal title="AutoDarts · this laptop" onClose={() => setOpen(false)}>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">{(['Manual', 'Test', 'Auto'] as const).map(m => (
            <Button key={m} aria-pressed={mode === m} variant={mode === m ? 'gold' : 'secondary'} onClick={() => select(m)}>{m}</Button>
          ))}</div>
          <p>Run AutoDarts Desktop here. Clear the board and wait for Ready. Test shows detections without scoring. Auto enters darts during live play and the bull-off.</p>
          {assigned && <p>The admin set this board to automatic, so every game starts on Auto. Manual lasts for this game only.</p>}
          {mode !== 'Manual' && <>
            <div className="rounded-lg bg-bg-elevated p-3">
              <strong>{status}</strong>
              <p className="mt-2 font-mono">{recent.join(' · ') || 'No detections yet'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void detection('start')}>Start detection</Button>
              <Button onClick={() => void detection('stop')}>Stop detection</Button>
            </div>
            <p>These controls affect AutoDarts Desktop. If it still says Clear board with no darts in it, press Restart board in the bar.</p>
          </>}
          <p>Wrong score? Choose Manual, undo back to the error, and re-enter the correct darts. Finish the visit, clear the board and resume Auto. Manual leaves Desktop running.</p>
          {problem && <p role="alert">{problem}</p>}
          <Button variant="primary" onClick={() => setOpen(false)}>Done</Button>
        </div>
      </Modal>}
    </div>
  );
}
