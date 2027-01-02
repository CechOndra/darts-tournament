import { AROUND } from './bossChoices.ts';
import type { Nature } from './bossNature.ts';

/** The monster game: where on its health bar each monster gets angry and what it does then, and monsters in parts. Used by boss.ts. */

/** A head of the hydra, or one of two slimes: its own health, and the numbers that hit it. */
export interface Part { name: string; hits: 'ODD' | 'EVEN' | 'ALL' | 'LEFT' | 'RIGHT'; hp: number; max: number; /** Dead: it grows back after so many turns. */ back?: number }
export const PART_LABEL: Record<Part['hits'], string> = { ODD: 'Odd', EVEN: 'Even', ALL: 'All ½', LEFT: 'Left', RIGHT: 'Right' };
/** How much of a dart a part takes. The bull hits every part. */
export function reaches({ hits }: Part, segment: number): number {
  if (segment > 20) return 1;
  const right = AROUND.indexOf(segment) < 10;
  return { ODD: segment % 2, EVEN: 1 - (segment % 2), ALL: 0.5, LEFT: Number(!right), RIGHT: Number(right) }[hits];
}
export const HEADS = [['Left head', 'ODD'], ['Middle head', 'ALL'], ['Right head', 'EVEN']] as const;
export const HALVES = [['Left slime', 'LEFT'], ['Right slime', 'RIGHT']] as const;
/** Out of reach of a flying dragon: the numbers below. */
export const LOW = AROUND.slice(6, 15);

/** Where a monster is that only some numbers hit. Nothing when they are not together, or all the odd or even ones. */
export function spot(slips: readonly number[]): { where: string; text: string; segments?: number[] } | undefined {
  const on = AROUND.filter((s) => !slips.includes(s));
  if (!on.length || on.length === 20) return undefined;
  for (const odd of [0, 1]) if (on.every((s) => s % 2 === odd)) return { where: odd ? 'odd' : 'even', text: 'Only these numbers hit it now' };
  const from = AROUND.findIndex((s, i) => on.includes(s) && !on.includes(AROUND[(i + 19) % 20]!));
  const segments = on.map((_, i) => AROUND[(from + i) % 20]!);
  return { where: segments.length > 10 ? 'top' : segments.includes(20) ? 'right' : 'left', text: 'Only darts on this half hit it', segments };
}

/** One line on the health bar. */
export interface Mood {
  /** The part of its health that is left then. */
  at: number;
  does?: 'CALL' | 'GRAB' | 'FLEE' | 'CHESTS' | 'SWALLOW' | 'SPLIT' | 'WEBS' | 'VENOM' | 'SHED' | 'VANISH' | 'BOULDERS' | 'CHARGE' | 'SOAR' | 'FIRE' | 'INK' | 'CANDLES' | 'HEX';
  big: string;
  /** "At 120 it ..." */
  next: string;
  /** What to know about it from now on. */
  now?: string;
  /** From now on it strikes every turn, and harder. */
  rage?: true;
  /** It strikes at once. */
  strikes?: true;
  /** What is different for the rest of the fight. */
  nature?: Partial<Nature>;
}
/** `now` is true only until these are over. */
export const PASSING: Mood['does'][] = ['SOAR', 'INK', 'CANDLES'];

