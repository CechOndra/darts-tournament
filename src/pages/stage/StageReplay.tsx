import { useEffect, useState } from 'react';
import { useTournamentState } from '../../hooks/TransportProvider.tsx';
import { replayChannel } from '../../services/replay.ts';
import { readPlayback, type Playback } from '../../services/replayPlayback.ts';
import { ReplayScreen } from './ReplayScreen.tsx';

export function StageReplay({ tournament }: { tournament: string }) {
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
  return playback && <ReplayScreen playback={playback} change={setPlayback} />;
}
