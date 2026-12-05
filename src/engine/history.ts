/** History across one-off matches: players are recognised by their library id, never by name. */
import { isOneOff } from './oneOff.ts';
import { matchTeams } from './standings.ts';
import type { TournamentState } from './state.ts';
import { collectStats } from './stats.ts';

export interface PlayerLine {
  id: string;
  name: string;
  side: 0 | 1;
  darts: number;
  points: number;
  highestVisit: number;
  maximums: number;
  highestCheckout: number;
}

/** What is kept of one finished match (small enough to cache on the admin device). */
export interface MatchRecord {
  id: string;
  name: string;
  at: number;
  ranked: boolean;
  power: boolean;
  startingScore: number;
  legs: [number, number];
  winner: 0 | 1;
  players: PlayerLine[];
}

export function summarizeMatch(state: TournamentState): MatchRecord | null {
  const match = state.matches[0];
  if (!isOneOff(state) || !match || match.status !== 'COMPLETED') return null;
  const teams = matchTeams(state, match);
  const { visits } = collectStats(state);
  const players = [teams.home, teams.away].flatMap((teamId, side) =>
    (state.teams.find((t) => t.id === teamId)?.playerIds ?? []).map((pid): PlayerLine => {
      const mine = visits.filter((v) => v.playerId === pid);
      const p = state.players[pid]!;
      return {
        id: p.libraryId ?? `${state.meta!.id}:${pid}`,
        name: p.name,
        side: side as 0 | 1,
        darts: mine.reduce((n, v) => n + v.darts.length, 0),
        points: mine.reduce((n, v) => n + v.scored, 0),
        highestVisit: mine.reduce((n, v) => Math.max(n, v.scored), 0),
        maximums: mine.filter((v) => v.scored === 180).length,
        highestCheckout: mine.reduce((n, v) => (v.checkout ? Math.max(n, v.scoreBefore) : n), 0),
      };
    }),
  );
  return {
    id: state.meta!.id,
    name: state.meta!.name,
    at: state.meta!.createdAt,
    ranked: !!state.meta!.ranked,
    power: state.settings.cards.mode !== 'OFF',
    startingScore: match.rules?.startingScore ?? state.settings.rules.startingScore,
    legs: [match.legsWon.home, match.legsWon.away],
    winner: match.winnerTeamId === teams.home ? 0 : 1,
    players,
  };
}

export interface HistoryFilter {
  /** 0 = all time. */
  days: number;
  type: 'RANKED' | 'FUN' | 'ALL';
  /** Normal and power games are never mixed. */
  power: boolean;
}

const DAY_MS = 86_400_000;

export const filterRecords = (records: MatchRecord[], f: HistoryFilter, now: number): MatchRecord[] =>
  records
    .filter((r) => r.power === f.power && (f.type === 'ALL' || r.ranked === (f.type === 'RANKED')) && (!f.days || now - r.at <= f.days * DAY_MS))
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
}

/** One line per player over the given records (newest first, so the newest name wins). */
export function playerTotals(records: MatchRecord[]): PlayerTotals[] {
  const out = new Map<string, PlayerTotals & { darts: number; points: number }>();
  for (const r of records) {
    for (const p of r.players) {
      const t = out.get(p.id) ?? { id: p.id, name: p.name, matches: 0, wins: 0, legsWon: 0, legsLost: 0, average: 0, highestVisit: 0, maximums: 0, highestCheckout: 0, darts: 0, points: 0 };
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
