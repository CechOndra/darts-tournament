import { useEffect, useRef } from 'react';
import { dartSoundKind } from '../../engine/dartSounds.ts';
import { ffaEvents, ffaView } from '../../engine/ffa.ts';
import { detectMeme, memeSettings, type MemeVisit } from '../../engine/memes.ts';
import type { MatchView } from '../../engine/match.ts';
import type { TournamentState } from '../../engine/state.ts';
import { playDartSound, playFxSound, playTennisSound } from '../../services/audio/darts.ts';
import { playMemeAudio } from '../../services/memeAssets.ts';
import { FX_MS } from './FxOverlay.tsx';

/** A short sound for each dart the scorer enters (which kinds: admin's choice). Not on undo, not on first load. */
export function DartSounds({ state, view }: { state: TournamentState; view: MatchView | null }) {
  // The latest dart, whichever game it is: its visit, that visit's leg, and how many darts the visit has.
  const f = state.ffa ? ffaView(state.ffa).latest : null;
  const leg = state.ffa ? (f ? { visits: f.leg as MemeVisit[] } : null) : (view?.currentLeg ?? null);
  const visit: MemeVisit | undefined = state.ffa ? f?.visit : view?.currentLeg.visits[view.currentLeg.visits.length - 1];
  const dart = visit?.darts[visit.darts.length - 1];
  const key = state.ffa ? (f ? `ffa-${f.visit.legIndex}-${f.visit.visitIndex}` : '') : view && visit ? `${view.match.id}-${view.currentLegIndex}-${visit.visitIndex}` : '';
  // A free-for-all leg ends with the checkout dart, which opens a fresh empty leg: count darts overall.
  const count = state.ffa ? state.ffa.darts.length : (visit?.darts.length ?? 0);
  // Killer and the monster game: the moments the darts brought, each with its sound.
  const events = state.ffa ? ffaEvents(state.ffa) : [];
  const heard = useRef(events.length);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const prev = useRef<{ key: string; count: number } | null>(null);
  useEffect(() => {
    const before = prev.current;
    prev.current = { key, count };
    const fresh = events.slice(heard.current);
    heard.current = events.length;
    if (!before || !leg || !visit || !dart) return;
    if (count !== before.count) timers.current.forEach(clearTimeout);
    if (fresh.length && count > before.count) {
      // In the rhythm of the pictures (FxOverlay).
      if (state.settings.visibility.dartSounds?.length) timers.current = fresh.slice(-5).map((e, i) => setTimeout(() => playFxSound(e.kind), i * FX_MS));
      return;
    }
    // A new dart: one more than before (match: same visit with more darts, or the first dart of a later visit).
    const added = state.ffa ? count === before.count + 1 : before.key === key ? count > before.count : count === 1 && key !== before.key;
    // Ludo: sending somebody back to 0 gets its own sound, at once.
    if (added && f && f.visit.sentBack === f.visit.darts.length && state.settings.visibility.dartSounds?.length) {
      void playMemeAudio('sent-back', '', false);
      return;
    }
    // Tennis: only the number counts, so a triple or a double is nothing to cheer: the ball and the net are heard instead.
    if (state.ffa?.config.game === 'TENNIS') {
      if (count > before.count && f?.visit.tennis && state.settings.visibility.dartSounds?.length) playTennisSound(f.visit.tennis);
      return;
    }
    const kind = dartSoundKind(dart);
    if (!added || !kind || !state.settings.visibility.dartSounds?.includes(kind)) return;
    // The last dart of a visit that brings a meme: the meme (and the caller) go first, so this one stays silent.
    const m = memeSettings(state);
    const meme = visit.complete && m.enabled ? detectMeme(leg, visit, m) : null;
    if (meme && !m.off.includes(meme)) return;
    playDartSound(kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, count]);
  return null;
}
