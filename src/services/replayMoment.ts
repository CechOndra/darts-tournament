import { computeMatchView } from '../engine/match.ts';
import { dartLabel } from '../engine/scoring.ts';
import { playersOfTeam } from '../engine/selectors.ts';
import type { TournamentState } from '../engine/state.ts';
import { otherSide, type DartThrow } from '../engine/types.ts';

export const MOMENTS = { max: '180s', checkout: 'Checkouts' } as const;
export type MomentKind = keyof typeof MOMENTS;

/** The score as it stood at one dart. Saved with the clip, so later play cannot change it. */
export interface ClipInfo {
  player: string;
  score: string;
  opponent: string;
  opponentScore: string;
  leg: string;
}

/** Describe a dart: who threw it, the score it left, and whether it is worth a highlight. */
export function replayMoment(state: TournamentState, dart: DartThrow) {
  if (state.live?.matchId !== dart.matchId) return null;
  const view = computeMatchView(state);
  const leg = view?.legs[dart.legIndex];
  const visit = leg?.visits.find(v => v.visitIndex === dart.visitIndex);
  if (!view || !leg || !visit) return null;
  const kind: MomentKind | null = dart.isCheckoutDart ? 'checkout'
    : visit.complete && !visit.bust && visit.scored === 180 ? 'max' : null;
  const other = otherSide(visit.side);
  const player = state.players[dart.playerId]?.name ?? 'Player';
  const info: ClipInfo = {
    player,
    score: dart.isCheckoutDart ? visit.scoreBefore + ' checkout on ' + dartLabel(dart)
      : (visit.bust ? 'Bust' : 'Scored ' + visit.scored) + ' · ' + leg.remaining[visit.side] + ' left',
    opponent: playersOfTeam(state, view.teamIds[other]).map(p => p.name).join(' & '),
    opponentScore: leg.remaining[other] + ' left',
    leg: 'Leg ' + (dart.legIndex + 1) + ' · ' + view.legsWon[visit.side] + '–' + view.legsWon[other],
  };
  return { kind, info, title: player + (kind === 'checkout' ? ' · Checkout' : ' · 180'), key: [dart.matchId, dart.legIndex, dart.visitIndex].join('/') };
}
