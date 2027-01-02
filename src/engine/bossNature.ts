import type { Trait } from './boss.ts';
import type { Special } from './bossChoices.ts';
import type { Mood } from './bossMoods.ts';
import type { RingAim } from './bossRings.ts';

/** The monster game: what makes every monster different. Used by boss.ts. */

/** What a small enemy does when nobody kills it in time. */
export type Revenge = 'SPLIT' | 'LOCK' | 'BITE' | 'HEAL' | 'HATCH';
export const REVENGE: Record<Revenge, string> = {
  SPLIT: 'becomes two',
  LOCK: 'locks three numbers',
  BITE: 'bites everybody',
  HEAL: 'heals the monster',
  HATCH: 'hatches, and spiders bite everybody',
};
/** A small enemy on a number of the board. Every dart there is a hit, a double two and a triple three. */
export interface Minion { name: string; icon: string; segment: number; hp: number; max: number; /** Turns until its revenge. */ left: number; revenge: Revenge; /** As long as it lives, nothing else hurts the monster. */ ward?: boolean }
/** LOCK: the first dart only breaks the lock. FIRE: burns whoever hits it, and spreads. */
export interface Ground { segment: number; kind: 'LOCK' | 'FIRE' }
/** A great attack that builds up: so much damage in time stops it, else it hits everybody and nobody can dodge. */
export interface Charge { name: string; left: number; of: number; need: number; dealt: number; damage: number; /** No attack: then the monster is gone, with its loot. */ flees?: true }

/**
 * What a monster does without a warning, before a turn or in the middle of it. Nobody can dodge these.
 * FLY: to the other half of the board. STEAL: something off the board. WEB, FIRE: on the numbers you need.
 * POISON, CURSE: on the thrower. CALL: a small enemy. LEAP: one more attack.
 */
export type Trick = 'FLY' | 'STEAL' | 'WEB' | 'FIRE' | 'POISON' | 'CURSE' | 'CALL' | 'LEAP';

export interface Nature {
  /** What to know about it, in one sentence. */
  text: string;
  trait?: Trait;
  special?: Special;
  /** Every attack is its special one. */
  sure?: true;
  tricks?: Trick[];
  /** Darts that do nothing to it. SIDE: on the half of the board where it is not. GONE: all of them, every third turn. */
  slips?: 'SIDE' | 'GONE';
  /** The first dart of every turn bounces off. */
  skin?: true;
  /** Less health (or more), because many darts do nothing to it. */
  frail?: number;
  /** The small enemies it calls, and how many at once. */
  brood?: { name: string; icon: string; revenge: Revenge; many: number };
  /** Numbers it locks or sets on fire, every round. */
  ground?: Ground['kind'];
  /** The great attack, and how often it starts one (per round). */
  charge?: { name: string; chance: number };
  /** Everything on the board moves after every turn. */
  restless?: true;
  /** More chests, and half of them bite. */
  fake?: true;
  /** Strikes seldom, but always hard. */
  slow?: true;
  /** One more damage every third round. */
  grows?: true;
  /** With `moods`: where it gets angry, the first line first. The rest is what makes some of them special. */
  lines?: Mood[];
  /** Three heads, each with its own health. */
  heads?: true;
  /** After a strike it is out of breath for a turn: double damage. */
  tires?: true;
  /** When its great attack is stopped it falls: double damage. */
  falls?: true;
  /** Changes sides after every dart. */
  swift?: true;
  /** A trick every turn. */
  busy?: true;
  /** Gone every so many turns (3). */
  often?: number;
  /** An attack that looks how far the first dart is from something (bossRings.ts). */
  rings?: { name: string; at: RingAim };
}

