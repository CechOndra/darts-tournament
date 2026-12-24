import { Play } from 'lucide-react';
import { useState } from 'react';
import { useHighlights } from '../../hooks/useHighlights.ts';
import type { SharedClip } from '../../services/control/index.ts';

/** Highlights the host shared. Nothing is shown while there are none. */
export function GuestHighlights() {
  const { clips } = useHighlights();
  const [playing, setPlaying] = useState<string | null>(null);
  if (!clips?.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="font-display text-sm tracking-widest text-text-muted uppercase">Highlights · {clips.length}</h2>
      {clips.map((clip) => <GuestClip key={clip.path} clip={clip} open={playing === clip.path} play={() => setPlaying(clip.path)} />)}
    </section>
  );
}

/** The video loads only when tapped, to spare mobile data and the download allowance. */
function GuestClip({ clip, open, play }: { clip: SharedClip; open: boolean; play: () => void }) {
  const [failed, setFailed] = useState(false);
  const { info } = clip;
  return (
    <article className="surface overflow-hidden">
      <button type="button" onClick={() => { setFailed(false); play(); }} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-gold text-text-inverse"><Play size={20} aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{clip.title}</span>
          <span className="block truncate text-xs text-text-muted">
            {new Date(clip.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            {info && ` · ${info.score} · vs ${info.opponent}`}
          </span>
        </span>
      </button>
      {open && (failed
        ? <p role="alert" className="px-3 pb-3 text-sm text-text-muted">This video could not be played. It may have been removed.</p>
        : <video src={clip.url} className="aspect-video w-full bg-black" controls autoPlay muted playsInline onError={() => setFailed(true)} />)}
    </article>
  );
}
