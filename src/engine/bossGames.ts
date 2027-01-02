import { AROUND, LEFT, RIGHT } from './bossChoices.ts';

/** The monster game: the mini games of the games room. Used by boss.ts. */
export type GameId = 'BET' | 'LOCK' | 'RATS' | 'LUCK' | 'CUPS';
export const GAME: Record<GameId, { name: string; icon: string; text: string }> = {
  BET: { name: 'A bet', icon: 'podium', text: 'Score the points in time, or get nothing' },
  LOCK: { name: 'The old lock', icon: 'lockpicks', text: 'One turn each. Hit one number after the other to open it' },
  RATS: { name: 'Rat hunt', icon: 'rat', text: 'Hit them all. After every turn they run to other numbers' },
  LUCK: { name: 'Double or nothing', icon: 'coins', text: 'Every hit makes the prize better. Miss, and it is all gone' },
  CUPS: { name: 'Four cups', icon: 'jeweled-chalice', text: 'Everybody drinks one. Three are good, one is poison' },
};
export const GAMES = Object.keys(GAME) as GameId[];

/** Numbers that do something in a mini game. `each`: every number is a thing of its own. */
export interface Target { segments: number[]; icon: string; color: string; label: string; text: string; each?: true }
/** A mini game being played: `done` of `need` hits, and the visits the team has left. */
export interface Play { id: GameId; done: number; need: number; left: number; targets: Target[] }

/** Numbers next to each other, somewhere on the board and not on the last ones. */
const spot = (rand: () => number, size: number, not: readonly number[] = []): number[] => {
  const runs = AROUND.map((_, i) => Array.from({ length: size }, (_x, k) => AROUND[(i + k) % 20]!)).filter((run) => !run.some((s) => not.includes(s)));
  return runs[Math.floor(rand() * runs.length)]!;
};
const scatter = (rand: () => number, many: number): number[] => {
  const free = [...AROUND];
  return Array.from({ length: many }, () => free.splice(Math.floor(rand() * free.length), 1)[0]!);
};
const pin = (segments: number[], left: number): Target[] => [{ segments, icon: 'lockpicks', color: '#facc15', label: 'The next pin', text: left > 1 ? `${left} pins to go` : 'The last one: then it is open' }];
const rats = (segments: number[]): Target[] => [{ segments, icon: 'rat', color: '#fb923c', label: `${segments.length} rat${segments.length > 1 ? 's' : ''}`, text: 'One dart each', each: true }];
/** How many numbers win the next round of double or nothing: fewer every time. */
const LUCKY = { 1: [7, 5, 3], 2: [5, 3, 2], 3: [4, 2, 1] };
const luck = (level: 1 | 2 | 3, done: number, prizes: readonly string[]): Target[] => {
  const size = LUCKY[level][done]!;
  const from = Math.floor((RIGHT.length - size) / 2);
  return [
    { segments: RIGHT.slice(from, from + size), icon: 'coins', color: '#facc15', label: done ? 'Go on' : 'Start', text: `You play for: ${prizes[done]!.toLowerCase()}` },
    ...(done ? [{ segments: LEFT, icon: 'open-treasure-chest', color: '#34d399', label: 'Stop here', text: `You take: ${prizes[done - 1]!.toLowerCase()}` }] : []),
  ];
};

export function startGame(rand: () => number, id: GameId, players: number, level: 1 | 2 | 3, prizes: readonly string[]): Play {
  const left = 2 * players;
  if (id === 'RATS') {
    const many = Math.min(12, Math.round(players * [2, 2.5, 3][level - 1]!));
    return { id, done: 0, need: many, left, targets: rats(scatter(rand, many)) };
  }
  if (id === 'LUCK') return { id, done: 0, need: 3, left, targets: luck(level, 0, prizes) };
  // One visit each: half of the darts have to hit.
  const need = Math.round(1.5 * players);
  return { id, done: 0, need, left: players, targets: pin(spot(rand, 4 - level), need) };
}

/** One dart. `end`: the game is over, won or lost; the prize then depends on `done`. */
export function playDart(play: Play, seg: number, rand: () => number, level: 1 | 2 | 3, prizes: readonly string[]): { play: Play; hit: boolean; end?: 'WON' | 'LOST' } {
  const [aim, stop] = play.targets;
  const hit = aim!.segments.includes(seg);
  if (!hit) {
    if (play.id !== 'LUCK') return { play, hit };
    return stop?.segments.includes(seg) ? { play, hit, end: 'WON' } : { play: { ...play, done: 0 }, hit, end: 'LOST' };
  }
  const done = play.done + 1;
  if (done === play.need) return { play: { ...play, done, targets: [] }, hit, end: 'WON' };
  const targets = play.id === 'RATS' ? rats(aim!.segments.filter((s) => s !== seg)) : play.id === 'LUCK' ? luck(level, done, prizes) : pin(spot(rand, aim!.segments.length, aim!.segments), play.need - done);
  return { play: { ...play, done, targets }, hit };
}

/** Before every turn: the time that is left, and the rats run. */
export const nextTurn = (play: Play, left: number, rand: () => number): Play => ({ ...play, left, ...(play.id === 'RATS' && { targets: rats(scatter(rand, play.need - play.done)) }) });
