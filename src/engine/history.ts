/** History across one-off and tournament matches: players are recognised by their library id, never by name. */
import { isOneOff } from './oneOff.ts';
import { matchTeams } from './standings.ts';
import type { TournamentState } from './state.ts';
import { collectStats } from './stats.ts';
import { doubleAvailable } from './match.ts';

export interface PlayerLine {
  id: string;
  name: string;
  side: 0 | 1;
  darts: number;
  points: number;
  highestVisit: number;
  maximums: number;
  highestCheckout: number;
  /** Darts thrown while a double could finish the leg (the winning dart always counts); 0 when playing single out. */
  doubleDarts: number;
  checkouts: number;
  /** Fewest darts in a leg this player won on their own (1 against 1 only); null otherwise. */
  bestLeg: number | null;
}

/** What is kept of one finished match (small enough to cache on the admin device). */
export interface MatchRecord {
  id: string;
  name: string;
  at: number;
  ranked: boolean;
  power: boolean;
  startingScore: number;
  /** Players per side (1 = 1v1). */
  perSide: number;
  legs: [number, number];
  winner: 0 | 1;
  players: PlayerLine[];
  /** Set on games played inside a tournament. */
  tournament?: { id: string; name: string };
}

/**
 * Every finished game of a one-off match or tournament. Test tournaments, and games decided
 * without a single dart, are left out. Tournament games count as ranked.
 */
export function summarize(state: TournamentState): MatchRecord[] {
  const meta = state.meta;
  const oneOff = isOneOff(state);
  if (!meta || (!oneOff && meta.isTest) || meta.bot) return []; // bot matches count only in the practice stats
  // The tournament's "group matches only" stats option must not hide its playoff darts here.
  const { visits, legs } = collectStats({ ...state, settings: { ...state.settings, visibility: { ...state.settings.visibility, statsScope: 'ALL_MATCHES' } } });
  return state.matches.flatMap((match): MatchRecord[] => {
    const throws = state.throws.filter((t) => t.matchId === match.id);
    if (match.status !== 'COMPLETED' || !throws.length) return [];
    const teams = matchTeams(state, match);
    const sides = [teams.home, teams.away].map((id) => state.teams.find((t) => t.id === id));
    const players = sides.flatMap((team, side) =>
      (team?.playerIds ?? []).map((pid): PlayerLine => {
        const mine = visits.filter((v) => v.matchId === match.id && v.playerId === pid);
        const p = state.players[pid]!;
        return {
          // shortcut: a name typed by hand (not picked from the library) is a separate player per event.
          id: p.libraryId ?? `${meta.id}:${pid}`,
          name: p.name,
          side: side as 0 | 1,
          darts: mine.reduce((n, v) => n + v.darts.length, 0),
          points: mine.reduce((n, v) => n + v.scored, 0),
          highestVisit: mine.reduce((n, v) => Math.max(n, v.scored), 0),
          maximums: mine.filter((v) => v.scored === 180).length,
          highestCheckout: mine.reduce((n, v) => (v.checkout ? Math.max(n, v.scoreBefore) : n), 0),
          doubleDarts: (match.rules ?? state.settings.rules).checkoutMode === 'STRAIGHT_OUT' ? 0 : mine.reduce((n, v) => n + v.darts.filter((d) => doubleAvailable(d.before) || d.legWinning).length, 0),
          checkouts: mine.filter((v) => v.checkout).length,
          bestLeg: sides.every((t) => t?.playerIds.length === 1) ? legs.filter((l) => l.matchId === match.id && l.winnerTeamId === team?.id).reduce<number | null>((m, l) => Math.min(m ?? Infinity, l.dartsByTeam[team!.id] ?? Infinity), null) : null,
        };
      }),
    );
    return [
      {
        id: oneOff ? meta.id : `${meta.id}:${match.id}`,
        name: oneOff ? meta.name : sides.map((t) => t?.name).join(' vs '),
        at: oneOff ? meta.createdAt : Math.max(...throws.map((t) => t.timestamp)),
        ranked: !oneOff || !!meta.ranked,
        power: state.settings.cards.mode !== 'OFF',
        startingScore: match.rules?.startingScore ?? state.settings.rules.startingScore,
        perSide: sides[0]?.playerIds.length ?? 1,
        legs: [match.legsWon.home, match.legsWon.away],
        winner: match.winnerTeamId === teams.home ? 0 : 1,
        players,
        ...(oneOff ? {} : { tournament: { id: meta.id, name: meta.name } }),
      },
    ];
  });
}

