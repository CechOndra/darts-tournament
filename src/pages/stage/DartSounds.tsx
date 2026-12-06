import { useEffect, useRef } from 'react';
import { dartSoundKind } from '../../engine/dartSounds.ts';
import { detectMeme, memeSettings } from '../../engine/memes.ts';
import type { MatchView } from '../../engine/match.ts';
import type { TournamentState } from '../../engine/state.ts';
import { playDartSound } from '../../services/audio/darts.ts';

/** A short sound for each dart the scorer enters (which kinds: admin's choice). Not on undo, not on first load. */
export function DartSounds({ state, view }: { state: TournamentState; view: MatchView | null }) {
  const leg = view?.currentLeg;
  const visit = leg?.visits[leg.visits.length - 1];
  const dart = visit?.darts[visit.darts.length - 1];
  const key = view && visit ? `${view.match.id}-${visit.legIndex}-${visit.visitIndex}` : '';
  const count = visit?.darts.length ?? 0;
  const prev = useRef<{ key: string; count: number } | null>(null);
  useEffect(() => {
    const before = prev.current;
    prev.current = { key, count };
    if (!before || !view || !leg || !visit || !dart) return;
    // A new dart: same visit with more darts, or the first dart of a later visit.
    const added = before.key === key ? count > before.count : count === 1 && key !== before.key;
    const kind = dartSoundKind(dart);
    if (!added || !kind || !state.settings.visibility.dartSounds?.includes(kind)) return;
    // The last dart of a visit that brings a meme: the meme (and the caller) go first, so this one stays silent.
    const m = memeSettings(state);
    const meme = visit.complete && m.enabled ? detectMeme(leg, visit) : null;
    if (meme && !m.off.includes(meme)) return;
    playDartSound(kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, count]);
  return null;
}
