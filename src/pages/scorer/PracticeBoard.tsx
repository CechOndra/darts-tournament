import { Crosshair } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui.tsx';
import type { DartInput } from '../../engine/scoring.ts';
import type { BoardTurn } from '../../services/boardTurn.ts';
import { recallAutoBoard } from '../../services/boardTurn.ts';
import { RestartDetection } from './RestartDetection.tsx';
import { useAutoDarts, type BoardMode } from './useAutoDarts.ts';

/** AutoDarts for games that live on this screen only. `score` must update the game before it returns. */
export function PracticeBoard({ turn, score }: { turn: (clear: boolean) => BoardTurn; score: (dart: DartInput) => void }) {
  const [mode, setMode] = useState<BoardMode>(() => recallAutoBoard() ? 'Auto' : 'Manual');
  const auto = mode === 'Auto';
  const { status, recent } = useAutoDarts(mode, { turn, score, failed: () => setMode('Manual'), startDetection: true });
  return <span className="flex flex-wrap items-center gap-2 text-xs">
    <Button size="sm" icon={Crosshair} aria-pressed={auto} variant={auto ? 'gold' : 'secondary'} onClick={() => setMode(auto ? 'Manual' : 'Auto')}>
      {auto ? 'AutoDarts on' : 'AutoDarts'}
    </Button>
    {auto && <><span role="status">{status}</span><span className="font-mono">{recent.slice(-3).join(' ')}</span><RestartDetection /></>}
  </span>;
}
