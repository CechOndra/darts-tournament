import { ffaLabels, ffaView, type FfaGame } from '../engine/ffa.ts';
import { legName, type TennisResult } from '../engine/ffaGames.ts';
import { computeMatchView } from '../engine/match.ts';
import { detectMeme, memeSettings, type MemeVisit } from '../engine/memes.ts';
import { dartLabel } from '../engine/scoring.ts';
import { playersOfTeam } from '../engine/selectors.ts';
import type { TournamentState } from '../engine/state.ts';
import { otherSide } from '../engine/types.ts';

export const MOMENTS = { max: '180s', checkout: 'Checkouts', treble: 'Last-dart trebles (T17 to T20)' } as const;
export type MomentKind = keyof typeof MOMENTS;

/** The score as it stood at one dart. Saved with the clip, so later play cannot change it. */
export interface ClipInfo {
  player: string;
  score: string;
  opponent: string;
  opponentScore: string;
  leg: string;
}

const matchDarts = (state: TournamentState) => state.throws.filter(d => d.matchId === state.live?.matchId);
// Free-for-all darts have no id of their own: the place in the game and the segment identify one.
const ffaDartId = (game: FfaGame, n: number) => game.darts[n - 1] && 'ffa/' + n + '/' + dartLabel(game.darts[n - 1]!);

/** The newest dart of the game being played. */
export const lastDartId = (state: TournamentState): string | undefined =>
  state.ffa ? ffaDartId(state.ffa, state.ffa.darts.length) : state.throws.findLast(d => d.matchId === state.live?.matchId)?.id;

/** False once a dart has been undone. */
export const dartStands = (state: TournamentState | undefined, id: string): boolean =>
  !!state && (state.ffa ? ffaDartId(state.ffa, Number(id.split('/')[1])) === id : state.throws.some(d => d.id === id));

/** A finished visit that ended on a treble 17 to 20. */
function lastTreble(visit: MemeVisit): boolean {
  const dart = visit.darts.at(-1);
  return visit.complete && !visit.bust && !visit.checkout && dart?.multiplier === 3 && dart.segment >= 17;
}

function highlight(state: TournamentState, visits: MemeVisit[], visit: MemeVisit & { tennis?: TennisResult }): MomentKind | null {
  // Tennis: points mean nothing, only a triple that hit the ball is worth a look.
  if (visit.tennis) return visit.tennis === 'HIT' && lastTreble(visit) ? 'treble' : null;
  if (visit.checkout) return 'checkout';
  if (!visit.complete || visit.bust) return null;
  if (visit.scored === 180) return 'max';
  if (!lastTreble(visit)) return null;
  // The meme has the stage to itself.
  const memes = memeSettings(state);
  const meme = memes.enabled ? detectMeme({ visits }, visit, memes) : null;
  return meme && !memes.off.includes(meme) ? null : 'treble';
}

/** Points of a finished visit that counted, for "also save visits of 100 or more". */
const visitPoints = (visit: MemeVisit) => visit.complete && !visit.bust && !visit.checkout ? visit.scored : 0;

const scoreLine = (visit: MemeVisit, left: number, last: string) => visit.checkout ? visit.scoreBefore + ' checkout on ' + last
  : (visit.bust ? 'Bust' : 'Scored ' + visit.scored) + ' · ' + left + ' left';

/** Describe the newest dart: who threw it, the score it left, and whether it is worth a highlight. */
export function replayMoment(state: TournamentState) {
  if (state.ffa) {
    const { config, darts } = state.ffa;
    const view = ffaView(state.ffa);
    if (!view.latest) return null;
    const { dart, visit, leg } = view.latest;
    const names = ffaLabels(config);
    const player = names[visit.player]!;
    // A checkout resets everybody's score, so read the others from just before this dart.
    const earlier = ffaView({ ...state.ffa, darts: darts.slice(0, -1) });
    const kind = highlight(state, leg, visit);
    const legLabel = legName(config) + ' ' + (visit.legIndex + 1);
    const key = undefined; // "Play again" repeats the same leg and visit numbers.
    if (earlier.scores) {
      const next = names.map((_, i) => (visit.player + 1 + i) % names.length).find(i => earlier.scores![i] !== 'OUT')!;
      const info: ClipInfo = {
        player,
        score: visit.call || 'Scored ' + visit.scored,
        ...(earlier.boss?.monster ? { opponent: earlier.boss.monster.name, opponentScore: earlier.boss.monster.hp + ' health' } : { opponent: (names.length > 2 ? 'Next: ' : '') + names[next], opponentScore: String(earlier.scores[next]) }),
        leg: legLabel,
      };
      const tennis = config.game === 'TENNIS';
      return { kind, info, scored: tennis ? 0 : visitPoints(visit), treble: tennis ? kind === 'treble' : lastTreble(visit), title: title(player, kind, dartLabel(dart)), key, monster: !!earlier.boss };
    }
    const before = earlier.remaining;
    const rival = names.map((_, i) => i).filter(i => i !== visit.player && !earlier.finished.includes(i)).sort((a, b) => before[a]! - before[b]!)[0]!;
    const info: ClipInfo = {
      player,
      score: scoreLine(visit, view.remaining[visit.player]!, dartLabel(dart)),
      opponent: (names.length > 2 ? 'Closest: ' : '') + names[rival],
      opponentScore: before[rival] + ' left',
      leg: legLabel,
    };
    return { kind, info, scored: visitPoints(visit), treble: lastTreble(visit), title: title(player, kind, dartLabel(dart)), key };
  }
  const dart = matchDarts(state).at(-1);
  const view = dart && computeMatchView(state);
  const leg = view?.legs[dart!.legIndex];
  const visit = leg?.visits.find(v => v.visitIndex === dart!.visitIndex);
  if (!dart || !view || !leg || !visit) return null;
  const other = otherSide(visit.side);
  const player = state.players[dart.playerId]?.name ?? 'Player';
  const info: ClipInfo = {
    player,
    score: scoreLine(visit, leg.remaining[visit.side], dartLabel(dart)),
    opponent: playersOfTeam(state, view.teamIds[other]).map(p => p.name).join(' & '),
    opponentScore: leg.remaining[other] + ' left',
    leg: 'Leg ' + (dart.legIndex + 1) + ' · ' + view.legsWon[visit.side] + '–' + view.legsWon[other],
  };
  const kind = highlight(state, leg.visits, visit);
  return { kind, info, scored: visitPoints(visit), treble: lastTreble(visit), title: title(player, kind, dartLabel(dart)), key: [dart.matchId, dart.legIndex, dart.visitIndex].join('/') as string | undefined };
}

const title = (player: string, kind: MomentKind | null, dart: string) =>
  player + ' · ' + (kind === 'checkout' ? 'Checkout' : kind === 'max' ? '180' : dart);
