import { useEffect, useState } from 'react';
import { ClipRow } from '../../components/match/ClipRow.tsx';
import { DeleteTrebles } from '../../components/match/DeleteTrebles.tsx';
import { Button } from '../../components/ui.tsx';
import { migrateState, type TournamentState } from '../../engine/state.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { describeControlError } from '../../services/control/index.ts';
import { saveReel } from '../../services/clipFolder.ts';
import { clipStore, type Clip } from '../../services/replay.ts';
import { savedPrefs, withCloseUps, type Playback } from '../../services/replayPlayback.ts';
import { clipsOf, matchMovie } from '../../services/replayReel.ts';
import { ReplayScreen } from '../stage/ReplayScreen.tsx';

/** Every clip saved in this browser. Null while loading. */
export function useSavedClips() {
  const [clips, setClips] = useState<Clip[] | null>(null);
  const reload = () => clipStore('list').then(setClips);
  useEffect(() => { void reload().catch(() => setClips([])); }, []);
  return { clips, reload };
}
type Saved = ReturnType<typeof useSavedClips>;

/** Above the list: clearing out trebles of every match at once, or why there are no clips. */
export const ClipsBar = ({ saved }: { saved: Saved }) => saved.clips?.length === 0
  ? <p className="text-xs text-text-muted">Replay clips show here on the laptop, browser and address that recorded them. This one has none.</p>
  : <DeleteTrebles clips={saved.clips ?? []} where=" of all matches" done={saved.reload} />;

/** The clips of a finished match or free-for-all. Nothing when there are none here. */
export function MatchClips({ saved, event, match }: { saved: Saved; event: string; match?: string }) {
  const [open, setOpen] = useState(false);
  const clips = clipsOf(saved.clips ?? [], event, match);
  if (!clips.length) return null;
  return (
    <details className="border-t border-border-subtle p-3" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer text-xs font-semibold underline">Clips · {clips.length}</summary>
      {open && <Clips clips={clips} reload={saved.reload} event={event} match={match} />}
    </details>
  );
}

function Clips({ clips, reload, event, match }: { clips: Clip[]; reload: Saved['reload']; event: string; match?: string }) {
  const { api } = useControl();
  const [prefs] = useState(savedPrefs);
  const [state, setState] = useState<TournamentState | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [playback, setPlayback] = useState<Playback | null>(null);
  // Loaded before it is needed: the browser only lets a fresh click open the save window.
  useEffect(() => {
    api.getTournamentState(event).then((s) => setState(s ? migrateState(s as TournamentState) : null)).catch((e) => setMessage(describeControlError(e)));
  }, [api, event]);
  const movie = matchMovie(clips);
  async function saveMovie() {
    setSaving(true);
    try { setMessage('Video saved · ' + await saveReel(movie, state!, prefs.zoom, 'Match highlights', match)); }
    catch (e) { if ((e as Error).name !== 'AbortError') setMessage('Export failed. ' + (e as Error).message); }
    finally { setSaving(false); }
  }
  const change = (work: Promise<unknown>, failed: string) => void work.then(reload).catch(() => setMessage(failed));
  return (
    <div className="mt-3 space-y-3">
      {!!movie.length && (
        <div className="flex flex-wrap items-center gap-2">
          <strong className="font-display text-sm text-accent-gold uppercase">Match highlights · {movie.length} {movie.length === 1 ? 'clip' : 'clips'}</strong>
          <Button size="sm" variant="gold" onClick={() => setPlayback({ clips: withCloseUps(movie, prefs.zoom), rate: prefs.rate, overlay: prefs.overlay })}>Watch</Button>
          <Button size="sm" busy={saving} disabled={!state} onClick={() => void saveMovie()}>Save as one video</Button>
        </div>
      )}
      {message && <p role="status" className="font-semibold">{message}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...clips].reverse().map((clip) => (
          <ClipRow key={clip.id} clip={clip} prefs={prefs} inReel={movie.includes(clip)}
            include={(reel) => change(clipStore('save', clip.tournament, { ...clip, reel }), 'Save failed.')}
            remove={() => {
              if (window.confirm('Delete this clip from the app? A file in your clip folder and a copy shared with guests stay.')) change(clipStore('remove', clip.tournament, clip), 'Delete failed.');
            }} />
        ))}
      </div>
      {playback && <ReplayScreen playback={playback} change={setPlayback} sound />}
    </div>
  );
}
