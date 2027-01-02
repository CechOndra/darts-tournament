import { useEffect, useRef } from 'react';
import { calloutKey, callerLines, ffaCallerLines } from '../../engine/caller.ts';
import { ffaLabels, ffaView, type FfaGame } from '../../engine/ffa.ts';
import type { MatchView } from '../../engine/match.ts';
import type { TournamentState } from '../../engine/state.ts';
import { callScore } from '../../services/audio/caller.ts';

/** Announces each finished visit on the stage speakers when the admin turned the caller on. */
export function ScoreCaller({ state, view }: { state: TournamentState; view: MatchView | null }) {
  const v = view?.lastCompletedVisit ?? null;
  const ffa = state.ffa;
  const done = ffa ? ffaView(ffa).lastCompleted?.visit : null;
  const key = ffa ? (done ? `ffa-${done.legIndex}-${done.visitIndex}-${done.darts.length}` : '') : v && view ? `${view.match.id}-${v.legIndex}-${v.visitIndex}-${v.darts.length}` : '';
  const prev = useRef<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const before = prev.current;
    prev.current = key;
    if (before === null || before === key || !key) return;
    const s = stateRef.current;
    const vis = s.settings.visibility;
    if (vis.scoreCaller === false) return;
    if (s.ffa) {
      const last = ffaView(s.ffa);
      const visit = last.lastCompleted?.visit;
      if (visit) void callScore(calloutKey(visit, !!visit.matchShot), ffaCallerLines(s, s.ffa as FfaGame, visit), ffaLabels(s.ffa.config));
    } else if (v && view) void callScore(calloutKey(v, !!view.winner), callerLines(s, view, v));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
