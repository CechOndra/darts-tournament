import { useEffect, useRef, useSyncExternalStore } from 'react';
import { ffaView } from '../engine/ffa.ts';
import type { MatchView } from '../engine/match.ts';
import type { TournamentState } from '../engine/state.ts';
import { isAudioUnlocked, isMuted, onAudioChange, fadeOutWinSong, playGameOn, playLegSong, playWinSong, stopWinSong } from '../services/audio/sound.ts';

const subscribe = (cb: () => void) => onAudioChange(cb);

/** Mute + unlocked state of this device's audio (re-renders on change). */
export function useSoundState(): { muted: boolean; unlocked: boolean } {
  const muted = useSyncExternalStore(subscribe, isMuted);
  const unlocked = useSyncExternalStore(subscribe, isAudioUnlocked);
  return { muted, unlocked };
}

/** Stage: play the win song when the match-winning dart lands; fade it when a card draw starts; stop it if the match is reopened. */
export function useWinSong(state: TournamentState | null): void {
  // A free-for-all has no match phases: its winner plays the part of POST_MATCH.
  const phase = state?.ffa ? (ffaView(state.ffa).winner !== null ? 'POST_MATCH' : 'IN_PROGRESS') : (state?.live?.phase ?? null);
  const prev = useRef<string | null | undefined>(undefined);
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const before = prev.current;
    prev.current = phase;
    if (before === undefined) return; // first render: never replay an old finish
    if (phase === 'POST_MATCH' && before !== 'POST_MATCH' && stateRef.current?.settings.visibility.winSong !== false) playWinSong();
    if (phase === 'IN_PROGRESS' && before === 'POST_MATCH') stopWinSong();
  }, [phase]);

  // The first card draw after the match: fade the song out instead of letting it play over the draw.
  const draws = state?.cards.draws.length ?? 0;
  const prevDraws = useRef(draws);
  useEffect(() => {
    if (draws > prevDraws.current && phase === 'POST_MATCH') fadeOutWinSong();
    prevDraws.current = draws;
  }, [draws, phase]);
}

/** A leg that does not decide the match or game: a short sound (one of up to 4 variants). Never on first render or after an undo. */
export function useLegSong(state: TournamentState | null, view: MatchView | null): void {
  const ffa = state?.ffa ? ffaView(state.ffa) : null;
  const known = !!ffa || !!view;
  const legs = ffa ? ffa.legWinners.length : view ? view.legsWon.home + view.legsWon.away : 0;
  const over = ffa ? ffa.winner !== null : !!view?.winner;
  const prev = useRef<number | null>(null);
  const on = state?.settings.visibility.legSong !== false;
  useEffect(() => {
    if (!known) return;
    const before = prev.current;
    prev.current = legs;
    if (before !== null && legs > before && !over && on) void playLegSong();
  }, [known, legs, over, on]);
}

/** "Game on": a match going from the pre-match screen into play, or the first dart of a free-for-all game. */
export function useGameOn(state: TournamentState | null): void {
  const phase = state?.live?.phase ?? null;
  const darts = state?.ffa?.darts.length ?? null;
  const prev = useRef<{ phase: string | null; darts: number | null } | null>(null);
  const on = state?.settings.visibility.gameOn !== false;
  useEffect(() => {
    const before = prev.current;
    prev.current = { phase, darts };
    if (!before || !on) return;
    if (state?.ffa ? before.darts === 0 && darts === 1 : before.phase === 'PRE_MATCH' && phase === 'IN_PROGRESS') void playGameOn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, darts]);
}
