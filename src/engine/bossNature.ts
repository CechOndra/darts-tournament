import type { Trait } from './boss.ts';
import type { Special } from './bossChoices.ts';

/** The monster game: what makes every monster different. Used by boss.ts. */

/** What a small enemy does when nobody kills it in time. */
export type Revenge = 'SPLIT' | 'LOCK' | 'BITE' | 'HEAL';
export const REVENGE: Record<Revenge, string> = {
  SPLIT: 'becomes two',
  LOCK: 'locks three numbers',
  BITE: 'bites everybody',
  HEAL: 'heals the monster',
};
/** A small enemy on a number of the board. Every dart there is a hit, a double two and a triple three. */
export interface Minion { name: string; icon: string; segment: number; hp: number; max: number; /** Turns until its revenge. */ left: number; revenge: Revenge }
/** LOCK: the first dart only breaks the lock. FIRE: burns whoever hits it, and spreads. */
export interface Ground { segment: number; kind: 'LOCK' | 'FIRE' }
/** A great attack that builds up: so much damage in time stops it, else it hits everybody and nobody can dodge. */
export interface Charge { name: string; left: number; of: number; need: number; dealt: number; damage: number }

export interface Nature {
  /** What to know about it, in one sentence. */
  text: string;
  trait?: Trait;
  special: Special;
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
}

export const NATURE: Record<string, Nature> = {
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
