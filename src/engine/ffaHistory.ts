import { ffaHandicaps, ffaOut, ffaRanking, ffaView } from './ffa.ts';
import { doubleAvailable } from './match.ts';
import { dartPoints } from './scoring.ts';
import type { TournamentState } from './state.ts';
import type { CheckoutMode } from './types.ts';

/** What is kept of one finished free-for-all game (small enough to cache on the admin device). */
export interface FfaPlayerLine {
  /** Library id; guests get a per-game id and are left out of the totals. */
  id: string;
  guest: boolean;
  name: string;
  /** 1 = winner; the rest by legs, places in the legs, then average. */
  place: number;
  legs: number;
  darts: number;
  points: number;
  highestVisit: number;
  maximums: number;
  tons: number;
  highestCheckout: number;
  /** Darts thrown while a double could finish (the winning dart always counts); 0 when playing single out. */
  doubleDarts: number;
  checkouts: number;
  /** Fewest darts in a leg this player won; null if none. */
  bestLeg: number | null;
}

export interface FfaRecord {
  id: string;
  name: string;
  at: number;
  ranked: boolean;
  startingScore: number;
  mode: CheckoutMode;
  legsToWin: number;
  /** Players with their own start or finish, as text. */
  handicaps?: string;
  players: FfaPlayerLine[];
}

/** Darts of a visit thrown while a double could finish; the winning dart always counts. */
function chances(v: { scoreBefore: number; checkout: boolean; darts: Parameters<typeof dartPoints>[0][] }): number {
  let left = v.scoreBefore;
  let n = 0;
  v.darts.forEach((d, i) => {
    if (doubleAvailable(left) || (v.checkout && i === v.darts.length - 1)) n++;
    left -= dartPoints(d);
  });
  return n;
}

/** The game as a record once somebody has won it, even if others still play for places; null before that (or for a test). */
export function summarizeFfa(state: TournamentState): FfaRecord | null {
  const { meta, ffa } = state;
  // The statistics are about X01: averages and checkouts mean nothing in the other games.
  if (!meta || !ffa || ffa.config.game || meta.isTest) return null;
  const view = ffaView(ffa);
  if (view.champion === null) return null;
  const visits = view.legs.flat();
  const lines = ffa.config.names.map((name, i): FfaPlayerLine => {
    const mine = visits.filter((v) => v.player === i && v.complete);
    const libraryId = ffa.config.ids?.[i];
    return {
      id: libraryId || `${meta.id}:${i}`,
      guest: !libraryId,
      name,
      place: 0,
      legs: view.stats[i]!.legs,
      darts: view.stats[i]!.darts,
      points: view.stats[i]!.points,
      highestVisit: view.stats[i]!.highestVisit,
      maximums: mine.filter((v) => v.scored === 180).length,
      tons: mine.filter((v) => v.scored >= 100).length,
      highestCheckout: mine.reduce((n, v) => (v.checkout ? Math.max(n, v.scoreBefore) : n), 0),
      doubleDarts: ffaOut(ffa.config, i) === 'STRAIGHT_OUT' ? 0 : mine.reduce((n, v) => n + chances(v), 0),
      checkouts: mine.filter((v) => v.checkout).length,
      bestLeg: view.legs.reduce<number | null>((m, leg, l) => (view.legWinners[l] === i ? Math.min(m ?? Infinity, leg.filter((v) => v.player === i).reduce((n, v) => n + v.darts.length, 0)) : m), null),
    };
  });
  ffaRanking(view).forEach((p, i) => (lines[p]!.place = i + 1));
  return { id: meta.id, name: meta.name, at: meta.createdAt, ranked: !!meta.ranked, startingScore: ffa.config.startingScore, mode: ffa.config.mode, legsToWin: ffa.config.legsToWin, handicaps: ffaHandicaps(ffa.config) || undefined, players: lines };
}

export interface FfaFilter {
  /** 0 = all time. */
  days: number;
  type: 'RANKED' | 'FUN' | 'ALL';
  /** 0 = any number of players. */
  size: number;
  /** 0 = any starting score. */
  startingScore: number;
  /** 0 = any number of legs to win. */
  legsToWin?: number;
  mode: CheckoutMode | 'ANY';
  /** Only games this library player took part in ('' = all). */
  playerId: string;
}

const DAY_MS = 86_400_000;

export const filterFfa = (records: FfaRecord[], f: FfaFilter, now: number): FfaRecord[] =>
  records
    .filter(
      (r) =>
        (f.type === 'ALL' || r.ranked === (f.type === 'RANKED')) &&
        (!f.days || now - r.at <= f.days * DAY_MS) &&
        (!f.size || r.players.length === f.size) &&
        (!f.startingScore || r.startingScore === f.startingScore) &&
        (!f.legsToWin || r.legsToWin === f.legsToWin) &&
        (f.mode === 'ANY' || r.mode === f.mode) &&
        (!f.playerId || r.players.some((p) => p.id === f.playerId)),
    )
    .sort((a, b) => b.at - a.at);

export interface FfaTotals {
  id: string;
  name: string;
  games: number;
  wins: number;
  /** Average finishing place (1 = always wins). */
  averagePlace: number;
  legs: number;
  average: number;
  highestVisit: number;
  maximums: number;
  tons: number;
  highestCheckout: number;
  checkoutPct: number | null;
  doubleDarts: number;
  checkouts: number;
  bestLeg: number | null;
}

/** One line per library player over the given games (newest first, so the newest name wins). */
export function ffaTotals(records: FfaRecord[]): FfaTotals[] {
  const out = new Map<string, FfaTotals & { darts: number; points: number; places: number }>();
  for (const r of records) {
    for (const p of r.players) {
      if (p.guest) continue;
      const t = out.get(p.id) ?? { id: p.id, name: p.name, games: 0, wins: 0, averagePlace: 0, legs: 0, average: 0, highestVisit: 0, maximums: 0, tons: 0, highestCheckout: 0, checkoutPct: null, doubleDarts: 0, checkouts: 0, bestLeg: null, darts: 0, points: 0, places: 0 };
      t.games++;
      if (p.place === 1) t.wins++;
      t.places += p.place;
      t.legs += p.legs;
      t.darts += p.darts;
      t.points += p.points;
      t.highestVisit = Math.max(t.highestVisit, p.highestVisit);
      t.maximums += p.maximums;
      t.tons += p.tons;
      t.highestCheckout = Math.max(t.highestCheckout, p.highestCheckout);
      t.doubleDarts += p.doubleDarts;
      t.checkouts += p.checkouts;
      t.checkoutPct = t.doubleDarts ? Math.min(100, Math.round((1000 * t.checkouts) / t.doubleDarts) / 10) : null;
      if (p.bestLeg !== null) t.bestLeg = Math.min(t.bestLeg ?? Infinity, p.bestLeg);
      out.set(p.id, t);
    }
  }
  return [...out.values()]
    .map(({ darts, points, places, ...t }) => ({ ...t, average: darts ? Math.round((points / darts) * 300) / 100 : 0, averagePlace: Math.round((places / t.games) * 100) / 100 }))
    .sort((a, b) => b.wins - a.wins || b.average - a.average);
}
