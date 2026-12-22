import { useEffect, useState } from 'react';
import { useTournamentState } from '../../hooks/TransportProvider.tsx';
import { replayChannel, type Clip } from '../../services/replay.ts';

export function StageReplay({ tournament }: { tournament: string }) {
  const board = useTournamentState()?.viewingBoard;
  const [clip, setClip] = useState<Clip | null>(null);
  const [src, setSrc] = useState('');
  useEffect(() => {
    const key = tournament + (board === 2 ? ':2' : '');
    const channel = replayChannel(key);
    channel.onmessage = ({ data }) => {
      if (data?.tournament === key && data.video instanceof Blob) setClip(data);
    };
    return () => channel.close();
  }, [tournament, board]);
  useEffect(() => {
    if (!clip) return;
    const url = URL.createObjectURL(clip.video);
    setSrc(url);
    const skip = (e: KeyboardEvent) => { if (e.key === 'Escape') setClip(null); };
    window.addEventListener('keydown', skip);
    const timeout = setTimeout(() => setClip(null), 30000);
    return () => {
      window.removeEventListener('keydown', skip);
      clearTimeout(timeout);
      URL.revokeObjectURL(url);
      setSrc('');
    };
  }, [clip]);
  if (!clip || !src) return null;
  return <button aria-label="End replay" className="fixed inset-0 z-[100] bg-black" onClick={() => setClip(null)}>
    <video src={src} className="h-full w-full object-contain" autoPlay muted playsInline onEnded={() => setClip(null)} onError={() => setClip(null)} />
    <span className="absolute top-6 left-6 rounded bg-black/80 px-5 py-3 font-display text-3xl text-white uppercase">
      <span className="mr-4 text-accent-gold">Replay</span>{clip.title}
    </span>
  </button>;
}
