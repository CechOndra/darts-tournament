import { useState } from 'react';
import { clipStore, type Clip } from '../../services/replay.ts';
import { spareTrebles } from '../../services/replayReel.ts';
import { Button } from '../ui.tsx';

/** Clears out the last-dart treble clips among `clips` in one go. Nothing when there are none. */
export function DeleteTrebles({ clips, where = '', done }: { clips: Clip[]; where?: string; done: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const spare = spareTrebles(clips);
  if (!spare.length) return null;
  const size = Math.ceil(spare.reduce((sum, c) => sum + c.video.size + (c.closeUp?.video.size ?? 0), 0) / 1_000_000) + ' MB';
  async function remove() {
    if (!window.confirm(`Delete ${spare.length} treble clips${where} from the app (${size})? Clips you ticked In reel are kept. Files in your clip folder and copies shared with guests stay.`)) return;
    setBusy(true);
    setFailed(false);
    try { for (const clip of spare) await clipStore('remove', clip.tournament, clip); }
    catch { setFailed(true); }
    await done().catch(() => setFailed(true));
    setBusy(false);
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" busy={busy} onClick={() => void remove()}>Delete treble clips{where} · {spare.length} ({size})</Button>
      {failed && <span role="alert">Not everything could be deleted.</span>}
    </div>
  );
}
