import type { FfaConfig, FfaView } from './ffa.ts';

/** One player, over every finished point so far. */
export interface TennisPlayerStats {
  points: number;
  /** Points this player served, and how those ended. */
  served: number;
  servedWon: number;
  aces: number;
  faults: number;
  /** Games won against the serve. */
  breaks: number;
  darts: number;
  hits: number;
}
/** `returns`: how often the ball came back, over all points of the game. The serve is no return. */
export interface TennisGameStats { set: number; points: number; returns: number }
export interface TennisStats {
  players: TennisPlayerStats[];
  /** The last one may still be going on. Games without a finished point are left out. */
  games: TennisGameStats[];
  /** The ball that came back most often, and who won it. */
  longest: { returns: number; winner: number } | null;
}

/** Everything comes from the visits, so older games have statistics too. Points being played do not count yet. */
export function tennisStats(config: FfaConfig, view: FfaView): TennisStats {
  const players: TennisPlayerStats[] = config.names.map(() => ({ points: 0, served: 0, servedWon: 0, aces: 0, faults: 0, breaks: 0, darts: 0, hits: 0 }));
  const games: TennisGameStats[] = [];
  let longest: TennisStats['longest'] = null;
  let set = 0;
  let won = config.names.map(() => 0);
  view.legs.forEach((visits, leg) => {
    const server = leg % players.length;
    const game: TennisGameStats = { set, points: 0, returns: 0 };
    let hits = 0;
    for (const v of visits) {
      if (!v.complete) continue;
      const me = players[v.player]!;
      me.darts += v.darts.length;
      if (v.tennis === 'HIT') {
        me.hits++;
        hits++;
        continue;
      }
      const winner = 1 - v.player;
      const returns = Math.max(0, hits - 1);
      hits = 0;
      players[winner]!.points++;
      players[server]!.served++;
      if (winner === server) players[server]!.servedWon++;
      if (v.tennis === 'ACE') players[server]!.aces++;
      if (v.tennis === 'FAULT') players[server]!.faults++;
      game.points++;
      game.returns += returns;
      if (returns > (longest?.returns ?? 0)) longest = { returns, winner };
    }
    if (game.points) games.push(game);
    const w = view.legWinners[leg];
    if (w === undefined) return;
    if (w !== server) players[w]!.breaks++;
    if (++won[w]! >= config.legsToWin) {
      set++;
      won = won.map(() => 0);
    }
  });
  return { players, games, longest };
}

/** How often the ball came back in a point, on average: of one game, of a set, or of all. */
export const averageReturns = (games: TennisGameStats[]): number => games.reduce((sum, g) => sum + g.returns, 0) / (games.reduce((sum, g) => sum + g.points, 0) || 1);
