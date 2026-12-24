import { useEffect, useRef, useState } from 'react';
import { clipName, dayOf } from '../../services/clipNames.ts';
import { clipFile, type Clip } from '../../services/replay.ts';
import type { ReplayPrefs } from '../../services/replayPlayback.ts';
import { Button } from '../ui.tsx';

/** One saved clip. Without `onStage` or `share` those buttons are left out. */
export function ClipRow({ clip, prefs, inReel, include, remove, onStage, share, shared = false }: { clip: Clip; prefs: ReplayPrefs; inReel: boolean; include: (on: boolean) => void; remove: () => void; onStage?: () => void; share?: () => Promise<void>; shared?: boolean }) {
  const { rate } = prefs;
  const preview = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState('');
  const [making, setMaking] = useState(false);
  const [sharing, setSharing] = useState(false);
  async function download() {
    setMaking(true);
    // Whatever goes wrong with the close-up, the clip itself can always be kept.
    const file = await clipFile(clip, prefs.zoom).catch(() => clip.video);
    setMaking(false);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = dayOf(clip.at) + ' ' + clipName(clip) + '.webm';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
  useEffect(() => {
    const src = URL.createObjectURL(clip.video);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [clip.video]);
  useEffect(() => {
    // Loading a video resets its speed to the default, so set both.
    if (preview.current) preview.current.defaultPlaybackRate = preview.current.playbackRate = rate;
  }, [url, rate]);
  return <article className="space-y-2 rounded-lg bg-bg-elevated p-3">
    <strong>{clip.title}</strong>
    <p className="text-xs text-text-muted">{new Date(clip.at).toLocaleString()} · {clip.match}</p>
    {clip.info && <p className="text-xs">{clip.info.player}: {clip.info.score} · {clip.info.opponent}: {clip.info.opponentScore} · {clip.info.leg}</p>}
    {url && <video ref={preview} src={url} className="w-full" controls muted playsInline preload="none" />}
    <div className="flex flex-wrap items-center gap-3">
      {onStage && <Button size="sm" onClick={onStage}>Play on Stage</Button>}
      <Button size="sm" busy={making} onClick={() => void download()}>Download</Button>
      {share && <Button size="sm" variant={shared ? 'secondary' : 'gold'} busy={sharing} disabled={shared} onClick={() => {
        setSharing(true);
        void share().finally(() => setSharing(false));
      }}>{shared ? 'Shared with guests' : sharing ? 'Sharing…' : 'Share with guests'}</Button>}
      <Button size="sm" variant="ghost" onClick={remove}>Delete</Button>
      <label className="flex items-center gap-2"><input type="checkbox" checked={inReel} onChange={e => include(e.target.checked)} />In reel</label>
    </div>
  </article>;
}
