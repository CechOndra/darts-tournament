/** The monster game: special attacks, and the boards that are split so that one dart chooses something. Used by boss.ts. */

export type Special = 'PIERCE' | 'TWICE' | 'POISON' | 'CURSE' | 'CRUSH' | 'MAGIC';
export const SPECIAL: Record<Special, { name: string; text: string; icon: string }> = {
  PIERCE: { name: 'Piercing', text: 'goes through shields', icon: 'piercing-sword' },
  TWICE: { name: 'Strikes twice', text: 'dodge it twice', icon: 'crossed-swords' },
  POISON: { name: 'Poison', text: 'cure it, or lose health every turn', icon: 'poison-bottle' },
  CURSE: { name: 'Curse', text: 'only 2 darts for 2 turns', icon: 'cursed-star' },
  CRUSH: { name: 'Crushing', text: 'only a shield stops it', icon: 'flanged-mace' },
  MAGIC: { name: 'Magic', text: 'only a magic shield stops it', icon: 'magic-shield' },
};
/** What any monster may come up with. Before `steps` poison and curses were attacks too. */
export const SPECIALS: Special[] = ['PIERCE', 'TWICE', 'CRUSH'];
export const OLD_SPECIALS: Special[] = ['PIERCE', 'TWICE', 'POISON', 'CURSE'];

/** The numbers around the board. */
export const AROUND = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
/** The two halves for the doors; 20 and 3 are the wall between them. */
export const RIGHT = AROUND.slice(1, 10);
export const LEFT = AROUND.slice(11);
export const CHOICE_COLOR = ['#fb923c', '#34d399', '#60a5fa', '#f472b6'] as const;

const part = (where: string, from: number, to: number) => ({ where, segments: AROUND.slice(from, to) });
/** The board in 2, 3 or 4 parts. The numbers in none of them belong to nobody. */
const PARTS = {
  2: [part('left', 11, 20), part('right', 1, 10)],
  3: [part('right', 1, 7), part('bottom', 7, 14), part('left', 14, 20)],
  4: [part('top right', 1, 6), part('bottom right', 6, 10), part('bottom left', 11, 16), part('top left', 16, 20)],
};

/** One thing to throw at. */
export interface Option { name: string; text: string; icon: string; color: string; where: string; segments: number[] }
export interface Choice { title: string; options: Option[]; nothing: number[] }
export function splitBoard(title: string, things: { name: string; text: string; icon: string }[]): Choice {
  const parts = PARTS[things.length as 2 | 3 | 4];
  const options = things.map(({ name, text, icon }, i) => ({ name, text, icon, color: CHOICE_COLOR[i]!, ...parts[i]! }));
  return { title, options, nothing: AROUND.filter((s) => !options.some((o) => o.segments.includes(s))) };
}

/** The mini game behind some "?" doors: so many points in so many visits of the whole team. */
export interface Bet { points: number; visits: number; scored: number; left: number; prize: string }
/** What a bet wins, the easy one first. */
export const PRIZE = [
  { name: 'Hearts and shields', icon: 'hearts' },
  { name: 'Treasure for everybody', icon: 'open-treasure-chest' },
  { name: 'Rare treasure for everybody', icon: 'jewel-crown' },
] as const;
/** Visits of each player for the same points, or points of each player in 3 visits; the easy one first. */
const ROUNDS = [5, 4, 3];
const POINTS = [50, 100, 150];
export function bets(rand: () => number, players: number, level: 1 | 2 | 3): { points: number; visits: number }[] {
  const points = (each: number) => Math.round((each * players * [0.75, 1, 1.25][level - 1]!) / 10) * 10;
  return rand() < 0.5 ? ROUNDS.map((r) => ({ points: points(120), visits: r * players })) : POINTS.map((p) => ({ points: points(p), visits: 3 * players }));
}