export const NATURE: Record<string, Nature> = {
  bat: { text: 'It flies from side to side: darts on the other half of the board miss it', slips: 'SIDE', frail: 0.75, tricks: ['FLY'] },
  goblin: { text: 'It steals things off the board, and yours too. Kill it to get them all', trait: 'THIEF', tricks: ['STEAL'] },
  mimic: { text: 'So many chests, and half of them bite', fake: true },
  slime: { text: 'It calls little slimes. Kill them fast, or each becomes two', tricks: ['CALL'], brood: { name: 'Little slime', icon: 'slime', revenge: 'SPLIT', many: 2 } },
  spider: { text: 'Its webs lock the numbers you need: the first dart only tears the web', tricks: ['WEB'] },
  snake: { text: 'Nobody can dodge its poison. Find the cure at once', tricks: ['POISON'] },
  ghost: { text: 'Every third turn it is gone, and nothing hits it. It curses you too', slips: 'GONE', frail: 0.75, tricks: ['CURSE'] },
  ogre: { text: 'Nobody can dodge its club: only a shield stops it', special: 'CRUSH', sure: true, slow: true },
  golem: { text: 'The first dart of every turn bounces off its stone skin', special: 'CRUSH', skin: true, frail: 0.85 },
  minotaur: { text: 'It always gets ready for the next stampede: stop it in time', special: 'TWICE', charge: { name: 'Wild stampede', chance: 0.9 }, rings: { name: 'Labyrinth', at: 'TRIPLE' } },
  werewolf: { text: 'It leaps at you in the middle of your turn, and every bite heals it', trait: 'DRAIN', tricks: ['LEAP'], rings: { name: 'Full moon', at: 'BULL' } },
  dragon: { text: 'It sets the board on fire, and its bite goes through shields', special: 'PIERCE', tricks: ['FIRE'], charge: { name: 'Sea of fire', chance: 0.5 }, rings: { name: 'Ring of fire', at: 'TRIPLE' } },
  hydra: { text: 'Its small heads heal it, and nobody can dodge its poison', tricks: ['CALL', 'POISON'], brood: { name: 'Hydra head', icon: 'snake', revenge: 'HEAL', many: 2 }, charge: { name: 'Deadly fog', chance: 0.25 }, rings: { name: 'Circle of snakes', at: 'DOUBLE' } },
  kraken: { text: 'It grabs the numbers you need, and its tentacles lock even more', special: 'TWICE', tricks: ['WEB', 'CALL'], brood: { name: 'Tentacle', icon: 'tentacle-strike', revenge: 'LOCK', many: 2 }, charge: { name: 'Giant whirlpool', chance: 0.35 }, rings: { name: 'Eye of the storm', at: 'BULL' } },
  demon: { text: 'It curses you, and its imps bite everybody', tricks: ['CURSE', 'CALL'], brood: { name: 'Imp', icon: 'imp', revenge: 'BITE', many: 2 }, charge: { name: 'End of the world', chance: 0.4 }, rings: { name: 'Evil eye', at: 'BULL' } },
};

/** The same in games from before `steps`. */
export const OLD_NATURE: Record<string, Nature> = {
  slime: { text: 'Its little slimes split in two if you let them live', special: 'POISON', brood: { name: 'Little slime', icon: 'slime', revenge: 'SPLIT', many: 1 } },
  bat: { text: 'It never sits still: everything on the board moves after every turn', trait: 'DRAIN', special: 'TWICE', restless: true },
  goblin: { text: 'It steals your items. Kill it to get them back', trait: 'THIEF', special: 'PIERCE' },
  spider: { text: 'Its webs lock numbers: the first dart only tears the web', special: 'POISON', ground: 'LOCK' },
  ghost: { text: 'The numbers 1 to 9 go right through it', trait: 'MIST', special: 'CURSE' },
  mimic: { text: 'So many chests, and half of them bite', special: 'TWICE', fake: true },
  ogre: { text: 'Slow, but every attack is a heavy one', special: 'PIERCE', slow: true, charge: { name: 'Ground slam', chance: 0.35 } },
  werewolf: { text: 'Hungry: it gets stronger every third round', trait: 'DRAIN', special: 'TWICE', grows: true },
  golem: { text: 'Singles do half damage, and its boulders lock the board', trait: 'ARMOR', special: 'PIERCE', brood: { name: 'Boulder', icon: 'rock', revenge: 'LOCK', many: 1 } },
  minotaur: { text: 'It always gets ready for the next stampede: stop it in time', special: 'TWICE', charge: { name: 'Wild stampede', chance: 0.9 } },
  dragon: { text: 'It sets numbers on fire, and the fire spreads', special: 'PIERCE', ground: 'FIRE', charge: { name: 'Sea of fire', chance: 0.5 } },
  hydra: { text: 'It heals as long as its small heads live', special: 'POISON', brood: { name: 'Hydra head', icon: 'snake', revenge: 'HEAL', many: 2 }, charge: { name: 'Deadly fog', chance: 0.25 } },
  kraken: { text: 'Its tentacles grab the board and lock it', special: 'TWICE', brood: { name: 'Tentacle', icon: 'tentacle-strike', revenge: 'LOCK', many: 2 }, charge: { name: 'Giant whirlpool', chance: 0.35 } },
  demon: { text: 'It calls imps that bite everybody', special: 'CURSE', brood: { name: 'Imp', icon: 'imp', revenge: 'BITE', many: 2 }, charge: { name: 'End of the world', chance: 0.4 } },
};