/** On top of NATURE. */
export const MOODS: Record<string, Partial<Nature>> = {
  bat: {
    brood: { name: 'Little bat', icon: 'bat', revenge: 'BITE', many: 2 },
    lines: [
      { at: 0.65, does: 'CALL', big: 'Little bats', next: 'calls two little bats' },
      { at: 0.3, big: 'Faster', next: 'changes sides after every dart', now: 'It changes sides after every dart', rage: true, nature: { swift: true, tricks: undefined } },
    ],
  },
  goblin: {
    lines: [
      { at: 0.75, does: 'GRAB', big: 'Grabs it all', next: 'grabs what lies on the board' },
      { at: 0.45, does: 'FLEE', big: 'It runs', next: 'runs away with the loot', now: 'It runs away. Kill it in time, or everything it stole is lost', nature: { tricks: undefined } },
    ],
  },
  mimic: {
    lines: [
      { at: 0.7, does: 'CHESTS', big: 'More chests', next: 'spits out three chests' },
      { at: 0.35, does: 'SWALLOW', big: 'Swallows it all', next: 'swallows everything on the board, and heals', rage: true },
    ],
  },
  slime: { lines: [{ at: 0.5, does: 'SPLIT', big: 'Two slimes', next: 'splits in two', now: 'Two slimes, one on each half of the board. Kill both', rage: true, nature: { tricks: undefined } }] },
  spider: {
    brood: { name: 'Egg sac', icon: 'nest-eggs', revenge: 'HATCH', many: 2 },
    lines: [
      { at: 0.7, does: 'CALL', big: 'Eggs', next: 'lays two egg sacs' },
      { at: 0.35, does: 'WEBS', big: 'Webs', next: 'spins a web every turn', now: 'It spins a new web every turn', rage: true, nature: { busy: true } },
    ],
  },
  snake: {
    lines: [
      { at: 0.6, does: 'VENOM', big: 'Poison cloud', next: 'poisons everybody' },
      { at: 0.25, does: 'SHED', big: 'New skin', next: 'sheds its skin, and heals', rage: true },
    ],
  },
  ghost: { lines: [{ at: 0.55, does: 'VANISH', big: 'Vanishes', next: 'is gone every second turn', now: 'Every second turn it is gone, and nothing hits it. It curses you too', rage: true, nature: { often: 2 } }] },
  ogre: {
    text: 'Only a shield stops its club. After a strike it is out of breath: double damage', tires: true, frail: 1.2,
    lines: [{ at: 0.4, big: 'Furious', next: 'never gets tired again, and strikes at once', now: 'Now it never gets tired. Only a shield stops its club', rage: true, strikes: true, nature: { tires: undefined } }],
  },
  golem: {
    lines: [
      { at: 0.75, does: 'BOULDERS', big: 'Boulders', next: 'locks four numbers with boulders' },
      { at: 0.4, big: 'Its skin breaks', next: 'loses its stone skin, and strikes at once', now: 'Its stone skin is broken: every dart counts', rage: true, strikes: true, nature: { skin: undefined, special: 'TWICE' } },
    ],
  },
  minotaur: {
    text: 'It runs again and again. Stop it in time, and it falls: double damage', falls: true, frail: 1.2,
    lines: [{ at: 0.5, does: 'CHARGE', big: 'Stampede', next: 'starts a stampede at once', rage: true }],
  },
  werewolf: {
    brood: { name: 'Wolf', icon: 'wolf-head', revenge: 'BITE', many: 2 },
    lines: [
      { at: 0.65, does: 'CALL', big: 'It howls', next: 'calls two wolves' },
      { at: 0.3, big: 'Bloodlust', next: 'strikes at once, and often twice', rage: true, strikes: true, nature: { special: 'TWICE' } },
    ],
  },
  dragon: {
    frail: 1.1,
    lines: [
      { at: 0.75, does: 'FIRE', big: 'Fire', next: 'sets five numbers on fire' },
      { at: 0.5, does: 'SOAR', big: 'It takes off', next: 'takes off, out of reach of the numbers below', now: 'It is in the air: only the top half of the board reaches it' },
      { at: 0.25, does: 'CHARGE', big: 'Sea of fire', next: 'starts the sea of fire at once', rage: true },
    ],
  },
  hydra: { text: 'Three heads, and a dead one grows back weaker. All of them have to be dead at once', heads: true, tricks: ['POISON'], brood: undefined, lines: [] },
  kraken: {
    frail: 1.1,
    lines: [
      { at: 0.75, does: 'INK', big: 'Ink', next: 'hides the board with ink', now: 'Its ink hides what lies on the board' },
      { at: 0.5, does: 'CALL', big: 'Tentacles', next: 'reaches up with two tentacles' },
      { at: 0.25, does: 'CHARGE', big: 'Whirlpool', next: 'starts the giant whirlpool at once', rage: true },
    ],
  },
  demon: {
    frail: 0.75, tricks: ['CURSE'],
    lines: [
      { at: 0.75, does: 'CANDLES', big: 'Black candles', next: 'lights candles that protect it', now: 'Black candles protect it: put them all out' },
      { at: 0.5, does: 'CALL', big: 'Imps', next: 'calls two imps' },
      { at: 0.25, does: 'HEX', big: 'The last curse', next: 'curses everybody', rage: true },
    ],
  },
};
/** The first dead head of a hydra. */
export const HEAD_RAGE: Mood = { at: 0, big: 'The others strike', next: '', rage: true, strikes: true };
/** As small enemies that do nothing but burn: until the last one is out, nothing hurts the demon. */
export const CANDLE = { name: 'Black candle', icon: 'candles', revenge: 'HEAL', many: 0, ward: true } as const;

/** What a monster does, in words for the setup page. */
export const moodText = (id: string): string => (id === 'hydra' ? ' Odd numbers hit one head, even numbers another, and all numbers the third, for half the damage.' : (MOODS[id]?.lines ?? []).map((m) => ` At ${Math.round(100 * m.at)}% it ${m.next}.`).join(''));