export interface HistoryFilter {
  /** 0 = all time. */
  days: number;
  type: 'RANKED' | 'FUN' | 'ALL';
  /** Normal and power games are never mixed. */
  power: boolean;
  /** Missing = both. */
  source?: 'ALL' | 'MATCHES' | 'TOURNAMENTS';
  /** Tournament ids left out. */
  excluded?: string[];
  /** 0 or missing = any. */
  startingScore?: number;
  /** Legs needed to win (1 = best of 1, 2 = best of 3 ...); 0 or missing = any. */
  legsToWin?: number;
}

const DAY_MS = 86_400_000;

export const filterRecords = (records: MatchRecord[], f: HistoryFilter, now: number): MatchRecord[] =>
  records
    .filter(
      (r) =>
        r.power === f.power &&
        (!f.startingScore || r.startingScore === f.startingScore) &&
        (!f.legsToWin || r.legs[r.winner] === f.legsToWin) &&
        (f.type === 'ALL' || r.ranked === (f.type === 'RANKED')) &&
        (!f.days || now - r.at <= f.days * DAY_MS) &&
        (!f.source || f.source === 'ALL' || !!r.tournament === (f.source === 'TOURNAMENTS')) &&
        !(r.tournament && f.excluded?.includes(r.tournament.id)),
    )
    .sort((a, b) => b.at - a.at);

export interface PlayerTotals {
  id: string;
  name: string;
  matches: number;
  wins: number;
  legsWon: number;
  legsLost: number;
  average: number;
  highestVisit: number;
  maximums: number;
  highestCheckout: number;
  /** Checkouts out of the darts thrown at a double; null before any chance. */
  checkoutPct: number | null;
  doubleDarts: number;
  checkouts: number;
  /** Fewest darts in a leg won in 1v1 matches; null if none. */
  bestLeg: number | null;
}

/** One line per player over the given records (newest first, so the newest name wins). */
export function playerTotals(records: MatchRecord[]): PlayerTotals[] {
  const out = new Map<string, PlayerTotals & { darts: number; points: number }>();
  for (const r of records) {
    for (const p of r.players) {
      const t = out.get(p.id) ?? { id: p.id, name: p.name, matches: 0, wins: 0, legsWon: 0, legsLost: 0, average: 0, highestVisit: 0, maximums: 0, highestCheckout: 0, checkoutPct: null, doubleDarts: 0, checkouts: 0, bestLeg: null, darts: 0, points: 0 };
      t.matches++;
      if (r.winner === p.side) t.wins++;
      t.legsWon += r.legs[p.side];
      t.legsLost += r.legs[p.side === 0 ? 1 : 0];
      t.darts += p.darts;
      t.points += p.points;
      t.average = t.darts ? Math.round((t.points / t.darts) * 300) / 100 : 0;
      t.highestVisit = Math.max(t.highestVisit, p.highestVisit);
      t.maximums += p.maximums;
      t.highestCheckout = Math.max(t.highestCheckout, p.highestCheckout);
      t.doubleDarts += p.doubleDarts;
      t.checkouts += p.checkouts;
      t.checkoutPct = t.doubleDarts ? Math.min(100, Math.round((1000 * t.checkouts) / t.doubleDarts) / 10) : null;
      if (p.bestLeg !== null) t.bestLeg = Math.min(t.bestLeg ?? Infinity, p.bestLeg);
      out.set(p.id, t);
    }
  }
  return [...out.values()].map(({ darts: _d, points: _p, ...t }) => t).sort((a, b) => b.wins - a.wins || b.average - a.average);
}

/** Matches where the two players faced each other (partners do not count), with each one's totals in them. */
export function headToHead(records: MatchRecord[], a: string, b: string) {
  const shared = records.filter((r) => {
    const pa = r.players.find((p) => p.id === a);
    const pb = r.players.find((p) => p.id === b);
    return !!pa && !!pb && pa.side !== pb.side;
  });
  const totals = playerTotals(shared);
  return { matches: shared.length, a: totals.find((t) => t.id === a), b: totals.find((t) => t.id === b) };
}

export const TRASH_DAYS = 30;

/**
 * Housekeeping run when the admin opens the match list: what goes to the trash (old fun matches,
 * only if the admin chose a number of days) and what is removed for good (30 days in the trash).
 */
export function trashPlan<T extends { id: string; isMatch?: boolean; ranked?: boolean; trashedAt?: number; createdAt: number }>(
  items: T[],
  now: number,
  autoDays: number,
  liveId: string | null | undefined,
): { toTrash: T[]; toPurge: T[] } {
  const matches = items.filter((i) => i.isMatch && i.id !== liveId);
  return {
    toTrash: autoDays > 0 ? matches.filter((i) => !i.trashedAt && !i.ranked && now - i.createdAt > autoDays * DAY_MS) : [],
    toPurge: matches.filter((i) => !!i.trashedAt && now - i.trashedAt > TRASH_DAYS * DAY_MS),
  };
}
