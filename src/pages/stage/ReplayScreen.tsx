import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { ZOOM_MS, zoomTransform } from '../../services/replayZoom.ts';
import { DART_RATE, replayTimeout, type Playback } from '../../services/replayPlayback.ts';

/** Full-screen playback of one clip or a reel. Click or Escape ends all of it. Silent unless `sound` is set, which Stage never does. */
export function ReplayScreen({ playback, change, sound = false }: { playback: Playback; change: Dispatch<SetStateAction<Playback | null>>; sound?: boolean }) {
  const [src, setSrc] = useState('');
  const { clips, rate, overlay, slowUntil } = playback;
  const clip = clips[0]!;
  const zoom = clip.zoom;
  const opening = slowUntil || zoom ? Math.min(DART_RATE, rate) : rate;
  const next = () => change(p => p && p.clips.length > 1 ? { ...p, clips: p.clips.slice(1) } : null);
  useEffect(() => {
    const url = URL.createObjectURL(clip.video);
    setSrc(url);
    const skip = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Leave a dialog underneath open.
      e.stopPropagation();
      change(null);
    };
    window.addEventListener('keydown', skip, true);
    const timeout = setTimeout(next, replayTimeout(opening));
    return () => {
      window.removeEventListener('keydown', skip, true);
      clearTimeout(timeout);
      URL.revokeObjectURL(url);
      setSrc('');
    };
  }, [playback]);
  if (!src) return null;
  const info = overlay && clip.info;
  const label = zoom ? 'Close-up' : 'Replay' + (rate === 1 ? '' : ' ' + rate + '×');
  return <button aria-label="End replay" className="fixed inset-0 z-[100] flex flex-col bg-black" onClick={() => change(null)}>
    {/* A new URL per request remounts the video, so repeating a clip starts over. */}
    <span className="grid min-h-0 w-full flex-1 place-items-center overflow-hidden" style={{ containerType: 'size' }}>
    <video key={src} src={src} className="aspect-video object-contain" style={{ width: 'min(100cqw, 177.78cqh)' }} autoPlay muted={!sound} playsInline
      onLoadedMetadata={e => {
        e.currentTarget.playbackRate = opening;
        if (zoom) e.currentTarget.animate([{ transform: 'none' }, { transform: zoomTransform(zoom) }], { duration: ZOOM_MS, easing: 'ease-in-out', fill: 'forwards' });
      }}
      onTimeUpdate={slowUntil && !zoom ? e => { if (e.currentTarget.duration - e.currentTarget.currentTime <= slowUntil) e.currentTarget.playbackRate = rate; } : undefined} onEnded={next} onError={next} />
    </span>
    {/* Below the picture, because the inset can sit in any corner of the recording. */}
    {info ? <span className="flex w-full shrink-0 items-center gap-8 border-t-4 border-border-strong bg-bg-surface px-8 py-3 text-left font-display text-3xl text-text-primary uppercase">
      <span className="shrink-0 text-accent-gold">{label}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-4xl font-bold">{info.player}</span>
        <span className="block truncate text-accent-gold">{info.score}</span>
      </span>
      <span className="shrink-0 text-2xl">{info.leg}</span>
      <span className="min-w-0 flex-1 text-right text-2xl">
        <span className="block truncate">{info.opponent}</span>
        <span className="block truncate text-text-muted">{info.opponentScore}</span>
      </span>
    </span> : <span className="absolute top-6 left-6 rounded bg-black/80 px-5 py-3 font-display text-3xl text-white uppercase">
      <span className="mr-4 text-accent-gold">{label}</span>{clip.title}
    </span>}
  </button>;
}
