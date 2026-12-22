import { Camera, Crosshair } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Modal } from '../../components/ui.tsx';
import { botTeamId } from '../../engine/botMatch.ts';
import { computeMatchView } from '../../engine/match.ts';
import { dartLabel } from '../../engine/scoring.ts';
import { useTransportContext } from '../../hooks/TransportProvider.tsx';
import { BOARD, BoardVisit, listenBoard } from '../../services/autodarts.ts';
import { throwDart } from '../../services/matchOps.ts';
import { ReplayControls } from './ReplayControls.tsx';

type Mode = 'Manual' | 'Test' | 'Auto';

export function BoardControls() {
  const { transport } = useTransportContext();
  const boardNumber = transport.getSnapshot()?.state.viewingBoard;
  const [mode, setMode] = useState<Mode>('Manual');
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [problem, setProblem] = useState('');
  const [video, setVideo] = useState(false);
  const current = useRef(mode);
  function select(next: Mode) {
    current.current = next;
    setMode(next);
    setProblem('');
    if (mode !== next) {
      setStatus('Connecting…');
      setRecent([]);
    }
  }

  useEffect(() => {
    if (mode === 'Manual') return;
    let active = true;
    const tracker = new BoardVisit();
    const turnKey = (clear = false) => {
      if (mode === 'Test') return 'test';
      const state = transport.getSnapshot()?.state;
      if (!state || state.live?.phase !== 'IN_PROGRESS' || state.live.awaitingNextLeg != null) return null;
      const view = computeMatchView(state);
      const turn = view?.turn;
      if (!turn || view.winner || turn.teamId === botTeamId(state)) return null;
      // If the board cleared before a full visit, a missed dart must be
      // entered manually before the next player can safely start.
      if (clear && turn.darts.length && turn.maxDarts <= 3) return 'incomplete';
      return [view.match.id, turn.legIndex, turn.visitIndex, turn.playerId].join('/');
    };
    let disconnect: (() => void) | undefined;
    let release: (() => void) | undefined;
    let pending = Promise.resolve();
    const start = () => {
      disconnect = listenBoard(board => {
        if (!active || current.current !== mode) return;
        if (!board) {
          tracker.reset();
          setStatus('Offline · use keypad');
          return;
        }
        const key = turnKey(board.status === 'throw' && board.throws.length === 0);
        if (key === 'incomplete') {
          tracker.reset();
          setStatus('Finish visit on keypad');
          return;
        }
        const message = tracker.accept(board, key, dart => {
          if (!key || key !== turnKey()) return;
          setRecent(old => [...old.slice(-11), dartLabel(dart)]);
          // A frame can include multiple darts. Wait for each committed dart
          // so a bust or checkout cannot spill into another player's turn.
          if (mode === 'Auto') pending = pending.then(async () => {
            if (active && current.current === mode && key === turnKey()) await throwDart(transport, dart.segment, dart.multiplier);
          }).catch(() => {
            if (active) {
              select('Manual');
              setProblem('Sync failed. Check the score before continuing.');
            }
          });
        });
        setStatus(message);
      });
    };
    if (mode === 'Auto' && navigator.locks) {
      void navigator.locks.request('darts-go-autodarts', { ifAvailable: true }, async lock => {
        if (!active) return;
        if (!lock) {
          select('Manual');
          setProblem('Another tab is already scoring this board.');
          return;
        }
        start();
        await new Promise<void>(resolve => { release = resolve; });
      });
    } else start();
    return () => { active = false; disconnect?.(); release?.(); };
  }, [mode, transport]);

  const detection = async (command: 'start' | 'stop') => {
    setProblem('');
    try {
      const r = await fetch(BOARD + '/api/' + command, { method: 'PUT', signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw Error();
    } catch { setProblem('Could not control AutoDarts. Check Desktop and local network access.'); }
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
        <Button size="sm" onClick={() => select('Manual')}>Manual</Button>
      </>}
      {problem && <span role="alert" className="text-accent-warning">{problem}</span>}
      <Button size="sm" icon={Camera} onClick={() => setVideo(true)}>Replays</Button>
      <ReplayControls open={video} close={() => setVideo(false)} />
      {open && <Modal title="AutoDarts · this laptop" onClose={() => setOpen(false)}>
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">{(['Manual', 'Test', 'Auto'] as const).map(m => (
            <Button key={m} aria-pressed={mode === m} variant={mode === m ? 'gold' : 'secondary'} onClick={() => select(m)}>{m}</Button>
          ))}</div>
          <p>Run AutoDarts Desktop here. Clear the board and wait for Ready. Test shows detections without scoring. Auto enters darts during live play.</p>
          {mode !== 'Manual' && <>
            <div className="rounded-lg bg-bg-elevated p-3">
              <strong>{status}</strong>
              <p className="mt-2 font-mono">{recent.join(' · ') || 'No detections yet'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void detection('start')}>Start detection</Button>
              <Button onClick={() => void detection('stop')}>Stop detection</Button>
            </div>
            <p>These controls affect AutoDarts Desktop. If Clear board persists with no darts, stop and restart detection on the empty board.</p>
          </>}
          <p>Wrong score? Choose Manual, undo back to the error, and re-enter the correct darts. Finish the visit, clear the board and resume Auto. Manual leaves Desktop running.</p>
          {problem && <p role="alert">{problem}</p>}
          <Button variant="primary" onClick={() => setOpen(false)}>Done</Button>
        </div>
      </Modal>}
    </div>
  );
}
