import { createContext, useEffect, useState, type ReactNode } from 'react';
import { useTournamentState } from '../../hooks/TransportProvider.tsx';
import { replayChannel } from '../../services/replay.ts';
import { readPlayback, type Playback } from '../../services/replayPlayback.ts';
import { ReplayScreen } from './ReplayScreen.tsx';

/** True while a replay covers the stage. */
export const ReplayPlaying = createContext(false);

export function StageReplay({ tournament, children }: { tournament: string; children: ReactNode }) {
  const board = useTournamentState()?.viewingBoard;
  const [playback, setPlayback] = useState<Playback | null>(null);
  useEffect(() => {
    const key = tournament + (board === 2 ? ':2' : '');
    const channel = replayChannel(key);
    channel.onmessage = ({ data }) => {
      const next = readPlayback(data, key);
      if (next) setPlayback(next.clips.length ? next : null);
    };
    return () => channel.close();
  }, [tournament, board]);
  return (
    <ReplayPlaying value={!!playback}>
      {children}
      {playback && <ReplayScreen playback={playback} change={setPlayback} />}
    </ReplayPlaying>
  );
}
