import { stageName } from './selectors.ts';
import { bestCheckout } from './checkout.ts';
import type { FfaGame, FfaVisit } from './ffa.ts';
import { TENNIS_SAYS } from './ffaGames.ts';
import { ffaLabels, ordinal, ffaOut, ffaView } from './ffa.ts';
import { rulesFor, type MatchView, type VisitView } from './match.ts';
import type { TournamentState } from './state.ts';

/**
 * Darts announcer lines for a finished visit, like a TV caller:
 * "One hundred and eighty!", "Sixty", "No score", "Game shot, and the leg!",
 * then "Anna, you require 40" when the next thrower is on a finish.
 */
/** File name (without .mp3) of the referee clip for a finished visit: '180', 'noscore', 'gameshot-leg', 'gameshot-match'. */
export function calloutKey(visit: Pick<VisitView, 'checkout' | 'bust' | 'scored'> & { place?: number; call?: string }, matchWon: boolean): string {
  // No clip says this, so it is spoken.
  if (visit.call !== undefined) return 'spoken';
  // Second place and lower: no clip says that, so it is spoken.
  if ((visit.place ?? 1) > 1) return 'gameshot-place';
  if (visit.checkout) return matchWon ? 'gameshot-match' : 'gameshot-leg';
  return visit.bust || visit.scored === 0 ? 'noscore' : String(visit.scored);
}

export function callerLines(state: TournamentState, view: MatchView, visit: VisitView): string[] {
  const lines: string[] = [];
  if (visit.checkout) {
    lines.push(view.winner ? 'Game shot, and the match!' : 'Game shot, and the leg!');
    return lines;
  }
  if (visit.bust || visit.scored === 0) lines.push('No score');
  else if (visit.scored === 180) lines.push('One hundred and eighty!');
  else lines.push(String(visit.scored));

  // "You require": the next visit starts on a score that can be finished this visit.
  const turn = view.turn;
  if (state.settings.visibility.callRequire !== false && turn && turn.darts.length === 0 && turn.remaining <= 170) {
    const rules = rulesFor(state, view.match);
    if (bestCheckout(turn.remaining, turn.maxDarts, rules.checkoutMode)) {
      const pl = state.players[turn.playerId];
      const name = pl ? stageName(pl, state.settings.visibility.stageNames) : '';
      lines.push(`${name ? `${name}, ` : ''}you require ${turn.remaining}`);
    }
  }
  // No "you require" line: say who throws next.
  if (state.settings.visibility.callNext !== false && turn && turn.darts.length === 0 && lines.length === 1) {
    const pl = state.players[turn.playerId];
    if (pl) lines.push(`${stageName(pl, state.settings.visibility.stageNames)}, your throw`);
  }
  return lines;
}

/** A line in pieces, so that names can be read by a voice that knows them. "X, you require 40" and "X, your throw" need no list. */
export function splitNames(line: string, names: string[]): { text: string; name: boolean }[] {
  const named = /^(.+?), (you require .+|your throw)$/.exec(line);
  if (named) return [{ text: named[1]!, name: true }, { text: named[2]!, name: false }];
  // The longest first: "Jan Novák" before "Jan".
  const known = names.filter(Boolean).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!known.length) return [{ text: line, name: false }];
  return line.split(new RegExp(`(?<![\\p{L}\\d])(${known.join('|')})(?![\\p{L}\\d])`, 'u'))
    .map((text, i) => ({ text: text.trim(), name: i % 2 === 1 }))
    .filter((x) => /[\p{L}\d]/u.test(x.text));
}

/** The same lines for a free-for-all visit; "you require" goes to whoever throws next. */
export function ffaCallerLines(state: TournamentState, game: FfaGame, visit: FfaVisit): string[] {
  const view = ffaView(game);
  if (visit.place && visit.place > 1) return [`Game shot! ${ffaLabels(game.config)[visit.player]}, ${ordinal(visit.place)} place`];
  if (visit.checkout) return [visit.matchShot ? 'Game shot, and the match!' : 'Game shot, and the leg!'];
  const says = visit.tennis ? TENNIS_SAYS[visit.tennis] : '';
  if (visit.ends) return [says, visit.call!].filter(Boolean);
  const lines = visit.call !== undefined ? [says, visit.call].filter(Boolean) : [visit.bust || visit.scored === 0 ? 'No score' : visit.scored === 180 ? 'One hundred and eighty!' : String(visit.scored)];
  const next = view.current;
  const left = view.remaining[next]!;
  if (state.settings.visibility.callRequire !== false && view.winner === null && view.visit.length === 0 && left <= 170 && bestCheckout(left, 3, ffaOut(game.config, next))) {
    lines.push(`${ffaLabels(game.config)[next]}, you require ${left}`);
  } else if (state.settings.visibility.callNext !== false && view.winner === null && view.visit.length === 0) {
    lines.push(`${ffaLabels(game.config)[next]}, your throw`);
  }
  return lines;
}
