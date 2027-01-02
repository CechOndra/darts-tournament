import { ARM, armFactor, ARMS, SLOTS, type Arm } from './arms.ts';
import { AROUND, bets, LEFT, OLD_SPECIALS, PRIZE, RIGHT, SPECIALS, splitBoard, type Bet, type Choice, type Special } from './bossChoices.ts';
import { GAME, GAMES, nextTurn, playDart, startGame, type GameId, type Play } from './bossGames.ts';
import { CANDLE, HALVES, HEAD_RAGE, HEADS, LOW, MOODS, PASSING, reaches, spot, type Mood, type Part } from './bossMoods.ts';
import { bandAt, RING_AIM, ringAttack, type RingAttack } from './bossRings.ts';
import { NATURE, OLD_NATURE, REVENGE, type Charge, type Ground, type Minion, type Nature, type Trick } from './bossNature.ts';
import { seededRandom } from './cardPool.ts';
import type { FfaConfig, FfaDart, FfaPlayerStats, FfaView, FfaVisit } from './ffa.ts';
import { GEAR_ICON, hearts, ITEM, itemAims, pickOne, placeItems, WEAPON_NAME, WEAPONS, type BoardItem, type ColouredAim, type FxEvent, type Gear, type ItemKind, type Weapon } from './ffaFx.ts';
import { EPIC_CHANCE, EPICS, OLD_EPICS, OLD_RARES, RARE_CHANCE, RARES, RELIC, type Relic } from './relics.ts';
import { dartPoints } from './scoring.ts';

/**
 * The monster game: everybody together against a monster, or through a dungeon full of them.
 * Every point is damage, the weak spot counts three times. Before a turn the monster may aim at the thrower (or at all):
 * one dart in the blue numbers dodges it. Chests give weapons, hearts heal whoever needs it most, shields block.
 * Out of hearts is out of the fight until a heart or the next room; the team loses when everybody is down.
 * Chests can also hold rare items (relics.ts) that work for the rest of the run.
 * With `rings` set ("wild" below) there is more to fear: special attacks, poison, curses, numbers that are good or bad,
 * combos, small enemies and fire on the board, great attacks that build up, weapons to choose before every fight (arms.ts),
 * monsters that each play differently (bossNature.ts), and rooms where one dart chooses from a split board (bossChoices.ts).
 * With `steps` set ("tricky" below) every monster has a trick that comes without a warning, an angry one also strikes in the
 * middle of a turn, shields stop whole attacks, locks may lie on the numbers you need, and there are mini games (bossGames.ts).
 * With `moods` set ("moody" below) every monster has its own lines on the health bar where it gets angry, and does its own things then
 * (bossMoods.ts); some have parts with their own health.
 * With `magic` set there are attacks that only a magic shield stops. With `circles` set, and AutoDarts telling where the darts land,
 * some monsters look how close the first dart is to the bull or to a ring (bossRings.ts).
 */
export interface BossRules {
  dungeon: boolean;
  /** 1 easy, 2 normal, 3 hard: how often and how hard it strikes, and how small the numbers to dodge are. */
  level: 1 | 2 | 3;
  /** Hearts per player, or health points with `hp`. */
  lives: number;
  /** 1 short, 2 normal, 3 long: the health of a single monster. */
  length: 1 | 2 | 3;
  /**
   * Floors of the dungeon, each with its own boss. Missing = a game from before floors, rare items and traits:
   * it plays on by its old rules, where `length` is the rooms of the dungeon.
   */
  floors?: 1 | 2 | 3 | 4;
  /** Which big monster (missing = any). */
  monster?: string;
  /**
   * How many numbers want a double or a triple: none, one or two every round.
   * Missing = a game from before special attacks, curses and choices: it plays on by its old rules.
   */
  rings?: 0 | 1 | 2;
  /** Health points instead of hearts: attacks take more or less, and shields hold only so much. */
  hp?: boolean;
  /**
   * New things come one after the other, fight by fight (off: all of them from the start).
   * Missing = a game from before tricks and mini games: it plays on by its old rules.
   */
  steps?: boolean;
  /** Every monster gets angry in its own way. Missing = a game from before: all of them at half health. */
  moods?: boolean;
  /** A double dodges twice and a triple three times; what is left over is kept. Missing = a game from before: always once. */
  spares?: boolean;
  /** Attacks that only a magic shield stops, and magic shields from the second fight on. Missing = a game from before. */
  magic?: boolean;
  /** Attacks by the distance from the bull or a ring. They only come while the darts have a position (AutoDarts). Missing = none. */
  circles?: boolean;
}

/** What a dungeon brings in, in this order. Dodging, shields, weak spots, hearts and some chests are there from the start. */
const STEPS = ['MYSTERY', 'RUNE', 'SPECIAL', 'COMBO', 'MAGIC', 'CHARGE', 'ALARM', 'RINGS'] as const;
export type Step = (typeof STEPS)[number];
/** The same in games from before `magic`. */
const OLD_STEPS: readonly Step[] = ['MYSTERY', 'SPECIAL', 'COMBO', 'CHARGE', 'ALARM', 'RINGS', 'RUNE'];
/** A floor has three fights. With three or four floors, the first one has only the basics. */
const FIGHTS = 3;
const stepAt = (s: Step, floors: number, order: readonly Step[]): number => {
  const from = floors > 2 ? FIGHTS : 1;
  return from + Math.floor((order.indexOf(s) * (FIGHTS * floors - from)) / order.length);
};

export type Trait = 'ARMOR' | 'MIST' | 'DRAIN' | 'REGEN' | 'THIEF' | 'FURY' | 'SWARM';
export const TRAIT: Record<Trait, { name: string; text: string }> = {
  ARMOR: { name: 'Armored', text: 'singles do half damage' },
  MIST: { name: 'Misty', text: '1 to 9 go right through it' },
  DRAIN: { name: 'Bloodthirsty', text: 'it heals when it hurts you' },
  REGEN: { name: 'Grows back', text: 'it heals a little every round' },
  THIEF: { name: 'Thief', text: 'its hits take your weapon' },
  FURY: { name: 'Furious', text: 'it often takes two hearts' },
  SWARM: { name: 'Wild', text: 'it often hits everybody' },
};
export interface Monster { id: string; name: string; icon: string; color: string; /** A strike at one player, at everybody, and a heavy one. */ moves: [string, string, string]; trait?: Trait; special?: Special; /** What makes it different. */ story?: string }
const SMALL: Monster[] = [
  { id: 'slime', name: 'Slime', icon: 'slime', color: '#4ade80', moves: ['Slime spit', 'Slime rain', 'Body slam'], trait: 'REGEN' },
  { id: 'bat', name: 'Giant bat', icon: 'bat', color: '#c084fc', moves: ['Bite', 'Screech', 'Dive'], trait: 'DRAIN' },
  { id: 'goblin', name: 'Goblin', icon: 'goblin-head', color: '#a3e635', moves: ['Dagger', 'Smoke bomb', 'Backstab'], trait: 'THIEF' },
  { id: 'spider', name: 'Spider', icon: 'spider-face', color: '#fb7185', moves: ['Venom', 'Web storm', 'Pounce'], trait: 'SWARM' },
  { id: 'ghost', name: 'Ghost', icon: 'spectre', color: '#93c5fd', moves: ['Cold touch', 'Wail', 'Possession'], trait: 'MIST' },
  { id: 'mimic', name: 'Mimic', icon: 'mimic-chest', color: '#fbbf24', moves: ['Snap', 'Coin storm', 'Swallow'], trait: 'ARMOR' },
];
const BIG: Monster[] = [
  { id: 'ogre', name: 'Ogre', icon: 'ogre', color: '#84cc16', moves: ['Club', 'Ground shake', 'Body slam'], trait: 'FURY' },
  { id: 'werewolf', name: 'Werewolf', icon: 'werewolf', color: '#a8a29e', moves: ['Claws', 'Howl', 'Leap'], trait: 'DRAIN' },
  { id: 'golem', name: 'Rock golem', icon: 'rock-golem', color: '#d6a77a', moves: ['Stone fist', 'Earthquake', 'Boulder'], trait: 'ARMOR' },
  { id: 'minotaur', name: 'Minotaur', icon: 'minotaur', color: '#f97316', moves: ['Horns', 'Stampede', 'Axe'], trait: 'SWARM' },
];
const SNAKE: Monster = { id: 'snake', name: 'Giant snake', icon: 'cobra', color: '#a3e635', moves: ['Fangs', 'Tail whip', 'Choke'] };
export const MONSTERS = [...SMALL, SNAKE, ...BIG];
/** With `steps`: the simple ones first. */
const TIERS = [['bat', 'goblin', 'mimic'], ['slime', 'spider', 'snake', 'ghost'], ['ogre', 'golem', 'minotaur', 'werewolf']].map((ids) => MONSTERS.filter((m) => ids.includes(m.id)));
export const BOSSES: Monster[] = [
  { id: 'dragon', name: 'Dragon', icon: 'spiked-dragon-head', color: '#ef4444', moves: ['Tail swipe', 'Fire breath', 'Bite'], trait: 'FURY' },
  { id: 'hydra', name: 'Hydra', icon: 'hydra', color: '#22c55e', moves: ['Snap', 'Poison cloud', 'Three heads'], trait: 'REGEN' },
  { id: 'kraken', name: 'Kraken', icon: 'giant-squid', color: '#06b6d4', moves: ['Tentacle', 'Tidal wave', 'Crush'], trait: 'THIEF' },
  { id: 'demon', name: 'Demon lord', icon: 'diablo-skull', color: '#d946ef', moves: ['Hellfire', 'Meteor shower', 'Soul grab'], trait: 'SWARM' },
];

export type RoomKind = 'FIGHT' | 'TREASURE' | 'REST' | 'VAULT' | 'ELITE' | 'ALTAR' | 'LOOT' | 'MYSTERY' | 'GAME' | 'PRISON';
export const ROOM: Record<RoomKind, { name: string; icon: string; text: string }> = {
  FIGHT: { name: 'Monster', icon: 'crossed-swords', text: 'Take it down' },
  TREASURE: { name: 'Treasure room', icon: 'open-treasure-chest', text: 'One turn each: take what you want' },
  REST: { name: 'Campfire', icon: 'campfire', text: 'One turn each: every heart heals somebody' },
  VAULT: { name: 'Trapped vault', icon: 'dungeon-gate', text: 'One turn each: dodge the trap, grab the loot' },
  ELITE: { name: 'Elite monster', icon: 'horned-skull', text: 'The last hit wins a rare item' },
  ALTAR: { name: 'Dark altar', icon: 'star-altar', text: 'One turn each: an altar takes a heart and gives a rare item' },
  LOOT: { name: 'Boss treasure', icon: 'jewel-crown', text: 'One turn each: rare things are waiting' },
  MYSTERY: { name: 'Nobody knows', icon: 'uncertainty', text: 'A game, a treasure or a monster' },
  GAME: { name: 'A bet', icon: 'podium', text: 'Score the points in time, or get nothing' },
  PRISON: { name: 'Prison', icon: 'cage', text: 'You have to give something up to get out' },
};
const SIDE_ROOMS: RoomKind[] = ['TREASURE', 'REST', 'VAULT'];
const ALL_SIDE_ROOMS: RoomKind[] = [...SIDE_ROOMS, 'ELITE', 'ALTAR'];
/** About every second time one of the doors is a surprise. */
const WILD_ROOMS: RoomKind[] = [...ALL_SIDE_ROOMS, 'MYSTERY', 'MYSTERY'];
/** With `steps`: on the first of several floors, and after it. */
const FIRST_ROOMS: RoomKind[] = ['TREASURE', 'REST', 'GAME'];
const NEXT_ROOMS: RoomKind[] = [...ALL_SIDE_ROOMS, 'MYSTERY', 'GAME'];
const ROOM_ITEMS: Record<RoomKind, ItemKind[]> = {
  FIGHT: ['CHEST', 'HEART', 'SHIELD'], ELITE: ['CHEST', 'HEART', 'SHIELD'], TREASURE: ['CHEST', 'CHEST', 'CHEST', 'SHIELD'], REST: ['HEART', 'HEART', 'HEART', 'HEART'],
  VAULT: ['CHEST', 'CHEST', 'HEART', 'SHIELD'], ALTAR: ['ALTAR', 'ALTAR', 'ALTAR', 'HEART'], LOOT: ['RARE', 'CHEST', 'CHEST', 'HEART', 'HEART'],
  MYSTERY: [], GAME: [], PRISON: [],
};
/** What a lucky clover adds. */
const GOOD: ItemKind[] = ['CHEST', 'HEART', 'SHIELD'];
/** How often one of the chests is a rare one: each round of a fight, and each turn in a side room with chests. */
const RARE_CHEST = { fight: 0.05, room: 0.2 };

/** A floor: a fight, doors, a fight, doors, the boss of the floor, and its treasure (the last boss is the end). */
const FLOOR: BossView['rooms'] = ['FIGHT', null, 'FIGHT', null, 'BOSS', 'LOOT'];
export const FLOOR_NAME = ['Old cellar', 'Catacombs', 'Crystal caves', 'Dark throne'] as const;

export const LEVEL_NAME = { 1: 'Easy', 2: 'Normal', 3: 'Hard' } as const;
/**
 * How often it strikes, how many strikes hit everybody or hit for two, and how many numbers next to each other dodge it.
 * Tuned with simulated games (3 hearts, 2 to 6 players): beginners win nearly always on easy, about 3 in 4 on normal and 1 in 4 on hard.
 */
const LEVEL = { 1: { strikes: 0.7, everyone: 0.15, heavy: 0.15, zone: 3 }, 2: { strikes: 0.85, everyone: 0.25, heavy: 0.3, zone: 2 }, 3: { strikes: 0.95, everyone: 0.3, heavy: 0.4, zone: 1 } };
/** Health per player (see `enter`). */
const FIGHT_HP = { 1: 150, 2: 240, 3: 340 };
const DUNGEON_HP = { first: 65, more: 25, boss: 180 };
/** The same with floors: each floor is tougher, as the team gets stronger. */
const FLOOR_HP = { first: 95, more: 30, floor: 85, boss: 225, elite: 1.35 };

/** Special attacks, curses and the rest. `special`: how many strikes are one, and how many more once the monster is angry. */
const WILD = {
  special: { 1: 0.35, 2: 0.6, 3: 0.65 }, angrySpecial: 0.2, surprise: 0.25,
  combo: 0.2, comboHit: 0.4, rune: 0.35, mimic: 0.1, good: 0.55, toughness: { 1: 1.2, 2: 1.4, 3: 1.45 },
  /** Small enemies: how often one comes, the darts it takes, and how many turns it waits. */
  brood: 0.45, minionHp: { 1: 2, 2: 3, 3: 3 }, minionTurns: { 1: 4, 2: 3, 3: 2 }, minions: 4, squash: 30,
  /** Numbers on fire or locked: new ones every round, and how many at most. */
  ground: { 1: 1, 2: 2, 3: 2 }, grounds: 6,
  /** A great attack: the damage each turn has to bring to stop it, and what it takes from everybody (hearts, health points). */
  stop: { 1: 24, 2: 36, 3: 44 }, charge: { 1: 1, 2: 1, 3: 2 }, chargeHp: { 1: 15, 2: 25, 3: 35 },
};
/**
 * With `steps`. `trick`: how often a turn brings the monster's trick. `counter`: how often an angry one strikes again in the
 * middle of a turn. `special`: special attacks, for the tricks are enough. `floor`: health for every floor further down.
 * `first`: the fight without weapons. `sack`: how much a thief can carry. `magic`: how many attacks only a magic shield stops.
 * `circle`: how often a monster that can do it looks where the first dart lands. `unseen`: after so many darts without a position
 * nobody seems to measure them. `eased`, `measured`: less health for these two, they cost darts.
 */
const TRICKY = { trick: { 1: 0.3, 2: 0.4, 3: 0.5 }, counter: { 1: 0.1, 2: 0.2, 3: 0.35 }, special: { 1: 0.15, 2: 0.25, 3: 0.3 }, angrySpecial: 0.1, toughness: { 1: 0.95, 2: 1.1, 3: 1.25 }, floor: 45, first: 0.8, sack: 3, magic: 0.125, circle: 0.2, unseen: 6, eased: 0.85, measured: 0.85 };
/**
 * With `moods`. `heads`: how many turns a dead head of the hydra stays dead, after the one it died in. `back`: the health it grows
 * back with. `candles`: how many protect the demon. `down`: turns on the ground (with this one). `spares`: more health, for kept dodges help.
 */
const MOODY = { heads: { 1: 2, 2: 1, 3: 1 }, back: 0.5, headed: 1.1, spares: 1.15, candles: { 1: 2, 2: 2, 3: 3 }, down: 2, fires: 5, boulders: 4, heal: 0.2, eat: 0.05 };
/** With health points: what an attack takes (from, to), and what a shield holds. A heart is worth a quarter of 100. */
const HP = { light: [12, 22], everyone: [8, 18], heavy: [25, 40], twice: [10, 18], level: { 1: 1.1, 2: 1.5, 3: 1.6 }, angry: 1.5, angryHeavy: 1.2, crit: 0.1, shield: 40, strikes: 0.85 } as const;
/** Old rules only. */
const dungeonRooms = (length: 1 | 2 | 3): number => length * 2 + 1;

export const DOOR_COLOR = ['#fb923c', '#34d399'] as const;
export const DODGE_COLOR = '#38bdf8';
export const COMBO_COLOR = '#a3e635';
export const PRISON_COLOR = '#7f1d1d';
export const MINION_COLOR = '#ff5a36';
export const GROUND_LOOK = { LOCK: { color: '#64748b', icon: 'padlock', label: 'Locked', text: 'The first dart only opens it' }, FIRE: { color: '#b91c1c', icon: 'small-fire', label: 'Fire', text: 'Hurts you, then it is out' } } as const;

/** `upTo`: with health points, the most it takes (a critical hit takes half as much again). `left`: dodges still needed. */
export interface Strike { name: string; damage: number; upTo?: number; everyone: boolean; zone: number[]; dodged: boolean; special?: Special; left?: number; /** What the magic shield takes off a magic attack. */ block?: number }
export interface BossView {
  title: string;
  kind: RoomKind | 'DOORS';
  /** `rage`: at this health it gets angry, and strikes at once. */
  monster?: Monster & { hp: number; max: number; angry: boolean; rage?: number; /** What it does next: at which health, and what. */ lines?: { at?: number; text: string }[]; /** Heads, or two halves. */ parts?: Part[] };
  /** The rare items of every player (missing in games from before them). */
  relics?: Relic[][];
  floor?: { n: number; of: number; name: string };
  strike?: Strike;
  /** Left and right, while the team chooses. */
  doors?: [RoomKind, RoomKind];
  /** One dart chooses from these. */
  choice?: Choice;
  /** The bet being played. */
  bet?: Bet;
  /** Which mini game this room is, and how it goes. */
  game?: (typeof GAME)[GameId];
  play?: Play;
  /** Numbers that do nothing to the monster now, and if it is not there at all. */
  slips?: number[];
  gone?: boolean;
  /** It is out of breath or on the ground: double damage. */
  dazed?: boolean;
  /** What is new in this fight. */
  news?: Step[];
  /** Three darts in a row at numbers that move: how many are hit, and the numbers for the next. */
  combo?: { step: number; zone: number[] };
  minions?: Minion[];
  ground?: Ground[];
  charge?: Charge;
  /** The first dart of this turn only has to be close to something. */
  circle?: RingAttack;
  /** The same, when the latest dart was that one. */
  landed?: RingAttack;
  /** The weapons everybody owns, and the one they fight with. */
  arms?: { own: Arm[]; hand?: Arm }[];
  /** With health points: what everybody has, and what it was at most. */
  health?: { now: number; max: number }[];
  /** How many attacks each shield stops, or with health points how much of them. */
  block?: number[];
  /** How many dodges everybody has kept. */
  spare?: number[];
  /** The dungeon (or this floor of it) so far and to come (null = not known yet), and where the team is. */
  rooms?: (RoomKind | 'BOSS' | null)[];
  at: number;
  /** Set once it is over. */
  won?: boolean;
  damage: number[];
}

/** With health points, what the poison takes every turn. */
const POISON_HP = 8;
/** At the doors the bull is another try. */
const WILD_BULL = [25, 50];
const WALL = [20, 3];
/** Where a monster that flies can be: right (with 20) or left (with 3). The bull always hits it. */
const SIDES = [AROUND.slice(0, 10), AROUND.slice(10)] as const;
const EVERYWHERE = [...AROUND, ...WILD_BULL];
const PRIZES = PRIZE.map((p) => p.name);
const lit = (segments: number[], color: string): ColouredAim[] => segments.map((segment) => ({ segment, ring: 0, color }));
export const and = (list: number[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : String(list[0]));
/** What helps against an attack. */
const warning = (s: Strike) => (s.special === 'CRUSH' ? 'Nobody can dodge it: you need a shield' : `Hit ${or(s.zone)}${s.left === 2 ? ' twice' : ''} to dodge`);
/** What a thief takes off the board. */
const STEALS: ItemKind[] = ['CHEST', 'RARE', 'HEART', 'SHIELD', 'RUNE', 'JEWEL'];
const or = (list: number[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : String(list[0]));

export function bossView({ config, darts }: { config: FfaConfig; darts: FfaDart[] }, names: string[]): FfaView {
  const rules = config.boss!;
  const n = names.length;
  const level = LEVEL[rules.level];
  const rand = seededRandom(config.seed ?? 1);
  const each = <T,>(value: T): T[] => names.map(() => value);
  const stats: FfaPlayerStats[] = names.map(() => ({ legs: 0, darts: 0, points: 0, average: 0, highestVisit: 0 }));
  const visits: FfaVisit[] = [];
  const lastVisit: FfaView['lastVisit'] = each(null);
  const life = each(rules.lives);
  const weapon: (Weapon | null)[] = each(null);
  /** How much the shield of each player stops (0 = no shield). In old games it stops everything. */
  const shield = each(0);
  /** Dodges kept for later, two at most (see `spares`). */
  const spare = each(0);
  const damage = each(0);
  /** The rules with floors, rare items and traits. */
  const deep = rules.floors !== undefined;
  const wild = rules.rings !== undefined;
  const tricky = rules.steps !== undefined;
  const moody = tricky && !!rules.moods;
  const order = rules.magic ? STEPS : OLD_STEPS;
  /** What a heart is worth: everything that gives or takes one counts in these. */
  const heart = rules.hp ? Math.max(5, Math.round(rules.lives / 20) * 5) : 1;
  const [rares, epics] = wild ? [RARES, EPICS] : [OLD_RARES, OLD_EPICS];
  /** The next dart decides how much their shield stops. */
  const rune = each(false);
  const poison = each(false);
  /** Turns left with two darts only. */
  const cursed = each(0);
  const relics: Relic[][] = names.map(() => []);
  const max = each(rules.lives);
  const count = (i: number, r: Relic) => relics[i]!.filter((x) => x === r).length;
  const rooms: BossView['rooms'] = !rules.dungeon ? undefined : deep ? Array.from({ length: rules.floors! }, () => FLOOR!).flat().slice(0, -1) : Array.from({ length: dungeonRooms(rules.length) }, (_, i, all = dungeonRooms(rules.length)) => (i === all - 1 ? 'BOSS' : i % 2 ? null : 'FIGHT'));
  const boss = BOSSES.find((b) => b.id === rules.monster) ?? pickOne(rand, BOSSES);
  /** The bosses of the floors above the last one. */
  const others = BOSSES.filter((b) => b !== boss);
  if (deep) for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [others[i], others[j]] = [others[j]!, others[i]!]; }
  let at = 0;
  let kind = 'FIGHT' as BossView['kind'];
  let monster: BossView['monster'];
  let doors: BossView['doors'];
  let strike: Strike | undefined;
  let choice: Choice | undefined;
  let takes: (() => void)[] = [];
  let bet: Bet | undefined;
  let game: GameId | undefined;
  let play: Play | undefined;
  /** The mini games and monsters so far: something new comes first. */
  let played: GameId[] = [];
  let met: string[] = [];
  let combo: BossView['combo'];
  /** Darts of this turn, and if a cure is on the board. */
  let slots = 3;
  let sick = false;
  /** Who still has to choose a weapon before the fight starts. */
  let arming = 0;
  const arms: Arm[][] = names.map(() => []);
  const hand: (Arm | undefined)[] = each(undefined);
  /** The monster's own way to fight (wild rules), the rounds it has lasted, and what it put on the board. */
  let nature: Nature | undefined;
  let rounds = 0;
  let minions: Minion[] = [];
  let ground: Ground[] = [];
  let charge: Charge | undefined;
  /** What a thief holds: from the players, and off the board. */
  let stolen: { from: number; relic: Relic }[] = [];
  let sack: ItemKind[] = [];
  /** The turns of this fight, the half of the board where the monster is, and if it is gone for a turn. */
  let lasted = 0;
  let side = 0;
  let gone = false;
  /** The lines it has not crossed yet, and its health at the start. */
  let lines: Mood[] = [];
  let full = 0;
  /** Turns left: on the ground, its ink on the board, and in the air. */
  let [dazed, inked, aloft] = [0, 0, 0];
  /** Parts that died just now. */
  let cut: Part[] = [];
  /** Its trick for this turn, and after how many darts it comes (-1: not at all). */
  let trick: Trick | undefined;
  let trickAt = -1;
  /** Where the first dart has to be, the turn of the last such attack, and how many darts ago one had a position. */
  let circle: RingAttack | undefined;
  let landed: RingAttack | undefined;
  let circled = 0;
  let unseen = Infinity;
  /** An angry one strikes in the middle of a turn only once. */
  let countered = false;
  /** Who went down in this turn. */
  let fallen: number[] = [];
  let items: BoardItem[] = [];
  /** Turns until the round is over: then a fight gets new items, and a side room is done. */
  let turns = 0;
  let current = 0;
  let over: boolean | undefined;
  let open: FfaVisit | null = null;
  let latest: FfaView['latest'] = null;
  let says: string[] = [];

  const standing = () => names.map((_, i) => i).filter((i) => life[i]! > 0);
  const fx = (e: FxEvent) => {
    if (!open) return; // before the first dart there is nothing to show
    (open.events ??= []).push(e);
    if (e.say) says.push(e.say);
  };
  const isLast = () => !rooms || at === rooms.length - 1;
  const floor = () => (deep && rooms ? Math.floor(at / FLOOR!.length) : 0);
  const step = () => (deep ? at % FLOOR!.length : at);
  /** The fights before this one. */
  const fights = () => floor() * FIGHTS + Math.floor(step() / 2);
  const can = (s: Step) => !rules.steps || !rooms || stepAt(s, rules.floors!, order) <= fights();
  /** Numbers where a dart does nothing to the monster. */
  const slips = (): readonly number[] => (gone || minions.some((m) => m.ward) ? EVERYWHERE : aloft ? LOW : nature?.slips === 'SIDE' ? SIDES[1 - side]!
    : monster?.parts ? AROUND.filter((s) => !monster!.parts!.some((x) => x.hp && reaches(x, s))) : []);
  const some = <T,>(list: readonly T[], k: number): T[] => {
    const left = [...list];
    return Array.from({ length: Math.min(k, left.length) }, () => left.splice(Math.floor(rand() * left.length), 1)[0]!);
  };
  const enter = (k: RoomKind) => {
    kind = k;
    doors = undefined;
    [bet, charge, nature, minions, ground, stolen, rounds, arming] = [undefined, undefined, undefined, [], [], [], 0, 0];
    [game, play, sack, lasted, gone, trickAt] = [undefined, undefined, [], 0, false, -1];
    [lines, dazed, inked, aloft, cut, circled] = [[], 0, 0, 0, [], 0];
    turns = k === 'PRISON' || k === 'GAME' ? 1 : standing().length;
    monster = undefined;
    if (k !== 'FIGHT' && k !== 'ELITE') return;
    const elite = k === 'ELITE';
    const big = isLast() || rooms![at] === 'BOSS';
    const { trait, special: _, ...who } = big ? (isLast() ? boss : others[floor()]!) : pickOne(rand, tricky ? lair() : at ? BIG : SMALL);
    const health = !rooms ? FIGHT_HP[rules.length] * (deep ? 1.25 : 1)
      : !deep ? (big ? DUNGEON_HP.boss : DUNGEON_HP.first + DUNGEON_HP.more * (at / 2))
        : ((big ? FLOOR_HP.boss : FLOOR_HP.first + FLOOR_HP.more * (step() / 2)) + (tricky ? TRICKY : FLOOR_HP).floor * floor()) * (elite ? FLOOR_HP.elite : 1);
    // A big team waits longer between turns, so its monsters have a little less each.
    const own = { ...(tricky ? NATURE : OLD_NATURE)[who.id]!, ...(moody && MOODS[who.id]) };
    /** The very first fight is without weapons. */
    const first = !!rules.steps && !!rooms && !fights();
    const tough = tricky ? TRICKY.toughness[rules.level] * (own.frail ?? 1) * (first ? TRICKY.first : 1) * (own.heads ? MOODY.headed : 1) * (rules.spares ? MOODY.spares : 1) * (rules.magic ? TRICKY.eased : 1) * (rules.circles && own.rings && unseen < TRICKY.unseen ? TRICKY.measured : 1) : wild ? WILD.toughness[rules.level] : 1;
    const hp = Math.round(n ** (deep ? 0.8 : 0.9) * health * tough / 5) * 5;
    monster = { ...who, ...(elite && { name: `Elite ${who.name.toLowerCase()}` }), ...(deep && { trait }), hp, max: hp, angry: false };
    if (!wild) return;
    nature = own;
    monster = { ...monster, trait: nature.trait, special: nature.special, story: nature.text };
    if (tricky) {
      if (!moody) monster.rage = Math.floor(hp / 2);
      else {
        full = hp;
        // The first of several floors is simple: only the last line.
        lines = own.lines!.slice(rules.steps && rules.floors! > 1 && rooms && !floor() ? -1 : 0);
        if (own.heads) split(HEADS, hp);
      }
      met.push(who.id);
      side = Math.floor(rand() * 2);
      if (first) return;
    }
    arming = names.filter((_, i) => choosesArm(i)).length;
  };
  /** From now on the monster has parts, all with the same health. */
  const split = (into: readonly (readonly [string, Part['hits']])[], health: number) => {
    const hp = Math.ceil(health / into.length);
    const parts = into.map(([name, hits]): Part => ({ name, hits, hp, max: hp }));
    monster = { ...monster!, parts, hp: hp * parts.length, max: hp * parts.length };
  };
  /** The monsters that may come next: harder ones later, and first those that nobody has met. */
  const lair = (): Monster[] => {
    const part = fights() / (FIGHTS * rules.floors!);
    const all = !rules.steps ? MONSTERS : part < 0.25 ? TIERS[0]! : rules.floors === 1 ? [...TIERS[1]!, ...TIERS[2]!] : part < 0.6 ? TIERS[1]! : TIERS[2]!;
    const unmet = all.filter((m) => !met.includes(m.id));
    return unmet.length ? unmet : all;
  };
  /** One weapon is no choice; none is the start of the game. */
  const choosesArm = (i: number) => life[i]! > 0 && arms[i]!.length !== 1;
  /** Before every turn: what the monster is up to, the weak spot, and what lies on the board. */
  const begin = (fresh: boolean) => {
    [strike, choice, combo, sick, circle] = [undefined, undefined, undefined, false, undefined];
    slots = cursed[current] ? 2 : 3;
    if (play) play = nextTurn(play, turns, rand);
    if (kind === 'DOORS' || bet || play) return void (items = []);
    if (wild && (arming || kind === 'TREASURE' || kind === 'LOOT' || kind === 'PRISON' || kind === 'GAME')) return offer();
    if (wild) return prepare(fresh);
    const angry = !!monster?.angry;
    if (kind === 'VAULT' || (monster && rand() < level.strikes + (angry ? 0.1 : 0))) {
      const roll = rand();
      const everyone = !!monster && roll < level.everyone + (monster.trait === 'SWARM' ? 0.2 : 0);
      const heavy = !!monster && !everyone && roll > 1 - level.heavy - (angry ? 0.2 : 0) - (monster.trait === 'FURY' ? 0.2 : 0) - 0.1 * floor();
      const from = Math.floor(rand() * 20);
      const size = Math.max(1, level.zone - (angry ? 1 : 0)) + count(current, 'BOOTS');
      strike = { name: monster ? monster.moves[everyone ? 1 : heavy ? 2 : 0] : 'Spikes', damage: heavy ? 2 : 1, everyone, zone: Array.from({ length: size }, (_, i) => AROUND[(from + i) % 20]!), dodged: false };
    }
    const zone = strike?.zone ?? [];
    // In a fight the items stay for the round; in a side room every player finds new ones.
    const lying = fresh || !monster ? [] : items.filter((x) => x.kind !== 'WEAK' && !x.extra);
    const keep = lying.filter((x) => !zone.includes(x.segment));
    const moved = fresh || !monster ? [...ROOM_ITEMS[kind]] : lying.filter((x) => zone.includes(x.segment)).map((x) => x.kind);
    if (deep && (fresh || !monster) && moved.includes('CHEST') && rand() < (monster ? RARE_CHEST.fight : RARE_CHEST.room)) moved[moved.indexOf('CHEST')] = 'RARE';
    items = [...keep, ...placeItems(rand, monster ? [...moved, 'WEAK'] : moved, [...zone, ...keep.map((x) => x.segment)])];
    // Four clovers at most, so that the board never runs out of numbers.
    const luck = Array.from({ length: Math.min(4, count(current, 'CLOVER')) }, () => pickOne(rand, GOOD));
    if (luck.length) items.push(...placeItems(rand, luck, [...zone, ...items.map((x) => x.segment)]).map((x) => ({ ...x, extra: true as const })));
  };
  /** Numbers next to each other, with nothing else on them. Empty when there is no room. */
  const freeRun = (size: number, taken: number[]): number[] => {
    const runs = AROUND.map((_, from) => Array.from({ length: size }, (_x, i) => AROUND[(from + i) % 20]!)).filter((run) => !run.some((s) => taken.includes(s)));
    return runs.length ? pickOne(rand, runs) : [];
  };
  /** Numbers with a small enemy, a lock or a fire on them. */
  const blocked = () => [...minions, ...ground].map((x) => x.segment);
  const minion = (segment: number, hp: number, what = nature!.brood!): Minion => ({ ...what, segment, hp, max: hp, left: WILD.minionTurns[rules.level] });
  /** What the monster does to the board before this turn, and the great attack it starts. */
  const conjure = (fresh: boolean, taken: () => number[]) => {
    if (!nature) return;
    if (fresh) {
      rounds++;
      for (let k = 0; !tricky && nature.ground && k < WILD.ground[rules.level] && ground.length < WILD.grounds; k++) {
        // Fire creeps on to the number beside it.
        const near = nature.ground === 'FIRE' ? ground.flatMap(({ segment }) => [1, 19].map((by) => AROUND[(AROUND.indexOf(segment) + by) % 20]!)).filter((s) => !taken().includes(s)) : [];
        const [segment] = near.length ? [pickOne(rand, near)] : freeRun(1, taken());
        if (segment) ground.push({ segment, kind: nature.ground });
      }
      if (nature.charge && can('CHARGE') && !charge && rand() < nature.charge.chance) {
        const of = n < 3 ? 2 * n : n;
        brew(of);
      }
    }
    if (!tricky && nature.brood && minions.length < nature.brood.many && rand() < WILD.brood) call(taken());
  };
  /** The great attack begins. */
  const brew = (of: number) => {
    charge = { name: nature!.charge!.name, left: of, of, need: of * WILD.stop[rules.level], dealt: 0, damage: rules.hp ? WILD.chargeHp[rules.level] : WILD.charge[rules.level] };
  };
  /** One more small enemy. */
  const call = (taken: number[], candle = false) => {
    const [segment] = freeRun(1, taken);
    if (segment) minions.push(candle ? minion(segment, 1, CANDLE) : minion(segment, WILD.minionHp[rules.level]));
    return segment;
  };
  /** Nobody killed it in time. */
  const avenge = (m: Minion) => {
    const say = (big: string, text: string) => fx({ kind: 'HURT', who: m.name, big, text, say: '', icon: m.icon });
    minions = minions.filter((x) => x !== m);
    if (m.revenge === 'LOCK') {
      const from = AROUND.indexOf(m.segment);
      for (const by of [19, 0, 1]) {
        const segment = AROUND[(from + by) % 20]!;
        if (!blocked().includes(segment)) ground.push({ segment, kind: 'LOCK' });
      }
      ground = ground.slice(-WILD.grounds); // the oldest open again
      say('Locked', 'Three numbers are shut: the first dart only opens them');
    } else if (m.revenge === 'HEAL') {
      const gain = Math.min(monster!.max - monster!.hp, Math.round(monster!.max * 0.12));
      monster = { ...monster!, hp: monster!.hp + gain };
      say(`+${gain}`, `heals the ${monster!.name.toLowerCase()}`);
      minions.push({ ...m, left: WILD.minionTurns[rules.level] });
    } else if (m.revenge === 'SPLIT' && minions.length + 2 <= WILD.minions) {
      for (let k = 0; k < 2; k++) {
        const [segment] = freeRun(1, blocked());
        if (segment) minions.push(minion(segment, Math.max(1, m.max - 1)));
      }
      say('Two of them', 'It splits, because nobody killed it');
    } else {
      const amount = rules.hp ? POISON_HP : 1;
      say(`-${amount}`, 'bites everybody');
      standing().forEach((i) => drop(i, amount));
    }
  };
  /** What an attack of the monster (or the spikes of a vault) does to whom. */
  const aim = (special?: Special): Strike => {
    const angry = !!monster?.angry;
    const sure = special === 'CRUSH' || special === 'MAGIC';
    const roll = rand();
    // Poison and curses pick one; the rest may hit everybody.
    const everyone = !!monster && special !== 'POISON' && special !== 'CURSE' && !sure && roll < level.everyone + (monster.trait === 'SWARM' ? 0.2 : 0);
    const twice = special === 'TWICE';
    const heavy = sure || !!monster && !everyone && !twice && roll > (nature?.slow ? -1 : 1) - level.heavy - (angry ? 0.2 : 0) - (monster.trait === 'FURY' ? 0.2 : 0) - 0.1 * floor();
    const size = Math.max(1, level.zone - Number(angry)) + Number(twice) + (count(current, 'BOOTS') && rand() < 0.5 ? 1 : 0);
    const clear = freeRun(size, blocked());
    // Nobody dodges a crushing one, or magic.
    const zone = sure ? [] : clear.length ? clear : freeRun(size, []);
    const name = monster ? monster.moves[everyone ? 1 : heavy ? 2 : 0] : 'Spikes';
    const rest = { name, everyone, zone, dodged: false, special, left: twice ? 2 : 1 };
    // Some grow while the fight lasts.
    const grown = nature?.grows ? Math.min(2, Math.floor((rounds - 1) / 3)) : 0;
    if (!rules.hp) return { ...rest, damage: Math.min(3, (heavy || (angry && !everyone && !twice) ? 2 : 1) + grown) };
    const [low, high] = HP[twice ? 'twice' : heavy ? 'heavy' : everyone ? 'everyone' : 'light'];
    const power = HP.level[rules.level] * (angry ? (heavy ? HP.angryHeavy : HP.angry) : 1) * (1 + 0.15 * floor() + 0.25 * grown);
    return { ...rest, damage: Math.round(low * power), upTo: Math.round(high * power) };
  };
  const safe = () => !strike || strike.dodged;
  /** With `steps`: an attack of the monster, before a turn (`early`) or in the middle of it. */
  const attack = (early = false) => {
    const m = monster!;
    // Magic takes two darts to stop, so it needs a whole turn.
    const magic = early && rules.magic && slots === 3 && !nature!.sure && can('MAGIC') && rand() < TRICKY.magic ? freeRun(level.zone, blocked()) : [];
    if (magic.length) {
      strike = { ...aim('MAGIC'), name: 'Dark magic' };
      items.push(...magic.map((segment) => ({ kind: 'RUNE' as const, segment, extra: true as const })));
      return;
    }
    const special = nature!.sure ? m.special
      : rand() >= TRICKY.special[rules.level] + (m.angry ? TRICKY.angrySpecial : 0) ? undefined
        : can('SPECIAL') && (!m.special || rand() < WILD.surprise) ? pickOne(rand, SPECIALS) : m.special;
    strike = aim(special);
    // Something has to help against a crushing one.
    if (strike.special !== 'CRUSH' || shield[current]) return;
    const clear = freeRun(level.zone, [...blocked(), ...items.map((x) => x.segment)]);
    items.push(...clear.map((segment) => ({ kind: 'SHIELD' as const, segment, extra: true as const })));
  };
  /** Poisoned: where the cure is. */
  const cures = () => {
    sick = true;
    const clear = freeRun(level.zone, [...(safe() ? [] : strike!.zone), ...blocked(), ...items.map((x) => x.segment)]);
    items.push(...clear.map((segment) => ({ kind: 'CURE' as const, segment, extra: true as const })));
  };
  /** Never locked or on fire: the only thing that helps against magic. */
  const vital = () => (strike?.special === 'MAGIC' ? items.filter((x) => x.extra && x.kind === 'RUNE').map((x) => x.segment) : []);
  const open20 = () => AROUND.filter((s) => !blocked().includes(s) && !vital().includes(s));
  /** The numbers the thrower would like to hit: one to dodge with, and the good things. */
  const wanted = (kinds: ItemKind[], dodge: boolean) => [...(safe() || !dodge || rand() < 0.35 ? [] : some(strike!.zone, 1)), ...some(items.filter((x) => kinds.includes(x.kind)).map((x) => x.segment), 2), ...freeRun(1, [...blocked(), ...items.map((x) => x.segment)])]
    .filter((s) => open20().includes(s)).slice(0, WILD.ground[rules.level]);
  const cover = (on: number[], what: Ground['kind']) => { ground = [...ground, ...on.map((segment) => ({ segment, kind: what }))].slice(-WILD.grounds); };
  const web = () => {
    const on = wanted(['CURE', 'HEART', 'SHIELD', 'WEAK', 'CHEST', 'JEWEL', 'RUNE'], true);
    cover(on, 'LOCK');
    return on;
  };
  const opens = (on: number[]) => `${and(on)}: the first dart there only opens ${on.length > 1 ? 'them' : 'it'}`;
  /** What passes is over: what to know about it is as before. */
  const calm = () => { monster = { ...monster!, story: nature!.text }; };
  /** It has crossed a line on its health bar. `last`: the thrower has no dart left. `ending`: nobody throws any more, now it is its turn. */
  const provoke = (m: Mood, last: boolean, ending: boolean) => {
    nature = { ...nature!, ...m.nature, ...(m.now && !PASSING.includes(m.does) && { text: m.now }) };
    monster = { ...monster!, special: nature.special, angry: monster!.angry || !!m.rage, story: m.now ?? nature.text };
    const all = () => [...(strike?.zone ?? []), ...items.map((x) => x.segment), ...blocked()];
    /** With this turn. */
    const awhile = Math.min(n, 4) + 1;
    let text = m.now ?? `It ${m.next}`;
    if (m.does === 'CALL' || m.does === 'CANDLES') {
      const candles = m.does === 'CANDLES';
      const on = Array.from({ length: candles ? MOODY.candles[rules.level] : 2 }, () => call(all(), candles)).filter((s) => s !== undefined);
      if (on.length) text = candles ? `On ${and(on)}. Nothing else hurts it` : `On ${and(on)}. In ${WILD.minionTurns[rules.level]} turns each ${REVENGE[nature.brood!.revenge]}`;
    } else if (m.does === 'GRAB') {
      const loot = some(items.filter((x) => !x.extra && STEALS.includes(x.kind)), TRICKY.sack - sack.length);
      items = items.filter((x) => !loot.includes(x));
      sack.push(...loot.map((x) => x.kind));
      if (loot.length) text = `${loot.length === 1 ? 'One thing' : `${loot.length} things`} gone. Kill it to get ${loot.length === 1 ? 'it' : 'them'} back`;
    } else if (m.does === 'FLEE') {
      const of = n < 3 ? 2 * n : n;
      charge = { name: 'It runs away', left: of, of, need: monster.hp, dealt: 0, damage: 0, flees: true };
      strike = undefined;
    } else if (m.does === 'CHESTS') items.push(...placeItems(rand, ['CHEST', 'CHEST', 'CHEST'], all()));
    else if (m.does === 'SWALLOW') {
      const eaten = items.filter((x) => !x.extra && STEALS.includes(x.kind));
      items = items.filter((x) => !eaten.includes(x));
      text = `+${heal(eaten.length * MOODY.eat)} health for it, and nothing left for you`;
    } else if (m.does === 'SPLIT') split(HALVES, monster.hp);
    else if (m.does === 'WEBS') {
      const on = web();
      if (on.length) text = opens(on);
    } else if (m.does === 'BOULDERS') {
      const on = some(open20(), MOODY.boulders);
      cover(on, 'LOCK');
      text = opens(on);
    } else if (m.does === 'FIRE') {
      const on = some(open20(), MOODY.fires);
      cover(on, 'FIRE');
      text = `${and(on)}: still good, but it burns you`;
    } else if (m.does === 'VENOM') {
      standing().forEach((i) => { poison[i] = true; });
      if (!last && !ending && !sick) cures();
      text = 'Everybody is poisoned: hit a cure';
    } else if (m.does === 'SHED') text = `+${heal(MOODY.heal)} health for it`;
    else if (m.does === 'VANISH') {
      [gone, strike, combo] = [true, undefined, undefined];
      lasted += lasted % 2; // so that it is back in the next turn
    } else if (m.does === 'CHARGE') {
      brew(n < 3 ? 2 * n : n);
      text = `${charge!.name}: ${charge!.need} damage in ${charge!.of} turns stops it`;
    } else if (m.does === 'SOAR') aloft = awhile;
    else if (m.does === 'INK') inked = awhile;
    else if (m.does === 'HEX') {
      standing().forEach((i) => { cursed[i] = 2; });
      text = 'Everybody has only 2 darts for 2 turns';
    }
    if (m.strikes && !ending) {
      // It does not wait for the next turn: whoever makes it angry with the last dart cannot dodge.
      countered = true;
      if (safe()) attack();
      text = last ? `${strike!.name} at once, and you have no dart left` : `${strike!.name} at once! ${warning(strike!)}`;
    }
    fx({ kind: 'RAGE', who: monster.name, big: m.big, text, say: '', icon: monster.icon });
  };
  /** Gives the monster a part of its health back. */
  const heal = (part: number): number => {
    const gain = Math.min(monster!.max - monster!.hp, Math.round(monster!.max * part));
    monster = { ...monster!, hp: monster!.hp + gain };
    return gain;
  };
  /** What the monster can do without a warning. */
  const surpriseTurn = () => {
    const p = current;
    const m = monster!;
    const tell = (big: string, text: string, icon = m.icon, as: FxEvent['kind'] = 'TRAP') => fx({ kind: as, who: m.name, big, text, say: '', icon, ...(as === 'DODGE' && { bad: true }) });
    if (trick === 'POISON' && !poison[p]) {
      poisoned(p);
      cures();
    } else if (trick === 'CURSE' && !cursed[p]) {
      curse(p);
      [slots, combo] = [2, undefined];
    } else if (trick === 'FLY') {
      side = 1 - side;
      tell('Flies away', `Now only the ${side ? 'left' : 'right'} half of the board hits it`, m.icon, 'DODGE');
    } else if (trick === 'STEAL') {
      const loot = items.filter((x) => !x.extra && STEALS.includes(x.kind));
      if (!loot.length || sack.length >= TRICKY.sack) return;
      const x = pickOne(rand, loot);
      items = items.filter((y) => y !== x);
      sack.push(x.kind);
      tell('Stolen', `The ${ITEM[x.kind].label.toLowerCase()} is gone. Kill it to get it back`);
    } else if (trick === 'WEB') {
      const on = web();
      if (on.length) tell('Locked', opens(on), GROUND_LOOK.LOCK.icon);
    } else if (trick === 'FIRE') {
      const on = wanted(['SHIELD', 'WEAK', 'CHEST', 'JEWEL', 'RUNE'], false);
      cover(on, 'FIRE');
      if (on.length) tell('Fire', `${and(on)}: still good, but it burns you`, GROUND_LOOK.FIRE.icon);
    } else if (trick === 'CALL' && minions.length < nature!.brood!.many) {
      const segment = call([...(strike?.zone ?? []), ...items.map((x) => x.segment), ...blocked()]);
      if (segment) tell(nature!.brood!.name, `On ${segment}. In ${WILD.minionTurns[rules.level]} turns it ${REVENGE[nature!.brood!.revenge]}`, nature!.brood!.icon);
    } else if (trick === 'LEAP' && safe()) {
      attack();
      tell(strike!.name, warning(strike!), m.icon, 'RAGE');
    }
  };
  /** The wild rules: the attack, a combo, the cure, and the good and bad numbers. */
  const prepare = (fresh: boolean) => {
    const p = current;
    const angry = !!monster?.angry;
    if (tricky) items = items.filter((x) => !x.extra);
    lasted++;
    gone = nature?.slips === 'GONE' && tricky && lasted % (nature.often ?? 3) === 0;
    countered = false;
    if (tricky && monster) {
      // Below, when the items lie: a crushing attack brings shields.
    } else if (kind === 'VAULT' || (monster && ((angry && !nature?.slow) || rand() < level.strikes * (rules.hp ? HP.strikes : 1) * (nature?.slow ? 0.55 : 1)))) {
      const special = monster && rand() < WILD.special[rules.level] + (angry ? WILD.angrySpecial : 0) ? (rand() < WILD.surprise ? pickOne(rand, OLD_SPECIALS) : monster.special) : undefined;
      strike = aim(special);
    }
    if (tricky && rules.circles && nature?.rings && unseen < TRICKY.unseen && lasted > circled + 1 && slots === 3 && !gone && !dazed && !charge?.flees && rand() < TRICKY.circle) {
      circle = ringAttack(nature.rings, rules.level, !!rules.hp, rules.hp ? Math.max(1, Math.round(max[p]! / 10)) : 1);
      // One attack is enough for this turn.
      [circled, countered] = [lasted, true];
    }
    const strikes = tricky && monster && !circle && !gone && !dazed && !charge?.flees && ((angry && !nature?.slow) || rand() < level.strikes * (rules.hp ? HP.strikes : 1) * (nature?.slow ? 0.55 : 1));
    if (strikes) attack(true);
    // The shields against this attack.
    const crush = tricky ? items.filter((x) => x.extra) : [];
    const zone = strike?.zone ?? [];
    const filled = fresh || !monster;
    const lying = filled ? [] : items.filter((x) => x.kind !== 'WEAK' && !x.extra);
    // A lock or a fire may lie on top of something good.
    const stays = (x: BoardItem) => !nature?.restless && !zone.includes(x.segment) && !(tricky ? [...minions, ...crush] : [...minions, ...ground]).some((y) => y.segment === x.segment);
    const keep = lying.filter(stays);
    let moved: ItemKind[] = filled ? [...ROOM_ITEMS[kind as RoomKind]] : lying.filter((x) => !stays(x)).map((x) => x.kind);
    if (filled) {
      // At first there is not always a chest.
      if (tricky && monster && !nature?.fake && !can('MYSTERY') && rand() < 0.4) moved = moved.filter((x) => x !== 'CHEST');
      if (nature?.fake) moved.push('CHEST', 'CHEST');
      if (moved.includes('CHEST') && rand() < (monster ? RARE_CHEST.fight : RARE_CHEST.room)) moved[moved.indexOf('CHEST')] = 'RARE';
      moved = moved.map((x) => (x === 'SHIELD' && can('RUNE') && rand() < WILD.rune ? 'RUNE' : x));
      if (monster) moved.push(...(can('MYSTERY') && rand() < 0.65 ? (['MYSTERY'] as const) : []), ...(can('ALARM') && (angry || rand() < 0.6) ? (['ALARM'] as const) : []), ...(can('RINGS') ? some(['JEWEL', 'RISK', 'FRAGILE'] as const, rules.rings!) : []));
    }
    const taken = () => [...zone, ...(combo?.zone ?? []), ...items.map((x) => x.segment), ...blocked()];
    items = [...keep, ...crush];
    conjure(fresh, taken);
    if (monster && slots === 3 && !circle && can('COMBO') && !gone && rand() < WILD.combo) {
      const first = freeRun(level.zone, [...taken(), ...slips()]);
      if (first.length) combo = { step: 0, zone: first };
    }
    const ring = (x: BoardItem): BoardItem => (x.kind === 'JEWEL' ? { ...x, ring: x.ring ?? (rand() < 0.5 ? 2 : 3) } : x);
    // The weak spot is where the monster is.
    if (tricky && monster && !gone) items.push(...placeItems(rand, ['WEAK'], [...taken(), ...slips()]));
    items = [...items, ...placeItems(rand, monster && !tricky ? ['WEAK', ...moved] : moved, taken()).map(ring)];
    sick = poison[p]!;
    if (sick && tricky) cures();
    else if (sick) items.push(...placeItems(rand, Array.from({ length: level.zone }, () => 'CURE' as const), taken()).map((x) => ({ ...x, extra: true as const })));
    const luck = Array.from({ length: Math.min(4, count(p, 'CLOVER')) }, () => pickOne(rand, GOOD));
    if (luck.length) items.push(...placeItems(rand, luck, taken()).map((x) => ({ ...x, extra: true as const })));
    trickAt = -1;
    if (!tricky || !monster || !nature?.tricks || gone || circle) return;
    trick = pickOne(rand, nature.tricks);
    // Its first turn shows what it can do. What changes your plan comes after the first dart more often.
    const first = lasted === 1;
    const late = trick === 'LEAP' || (first && (trick === 'POISON' || trick === 'CURSE'));
    if (first || nature.busy || rand() < TRICKY.trick[rules.level]) trickAt = !late && (first || rand() < 0.4) ? 0 : trick === 'POISON' || trick === 'CURSE' || rand() < 0.7 ? 1 : 2;
    if (!trickAt) surpriseTurn();
  };
  /** The rooms where one dart chooses: what is on offer for the next player. */
  const offer = () => {
    const p = current;
    items = [];
    type Thing = { name: string; text: string; icon: string; take: () => void };
    const relic = (r: Relic): Thing => ({ ...RELIC[r], take: () => give(p, r) });
    const pay = (who: string, name: string, text: string, icon: string, take: () => void): Thing => ({
      name, text, icon, take: () => {
        take();
        fx({ kind: 'TRAP', who, big: 'Gone', text: name, say: '', icon });
      },
    });
    const weaponry = (a: Arm): Thing => ({ ...ARM[a], take: () => equip(p, a) });
    const unowned = ARMS.filter((a) => !arms[p]!.includes(a));
    let things: Thing[];
    let title = 'Throw at what you want';
    if (arming) {
      title = arms[p]!.length ? 'Which weapon for this fight?' : 'Choose your first weapon';
      things = (arms[p]!.length ? arms[p]! : some(ARMS, SLOTS)).map((a) => ({
        ...ARM[a], take: () => {
          if (!arms[p]!.includes(a)) arms[p]!.push(a);
          hand[p] = a;
        },
      }));
    } else if (game === 'CUPS') {
      title = 'Which cup do you drink?';
      const w = pickOne(rand, WEAPONS);
      things = some([() => find(p, EPIC_CHANCE.chest), () => void (mend(p) || guard(p)), () => arm(p, w), () => poisoned(p)], 4)
        .map((take, i) => ({ name: `Cup ${i + 1}`, text: 'Nobody knows what is in it', icon: GAME.CUPS.icon, take }));
    } else if (kind === 'GAME') {
      title = 'What can you score?';
      things = bets(rand, n, rules.level).map(({ points, visits }, i) => ({
        name: `${points} in ${visits} visits`, text: PRIZE[i]!.name, icon: PRIZE[i]!.icon,
        take: () => {
          bet = { points, visits, scored: 0, left: visits, prize: PRIZE[i]!.name };
          turns = visits + 1; // this turn was for choosing
        },
      }));
    } else if (kind === 'PRISON') {
      title = 'What do you give up?';
      const owned = names.flatMap((name, i) => [
        ...(arms[i]!.length > 1 ? arms[i]!.map((a) => pay(name, ARM[a].name, `from ${name}`, ARM[a].icon, () => {
          arms[i] = arms[i]!.filter((x) => x !== a);
          if (hand[i] === a) hand[i] = arms[i]![0];
        })) : []),
        ...relics[i]!.map((r) => pay(name, RELIC[r].name, `from ${name}`, RELIC[r].icon, () => lose(i, r))),
        ...(weapon[i] ? [pay(name, WEAPON_NAME[weapon[i]!], `from ${name}`, GEAR_ICON[weapon[i]!], () => { weapon[i] = null; })] : []),
        ...(shield[i] ? [pay(name, 'Shield', `from ${name}`, 'shield', () => { shield[i] = 0; })] : []),
      ]);
      const blood = (who: number[], k: number) => who.forEach((i) => { life[i] = Math.max(1, life[i]! - k * heart); });
      things = some(owned, 3);
      if (!things.length) things.push(pay(names[p]!, rules.hp ? `${2 * heart} health` : 'Two hearts', `from ${names[p]}`, 'broken-heart', () => blood([p], 2)));
      things.push(pay('Everybody', rules.hp ? `${heart} health` : 'A heart', 'from everybody', 'broken-heart', () => blood(standing(), 1)));
    } else {
      const free = epics.filter((r) => !relics.some((own) => own.includes(r)));
      const loot = kind === 'LOOT';
      const top = loot && free.length > 0 && rand() < 0.35 ? [pickOne(rand, free)] : [];
      const w = pickOne(rand, WEAPONS);
      things = [...top, ...some(rares, 2 - top.length)].map(relic);
      if (loot) things.push(...some(unowned, 2).map(weaponry));
      if (!loot) things.push(
        { name: WEAPON_NAME[w], text: BOSS_WEAPON[w], icon: GEAR_ICON[w], take: () => arm(p, w) },
        life[p]! < max[p]! ? { name: 'Heart', text: 'Heals whoever needs it most', icon: 'hearts', take: () => void mend(p) } : { name: 'Shield', text: 'Blocks the next attack', icon: 'shield', take: () => void guard(p) },
      );
      things = some(things, 4);
    }
    takes = things.map((t) => t.take);
    choice = splitBoard(title, things);
  };
  /** Takes health. True while somebody still stands and nothing else has to be told. */
  const drop = (i: number, amount: number): boolean => {
    life[i] = Math.max(0, life[i]! - amount);
    if (life[i]) return true;
    weapon[i] = null;
    if (count(i, 'PHOENIX')) {
      lose(i, 'PHOENIX');
      life[i] = max[i]!;
      fx({ kind: 'BACK', who: names[i]!, big: 'Phoenix', text: 'Falls, and rises with full health', say: '', icon: RELIC.PHOENIX.icon });
      return false;
    }
    const book = count(i, 'BOOK') > 0;
    relics[i] = relics[i]!.filter((r) => r !== 'BOOK');
    [poison[i], cursed[i], rune[i], shield[i], spare[i]] = [false, 0, false, wild ? 0 : shield[i]!, 0];
    fallen.push(i);
    fx({ kind: 'DOWN', who: names[i]!, big: 'Down', text: book ? 'And the book of the dead is lost' : 'Hit a heart to help', say: '' });
    return false;
  };
  /** What an attack took, or 0 when something else was told: a strike at everybody is told once, not once per player. */
  const hurt = (i: number, s: Strike, amount: number): number => {
    const cloaks = count(i, 'CLOAK');
    if (cloaks && rand() < 0.1 * cloaks) {
      fx({ kind: 'DODGE', who: names[i]!, big: 'Dodged', text: `The cloak hides ${names[i]}`, say: '', icon: RELIC.CLOAK.icon });
      return 0;
    }
    let rest = amount;
    if (s.special === 'MAGIC') {
      const stopped = Math.min(amount, s.block ?? 0);
      rest -= stopped;
      // What it did not need stays as a shield.
      shield[i] = Math.max(shield[i]!, (s.block ?? 0) - stopped);
      if (stopped) fx({ kind: 'BLOCK', who: names[i]!, big: rest ? `${stopped} blocked` : 'Blocked', text: rest ? 'The rest goes through' : 'The magic shield stops it', say: '' });
    } else if (tricky && shield[i] && s.special !== 'PIERCE') {
      // A shield stops a whole attack (one of two, if it strikes twice); with health points it is used up bit by bit.
      const stopped = rules.hp ? Math.min(shield[i]!, amount) : Math.min(shield[i]!, s.left || 1);
      shield[i] = shield[i]! - stopped;
      rest = rules.hp ? amount - stopped : Math.round(amount * (1 - stopped / (s.left || 1)));
      fx({ kind: 'BLOCK', who: names[i]!, big: rest ? `${amount - rest} blocked` : 'Blocked', text: rest ? 'The rest goes through' : `The shield stops the ${s.name.toLowerCase()}`, say: '' });
    } else if (shield[i] && s.special !== 'PIERCE') {
      rest = Math.max(0, amount - shield[i]!);
      shield[i] = 0;
      fx({ kind: 'BLOCK', who: names[i]!, big: rest ? `${amount - rest} blocked` : 'Blocked', text: rest ? 'The rest goes through' : `The shield stops the ${s.name.toLowerCase()}`, say: '' });
    }
    return rest && drop(i, rest) ? rest : 0;
  };
  const poisoned = (i: number) => {
    poison[i] = true;
    fx({ kind: 'POISON', who: names[i]!, big: 'Poisoned', text: `Hit a cure, or lose ${rules.hp ? `${POISON_HP} health` : 'a heart'} every turn`, say: '' });
  };
  const curse = (i: number) => {
    cursed[i] = 2;
    fx({ kind: 'CURSE', who: names[i]!, big: 'Cursed', text: 'Only 2 darts for 2 turns', say: '' });
  };
  /** A heart gone, but never the last one. */
  const bleed = (p: number, text: string, icon: string, most = heart): boolean => {
    const amount = Math.min(most, life[p]! - 1);
    if (amount <= 0) return false;
    life[p]! -= amount;
    fx({ kind: 'TRAP', who: names[p]!, big: `-${amount}`, text, say: '', icon });
    return true;
  };
  const arm = (p: number, w: Weapon) => {
    weapon[p] = w;
    fx({ kind: 'CHEST', who: names[p]!, big: WEAPON_NAME[w], text: BOSS_WEAPON[w], say: '', icon: w });
  };
  const guard = (p: number): boolean => {
    const holds = !wild ? Infinity : rules.hp ? HP.shield : 1;
    // Two of them add up.
    if (shield[p]! >= (tricky ? 2 * holds : holds)) return false;
    shield[p] = tricky ? Math.min(2 * holds, shield[p]! + holds) : holds;
    fx({ kind: 'SHIELD', who: names[p]!, big: 'Shield', text: !wild ? 'Blocks the next attack' : tricky && !rules.hp ? `Stops the next ${shield[p] === 2 ? '2 attacks' : 'attack'}` : rules.hp ? `Takes ${holds} off the next attack` : 'Takes a heart off the next attack', say: '' });
    return true;
  };
  /** A "?" on the board. */
  const surprise = (p: number) => {
    const roll = rand();
    if (rand() < WILD.good) {
      if (roll < 0.15) find(p, EPIC_CHANCE.chest);
      else if (!(roll < 0.45 && mend(p)) && !(roll < 0.7 && guard(p))) arm(p, pickOne(rand, WEAPONS));
    } else if (roll < 0.4 && (shield[p] || weapon[p])) {
      const what = shield[p] ? 'shield' : WEAPON_NAME[weapon[p]!].toLowerCase();
      [shield[p], weapon[p]] = [0, shield[p] ? weapon[p]! : null];
      fx({ kind: 'TRAP', who: names[p]!, big: 'Broken', text: `Your ${what} is gone`, say: '', icon: 'broken-shield' });
    } else if (roll < 0.6 && !poison[p]) poisoned(p);
    else if (roll < 0.8 && !cursed[p]) curse(p);
    else if (!bleed(p, 'A bad surprise', 'uncertainty')) curse(p);
  };
  const lose = (i: number, r: Relic) => {
    relics[i]!.splice(relics[i]!.indexOf(r), 1);
    if (r === 'AMULET') [max[i], life[i]] = [max[i]! - heart, Math.min(life[i]!, max[i]! - heart)];
  };
  /** A rare item for somebody, or even an epic one. */
  const find = (p: number, epicChance: number) => {
    const free = epics.filter((r) => !relics.some((own) => own.includes(r)));
    give(p, pickOne(rand, free.length > 0 && rand() < epicChance ? free : rares));
  };
  /** A new weapon. With all slots full it takes the place of the oldest one that is not in use. */
  const equip = (p: number, a: Arm) => {
    if (arms[p]!.length >= SLOTS) arms[p]!.splice(arms[p]!.findIndex((x) => x !== hand[p]), 1);
    arms[p]!.push(a);
    if (tricky) hand[p] ??= a;
    fx({ kind: 'RARE', who: `${names[p]}: a new weapon`, big: ARM[a].name, text: ARM[a].text, say: 'A new weapon', icon: ARM[a].icon });
  };
  /** What a rare chest holds: every second time a weapon. */
  const treasure = (p: number) => {
    const unowned = ARMS.filter((a) => !arms[p]!.includes(a));
    if (wild && unowned.length && rand() < 0.5) equip(p, pickOne(rand, unowned));
    else find(p, EPIC_CHANCE.guarded);
  };
  const give = (p: number, r: Relic) => {
    const { name, text, icon } = RELIC[r];
    const epic = epics.includes(r);
    relics[p]!.push(r);
    if (r === 'AMULET') [max[p], life[p]] = [max[p]! + heart, life[p]! + heart];
    fx({ kind: epic ? 'EPIC' : 'RARE', who: names[p]!, big: name, text, say: epic ? 'An epic item' : 'A rare item', icon });
  };
  const mend = (p: number): boolean => {
    const weakest = names.map((_, i) => i).filter((i) => life[i]! < max[i]!).sort((a, b) => life[a]! - life[b]! || Number(b === p) - Number(a === p))[0];
    if (weakest === undefined) return false;
    const was = life[weakest]!;
    life[weakest] = Math.min(max[weakest]!, was + heart);
    if (was) fx({ kind: 'HEAL', who: names[weakest]!, big: `+${life[weakest]! - was}`, text: weakest === p ? '' : `from ${names[p]}`, say: '' });
    else fx({ kind: 'BACK', who: names[weakest]!, big: 'Back on your feet', text: `thanks to ${names[p]}`, say: '' });
    return true;
  };
  /** The next room, or the doors to it. */
  const leave = () => {
    life.forEach((k, i) => { if (!k) life[i] = heart; }); // nobody is left behind
    at++;
    const grail = relics.some((own) => own.includes('GRAIL'));
    const before = [...life];
    // The boss of a floor is dead: everybody is well again.
    const rest = rooms![at] === 'LOOT';
    names.forEach((_, i) => { life[i] = rest ? max[i]! : Math.min(max[i]!, life[i]! + heart * (count(i, 'RING') + Number(grail))); });
    if (rest) names.forEach((_, i) => { [poison[i], cursed[i]] = [false, 0]; });
    const gained = life.map((k, i) => (rest ? Number(k > before[i]!) : k - before[i]!));
    // One moment for everybody who got the same number of hearts: two rings give two.
    for (const k of new Set(gained.filter(Boolean))) {
      const healed = names.filter((_, i) => gained[i] === k);
      const from = [grail && RELIC.GRAIL, k > heart * Number(grail) && RELIC.RING].filter((r) => r !== false);
      fx({ kind: 'HEAL', who: healed.length === n && n > 1 ? 'Everybody' : healed.join(', '), big: rest ? 'Full health' : `+${k}`, text: rest ? 'The floor is yours' : from.map((r) => r.name).join(' + '), say: '', icon: rest ? undefined : from[0]!.icon });
    }
    if (rooms![at] === null) {
      const all = tricky ? (rules.steps && rules.floors! > 1 && !floor() ? FIRST_ROOMS : NEXT_ROOMS) : wild ? WILD_ROOMS : deep ? ALL_SIDE_ROOMS : SIDE_ROOMS;
      const left = pickOne(rand, all);
      doors = [left, pickOne(rand, all.filter((r) => r !== left))];
      kind = 'DOORS';
      bet = undefined;
      monster = undefined;
      turns = 1;
      return;
    }
    if (rooms![at] === 'LOOT') return walkIn('LOOT');
    enter('FIGHT');
    const { name, icon, trait } = monster!;
    if (deep && !step()) fx({ kind: 'DOOR', who: `Floor ${floor() + 1}`, big: FLOOR_NAME[floor()]!, text: `${name} blocks the way`, say: `Floor ${floor() + 1}`, icon: 'stairs' });
    else fx({ kind: 'DOOR', who: isLast() ? 'The last room' : rooms![at] === 'BOSS' ? `The boss of floor ${floor() + 1}` : `Room ${step() + 1}`, big: name, text: monster!.story ?? (trait ? `${TRAIT[trait].name}: ${TRAIT[trait].text}` : undefined) ?? (isLast() ? 'The boss' : 'Blocks the way'), say: '', icon });
  };
  /** Through a door, or to the treasure of a boss. */
  const walkIn = (k: RoomKind) => {
    if (k === 'MYSTERY') {
      const roll = rand();
      return walkIn(roll < 0.5 ? 'GAME' : roll < 0.75 ? 'TREASURE' : 'ELITE');
    }
    enter(k);
    if (tricky && k === 'GAME') {
      if (played.length === GAMES.length) played = [];
      game = pickOne(rand, GAMES.filter((g) => !played.includes(g)));
      played.push(game);
      if (game === 'CUPS') turns = standing().length;
      else if (game !== 'BET') {
        play = startGame(rand, game, n, rules.level, PRIZES);
        turns = play.left;
      }
    }
    const { name, icon } = monster ?? (game ? GAME[game] : ROOM[k]);
    fx({ kind: 'DOOR', who: `Room ${step() + 1}`, big: name, text: monster?.story ?? (game ? GAME[game] : ROOM[k]).text, say: '', icon });
  };
  /** What a mini game wins (see PRIZE). */
  const reward = (prize: number): RoomKind | 'LEAVE' => {
    if (!prize) names.forEach((_, i) => { [life[i], shield[i]] = [Math.min(max[i]!, life[i]! + heart), Math.max(shield[i]!, rules.hp ? HP.shield : 1)]; });
    return prize === 2 ? 'LOOT' : prize === 1 ? 'TREASURE' : 'LEAVE';
  };

  enter('FIGHT');
  begin(true);

  for (const d of darts) {
    if (over !== undefined) break;
    const p = current;
    if (!open) {
      open = { legIndex: 0, visitIndex: visits.length, player: p, playerId: String(p), darts: [], scoreBefore: 0, scored: 0, bust: false, checkout: false, complete: false };
      visits.push(open);
      says = [];
      fallen = [];
    }
    const visit: FfaVisit = open;
    visit.darts.push(d);
    stats[p]!.darts++;
    latest = { dart: d, visit, leg: visits };
    const seg = d.segment;
    unseen = d.x === undefined ? unseen + 1 : 0;
    landed = circle;
    let done = visit.darts.length === slots;
    let next: RoomKind | 'LEAVE' | null = null;
    /** The darts are thrown. */
    let ending = false;
    /** Takes health off the monster. */
    const wound = (i: number, wanted: number, on?: number): number => {
      let hit = Math.min(monster!.hp, wanted);
      if (monster!.parts) {
        // Without a number it is the strongest part.
        const most = Math.max(...monster!.parts.map((x) => x.hp));
        const target = monster!.parts.findIndex((x) => x.hp === most);
        const parts = monster!.parts.map((x, k): Part => {
          const hp = Math.max(0, x.hp - Math.round(wanted * (on === undefined ? Number(k === target) : reaches(x, on))));
          if (!x.hp || hp) return { ...x, hp };
          const dead = { ...x, hp, ...(nature!.heads && { back: MOODY.heads[rules.level] + 1 }) };
          cut.push(dead);
          return dead;
        });
        hit = monster!.hp - parts.reduce((sum, x) => sum + x.hp, 0);
        monster = { ...monster!, parts };
      }
      monster = { ...monster!, hp: monster!.hp - hit };
      damage[i]! += hit;
      if (i === p) visit.scored += hit;
      if (!charge || !monster.hp) return hit;
      charge = { ...charge, dealt: charge.dealt + hit };
      if (charge.dealt < charge.need || charge.flees) return hit;
      const falls = nature!.falls;
      fx({ kind: 'BLOCK', who: monster.name, big: 'Stopped', text: falls ? 'It falls: double damage, in the next turn too' : `No ${charge.name.toLowerCase()} this time`, say: 'Attack stopped' });
      charge = undefined;
      if (falls) {
        dazed = MOODY.down;
        if (strike) strike = { ...strike, dodged: true };
      }
      return hit;
    };
    /** After a wound: true when the monster is dead. Half dead, it gets angry. */
    const slain = (i: number): boolean => {
      const m = monster!;
      if (!m.hp) {
        fx({ kind: 'SLAIN', who: m.name, big: 'Slain', text: `The last hit is ${names[i]}'s`, say: 'The monster is dead', icon: m.icon });
        for (const { from, relic } of stolen) {
          relics[from]!.push(relic);
          if (relic === 'AMULET') max[from]! += heart;
        }
        for (const k of sack) k === 'HEART' ? mend(i) : k === 'SHIELD' || k === 'RUNE' ? guard(i) : k === 'CHEST' ? arm(i, pickOne(rand, WEAPONS)) : find(i, EPIC_CHANCE.chest);
        sack = [];
        if (kind === 'ELITE') treasure(i);
        return true;
      }
      if (moody) {
        const last = visit.darts.length === slots;
        for (const x of cut.splice(0)) {
          fx({ kind: 'HIT', who: x.name, big: 'Dead', text: x.back ? `It grows back after ${x.back > 2 ? `${x.back - 1} more turns` : 'the next turn'}` : 'One more to go', say: '', icon: m.icon });
          if (x.back && !m.angry && !monster!.angry) provoke(HEAD_RAGE, last, ending);
        }
        while (lines[0] && monster!.hp <= lines[0].at * full) provoke(lines.shift()!, last, ending);
        return false;
      }
      if (!m.angry && m.hp <= m.max / 2) {
        monster = { ...m, angry: true };
        if (tricky && !ending) {
          // It does not wait for the next turn: whoever makes it angry with the last dart cannot dodge.
          countered = true;
          if (safe()) attack();
          fx({ kind: 'RAGE', who: m.name, big: 'Enraged', text: visit.darts.length === slots ? `${strike!.name} at once, and you have no dart left` : `${strike!.name} at once! ${warning(strike!)}`, say: '', icon: m.icon });
        } else fx({ kind: 'RAGE', who: m.name, big: 'Enraged', text: wild ? 'Now it attacks every turn, and harder' : 'It hits harder and is harder to dodge', say: '', icon: m.icon });
      }
      return false;
    };

    if (kind === 'DOORS') {
      const side = LEFT.includes(seg) ? 0 : RIGHT.includes(seg) ? 1 : wild && !WILD_BULL.includes(seg) ? 2 : done ? Math.floor(rand() * 2) : -1;
      if (side >= 0) {
        next = side === 2 ? 'PRISON' : doors![side]!;
        done = true;
      }
    } else if (choice) {
      const prize = !arming && (kind === 'TREASURE' || kind === 'LOOT');
      const aimed = choice.options.findIndex((o) => o.segments.includes(seg));
      // In a treasure room the numbers between the things are empty; elsewhere you throw again, and after the last dart chance decides.
      const k = aimed < 0 && done && (arming || !prize) ? Math.floor(rand() * takes.length) : aimed;
      if (k >= 0) takes[k]!();
      else if (prize && (done || choice.nothing.includes(seg))) fx({ kind: 'TRAP', who: names[p]!, big: 'Nothing', text: 'Your hands stay empty', say: '', icon: 'cobweb' });
      done ||= k >= 0 || (prize && choice.nothing.includes(seg));
    } else if (bet) {
      visit.scored += dartPoints(d);
      bet = { ...bet, scored: Math.min(bet.points, bet.scored + dartPoints(d)) };
      if (bet.scored >= bet.points) {
        done = true;
        fx({ kind: 'WON', who: `${bet.points} points`, big: 'You did it', text: bet.prize, say: 'You win the bet' });
        next = reward(PRIZE.findIndex((x) => x.name === bet!.prize));
      }
    } else if (play) {
      const after = playDart(play, seg, rand, rules.level, PRIZES);
      play = after.play;
      const prize = play.id === 'LUCK' ? play.done - 1 : 1;
      if (after.end === 'WON') {
        done = true;
        fx({ kind: 'WON', who: GAME[play.id].name, big: 'You did it', text: PRIZES[prize]!, say: 'You win the game' });
        next = reward(prize);
      } else if (after.end) {
        done = true;
        fx({ kind: 'TRAP', who: GAME[play.id].name, big: 'All gone', text: `${names[p]} misses`, say: 'You lose the game', icon: GAME[play.id].icon });
        next = 'LEAVE';
      } else if (after.hit) fx({ kind: 'HIT', who: names[p]!, big: play.id === 'LUCK' ? PRIZES[prize]! : `${play.done} of ${play.need}`, text: play.id === 'LUCK' ? 'Go on, or stop here' : '', say: '', icon: GAME[play.id].icon });
    } else if (circle) {
      // This dart does nothing else.
      const { name, left } = circle;
      const band = bandAt(circle, d);
      circle = undefined;
      const amount = band ? band.damage : life[p]! > left ? life[p]! - left : life[p]!;
      if (!amount) fx({ kind: 'DODGE', who: names[p]!, big: 'Unharmed', text: `${name}: close enough`, say: '', icon: monster!.icon });
      else {
        const lost = hurt(p, { name, damage: amount, everyone: false, zone: [], dodged: false }, amount);
        if (lost) fx({ kind: 'HURT', who: names[p]!, big: `-${lost}`, text: band ? name : `${name}: off the board`, say: '', icon: monster!.icon });
      }
      done ||= !life[p];
    } else if (tricky && ground.some((g) => g.segment === seg && g.kind === 'LOCK')) {
      // Whatever lies there has to wait for the next dart.
      ground = ground.filter((g) => g.segment !== seg);
      combo = undefined;
      const under = items.find((x) => x.segment === seg);
      fx({ kind: 'BLOCK', who: names[p]!, big: 'Unlocked', text: !safe() && strike!.zone.includes(seg) ? 'Now hit it again to dodge' : under ? `Now the ${ITEM[under.kind].label.toLowerCase()} is free` : 'Now it counts again', say: '', icon: GROUND_LOOK.LOCK.icon });
    } else {
      if (rune[p]) {
        rune[p] = false;
        // With hearts a single stops one, a double two and a triple three.
        const holds = rules.hp ? dartPoints(d) : seg === 50 ? 2 : d.multiplier;
        const now = strike?.special === 'MAGIC' && !strike.dodged;
        if (now) strike = { ...strike!, block: Math.max(strike!.block ?? 0, holds) };
        else shield[p] = Math.max(shield[p]!, holds);
        fx({ kind: holds ? 'SHIELD' : 'TRAP', who: names[p]!, big: holds ? `Shield ${holds}` : 'No shield', text: holds ? `Takes ${rules.hp ? holds : holds > 1 ? `${holds} hearts` : 'a heart'} off the ${now ? strike!.name.toLowerCase() : 'next attack'}` : 'The magic is gone', say: '', icon: 'magic-shield' });
      }
      if (strike && !strike.dodged && strike.zone.includes(seg)) {
        const due = strike.left ?? 1;
        const dodges = rules.spares ? d.multiplier : 1;
        const left = Math.max(0, due - dodges);
        strike = { ...strike, left, dodged: !left };
        const kept = Math.min(2, spare[p]! + Math.max(0, dodges - due)) - spare[p]!;
        spare[p]! += kept;
        if (dodges > 1) fx({ kind: 'DODGE', who: names[p]!, big: dodges > 2 ? 'Triple dodge' : 'Double dodge', text: kept ? `${kept > 1 ? 'Two' : 'One'} kept for the next attack${kept > 1 ? 's' : ''}` : due > 1 ? 'Both strikes miss' : 'The attack misses', say: '' });
        else fx({ kind: 'DODGE', who: names[p]!, big: left ? 'One more' : 'Dodged', text: left ? 'It strikes twice: dodge again' : strike.everyone ? `${names[p]} saves the team from the ${strike.name.toLowerCase()}` : `The ${strike.name.toLowerCase()} misses`, say: '' });
      }
      const boom = !!combo && combo.step === 2 && combo.zone.includes(seg);
      if (combo) {
        const zone = !boom && combo.zone.includes(seg) ? freeRun(level.zone, [...(strike?.zone ?? []), ...combo.zone, ...items.map((x) => x.segment), ...slips()]) : [];
        combo = zone.length ? { step: combo.step + 1, zone } : undefined;
      }
      const under = ground.find((g) => g.segment === seg);
      if (under) ground = ground.filter((g) => g !== under);
      const shut = under?.kind === 'LOCK';
      if (shut) fx({ kind: 'BLOCK', who: names[p]!, big: 'Unlocked', text: 'The next dart there counts again', say: '', icon: 'padlock' });
      else if (under) bleed(p, 'The fire burns you', 'small-fire', tricky && rules.hp ? POISON_HP : heart);
      const small = minions.find((m) => m.segment === seg);
      if (small) {
        const left = small.hp - d.multiplier;
        minions = minions.flatMap((m) => (m !== small ? m : left > 0 ? { ...m, hp: left } : []));
        const wards = minions.filter((m) => m.ward).length;
        if (left <= 0 && small.ward) {
          if (!wards) calm();
          fx({ kind: 'HIT', who: names[p]!, big: 'Out', text: wards ? `${wards} more to go` : `Now you can hurt the ${monster!.name.toLowerCase()} again`, say: '', icon: small.icon });
        } else if (left <= 0) {
          fx({ kind: 'HIT', who: names[p]!, big: 'Killed', text: `The ${small.name.toLowerCase()} is gone: ${WILD.squash} damage`, say: '', icon: small.icon });
          wound(p, WILD.squash, seg);
        }
      }
      // A double or a triple does more with some weapons.
      if (monster && d.multiplier > 1 && hand[p] === 'BLOOD' && life[p]! < max[p]! && !visit.darts.slice(0, -1).some((x) => x.multiplier > 1)) {
        const was = life[p]!;
        life[p] = Math.min(max[p]!, was + heart);
        fx({ kind: 'HEAL', who: names[p]!, big: `+${life[p]! - was}`, text: ARM.BLOOD.name, say: '', icon: ARM.BLOOD.icon });
      }
      if (monster && d.multiplier > 1 && hand[p] === 'MACE' && strike && !strike.dodged) {
        strike = { ...strike, left: 0, dodged: true };
        fx({ kind: 'DODGE', who: names[p]!, big: 'Stunned', text: `The ${monster.name.toLowerCase()} cannot attack`, say: '', icon: ARM.MACE.icon });
      }
      const item = items.find((x) => x.segment === seg && (!x.ring || x.ring === d.multiplier));
      const weak = item?.kind === 'WEAK';
      const trait = weak ? undefined : monster?.trait;
      // It is somewhere else, or its skin is too thick.
      const wide = tricky && slips().includes(seg);
      if (wide && !item && !visit.darts.slice(0, -1).some((x) => slips().includes(x.segment))) fx({ kind: 'DODGE', who: monster!.name, big: 'Missed', text: gone ? 'It is not there this turn' : aloft ? 'It is in the air: only the top half reaches it' : minions.some((m) => m.ward) ? 'The candles protect it' : monster!.parts ? `Only the ${((w = '') => (w === 'odd' || w === 'even' ? `${w} numbers hit` : `${w} half hits`))(spot(slips())?.where)} it now` : `Only the ${side ? 'left' : 'right'} half hits it`, say: '', icon: monster!.icon, bad: true });
      const points = shut || wide || (tricky && nature?.skin && visit.darts.length === 1) ? 0 : trait === 'MIST' && seg < 10 ? 0 : trait === 'ARMOR' && seg <= 20 && d.multiplier === 1 ? Math.floor(seg / 2) : dartPoints(d);
      if (monster && (points || boom || !monster.hp)) {
        const arm = weapon[p];
        weapon[p] = null;
        const tenths = 10 + 2 * count(p, 'DAGGER') + relics.flat().filter((r) => r === 'BANNER').length;
        const strong = points * (weak ? 3 + count(p, 'EYE') : 1) * (arm === 'SWORD' ? 2 : 1) * (count(p, 'SLAYER') ? 2 : 1) * (dazed ? 2 : 1);
        const thunder = d.multiplier > 1 && count(p, 'HAMMER') > 0;
        const factor = armFactor(hand[p], d, visit.darts.slice(0, -1), monster.angry, rand);
        const hit = wound(p, Math.floor((strong * tenths * factor) / 10) + (arm === 'BOMB' ? 50 : 0) + (thunder ? 40 : 0) + (boom ? Math.max(80, Math.round(monster.max * WILD.comboHit)) : 0), seg);
        if (weak || arm || thunder || boom) fx({ kind: boom ? 'COMBO' : 'CRIT', who: names[p]!, big: `-${hit}`, text: [boom && 'Combo! 3 out of 3', weak && 'Weak spot', arm && WEAPON_NAME[arm], thunder && RELIC.HAMMER.name].filter(Boolean).join(' + '), say: boom ? 'Combo' : '', icon: monster.icon });
        if (arm === 'FANGS' && life[p]! < max[p]!) {
          const was = life[p]!;
          life[p] = Math.min(max[p]!, was + heart);
          fx({ kind: 'HEAL', who: names[p]!, big: `+${life[p]! - was}`, text: 'The fangs drink it', say: '' });
        }
        if (slain(p)) {
          done = true;
          if (isLast()) over = true;
          else next = 'LEAVE';
        }
      }
      if (item && item.kind !== 'WEAK' && over === undefined) {
        let used = true;
        if (item.kind === 'RARE') treasure(p);
        else if (item.kind === 'ALTAR') {
          used = life[p]! > heart; // never the last heart
          if (used) {
            life[p]! -= heart;
            find(p, EPIC_CHANCE.chest);
          }
        } else if (item.kind === 'MYSTERY') surprise(p);
        else if (item.kind === 'JEWEL') find(p, EPIC_CHANCE.guarded);
        else if (item.kind === 'RISK') {
          if (d.multiplier > 1) find(p, EPIC_CHANCE.guarded);
          else used = bleed(p, 'Only a double or a triple opens it', 'skull-crossed-bones');
        } else if (item.kind === 'FRAGILE') used = d.multiplier > 1 ? bleed(p, 'The glass heart breaks', 'broken-heart') : mend(p);
        else if (item.kind === 'RUNE') {
          rune[p] = true;
          fx({ kind: 'SHIELD', who: names[p]!, big: 'Magic shield', text: rules.hp ? 'Your next dart: its points are your shield' : 'Your next dart: single 1, double 2, triple 3 hearts', say: '', icon: 'magic-shield' });
        } else if (item.kind === 'CURE') {
          [poison[p], sick] = [false, false];
          items = items.filter((x) => x.kind !== 'CURE');
          fx({ kind: 'CURE', who: names[p]!, big: 'Cured', text: 'The poison is gone', say: '' });
        } else if (item.kind === 'ALARM') {
          // The turn is over, and even a dodge does not help.
          if (next !== 'LEAVE') {
            done = true;
            if (tricky && monster && safe()) attack();
            else if (!strike || strike.dodged) strike = { ...aim(), left: 1 };
            fx({ kind: 'ALARM', who: names[p]!, big: 'Alarm', text: 'Your turn is over, and it attacks', say: '' });
          }
        } else if (item.kind === 'CHEST' && wild && d.multiplier === 1 && rand() < (nature?.fake ? 0.5 : WILD.mimic) && bleed(p, 'The chest bites', 'mimic-chest')) used = true;
        else if (item.kind === 'CHEST' && deep && (d.multiplier > 1 || rand() < RARE_CHANCE * 2 ** count(p, 'CLOVER'))) find(p, EPIC_CHANCE.chest);
        else if (item.kind === 'CHEST') {
          arm(p, pickOne(rand, WEAPONS));
        } else if (item.kind === 'HEART') used = mend(p);
        else used = guard(p);
        if (used) items = items.filter((x) => x !== item);
      }
    }
    if (nature?.swift) side = 1 - side;
    if (!done) {
      if (!tricky || !monster || arming) continue;
      if (visit.darts.length === trickAt) surpriseTurn();
      else if (monster.angry && !gone && !countered && safe() && rand() < TRICKY.counter[rules.level]) {
        countered = true;
        attack();
        fx({ kind: 'RAGE', who: monster.name, big: strike!.name, text: `It strikes again. ${warning(strike!)}`, say: '', icon: monster.icon });
      }
      continue;
    }

    ending = true;
    // The end of the turn: first the poison, then the monster strikes, unless it was dodged or is dead.
    if (slots === 2) cursed[p] = Math.max(0, cursed[p]! - 1);
    if (sick && poison[p] && !next && over === undefined) {
      if (count(p, 'MEDICINE')) {
        lose(p, 'MEDICINE');
        poison[p] = false;
        fx({ kind: 'CURE', who: names[p]!, big: 'Cured', text: 'The medicine is used up', say: '', icon: RELIC.MEDICINE.icon });
      } else {
        const amount = rules.hp ? POISON_HP : 1;
        fx({ kind: 'POISON', who: names[p]!, big: `-${Math.min(amount, life[p]!)}`, text: 'The poison works', say: '' });
        drop(p, amount);
      }
    }
    if (strike && !strike.dodged && strike.special !== 'CRUSH' && strike.special !== 'MAGIC' && spare[p] && !next && over === undefined) {
      const used = Math.min(spare[p]!, strike.left ?? 1);
      const left = (strike.left ?? 1) - used;
      spare[p]! -= used;
      strike = { ...strike, left, dodged: !left };
      fx({ kind: 'DODGE', who: names[p]!, big: 'Spare dodge', text: left ? 'But it strikes twice' : 'The attack misses', say: '' });
    }
    // Something else stopped the magic: the shield is for the next attack.
    if (strike?.block && (strike.dodged || next)) shield[p] = Math.max(shield[p]!, strike.block);
    if (strike && !strike.dodged && !next && over === undefined) {
      const s = strike;
      const aimed = s.everyone ? standing() : [p].filter((i) => life[i]);
      const before = aimed.map((i) => life[i]!);
      const crit = s.upTo !== undefined && rand() < HP.crit;
      let amount = s.damage * (s.left ?? 1);
      if (s.upTo !== undefined) {
        amount = 0;
        for (let k = s.left ?? 1; k > 0; k--) amount += s.damage + Math.floor(rand() * (s.upTo - s.damage + 1));
        if (crit) amount = Math.round(amount * 1.5);
      }
      const lost = aimed.map((i) => hurt(i, s, amount));
      const hit = aimed.filter((_, k) => lost[k]);
      const wounded = aimed.filter((i, k) => life[i]! < before[k]!);
      const robbed = monster?.trait === 'THIEF' ? hit.filter((i) => weapon[i] || (wild && relics[i]!.length)) : [];
      robbed.forEach((i) => {
        // A wild thief takes an item that lasts, and drops it when it dies.
        const relic = wild && !weapon[i] ? pickOne(rand, relics[i]!) : undefined;
        if (relic) {
          lose(i, relic);
          stolen.push({ from: i, relic });
        } else weapon[i] = null;
      });
      const drunk = monster?.trait === 'DRAIN' && wounded.length ? Math.min(monster.max - monster.hp, Math.round(monster.max / 10)) : 0;
      if (drunk) monster = { ...monster!, hp: monster!.hp + drunk };
      if (hit.length) {
        const who = hit.length > 1 && hit.length === standing().length ? 'Everybody' : hit.map((i) => names[i]).join(', ');
        const most = Math.max(...lost);
        const text = [crit ? `Critical ${s.name.toLowerCase()}` : s.name, lost.some((k) => k && k < most) && 'less with a shield', robbed.length && (stolen.length ? `steals the ${RELIC[stolen.at(-1)!.relic].name.toLowerCase()}` : 'weapon stolen'), drunk && `it heals ${drunk}`].filter(Boolean).join(' · ');
        fx({ kind: 'HURT', who, big: `-${most}`, text, say: '', icon: monster?.icon });
        if (s.special === 'POISON') hit.filter((i) => !poison[i]).forEach(poisoned);
        if (s.special === 'CURSE') hit.forEach(curse);
      }
      for (const i of wounded) {
        const thorns = monster?.hp ? Math.min(monster.hp, 30 * count(i, 'THORNS')) : 0;
        if (!thorns) continue;
        wound(i, thorns);
        fx({ kind: 'CRIT', who: names[i]!, big: `-${thorns}`, text: RELIC.THORNS.name, say: '', icon: RELIC.THORNS.icon });
        if (!slain(i)) continue;
        if (isLast()) over = true;
        else next = 'LEAVE';
      }
    }
    if (monster && !arming && !next && over === undefined) {
      minions = minions.map((m) => (m.ward ? m : { ...m, left: m.left - 1 }));
      minions.filter((m) => m.left <= 0).forEach(avenge);
      if (moody) {
        if (aloft && !--aloft) calm();
        if (inked && !--inked) calm();
        dazed = nature!.tires && strike && !dazed ? 1 : Math.max(0, dazed - 1);
        for (const x of monster.parts ?? []) {
          if (!x.back) continue;
          const back = x.back - 1;
          // Weaker every time, so that the fight ends.
          const hp = back ? 0 : Math.max(5, Math.round(x.max * MOODY.back));
          const parts: Part[] = monster.parts!.map((y) => (y.name !== x.name ? y : back ? { ...y, back } : { name: y.name, hits: y.hits, hp, max: hp }));
          monster = { ...monster, parts, hp: monster.hp + hp };
          if (!back) fx({ kind: 'TRAP', who: monster.name, big: 'It grows back', text: `The ${x.name.toLowerCase()}, with ${hp} health`, say: '', icon: monster.icon });
        }
      }
      if (charge) charge = { ...charge, left: charge.left - 1 };
      if (charge?.flees && !charge.left) {
        charge = undefined;
        next = 'LEAVE';
        fx({ kind: 'TRAP', who: monster.name, big: 'Got away', text: stolen.length || sack.length ? 'With everything it stole' : 'But with empty hands', say: '', icon: 'sprint' });
      } else if (charge && !charge.left) {
        const { name, damage: amount } = charge;
        charge = undefined;
        fx({ kind: 'HURT', who: 'Everybody', big: `-${amount}`, text: `${name}: nobody stopped it`, say: '', icon: monster.icon });
        standing().forEach((i) => hurt(i, { name, damage: amount, everyone: true, zone: [], dodged: false }, amount));
      }
    }
    if (fallen.length && over === undefined) {
      for (const i of fallen) {
        const reader = standing().find((a) => count(a, 'BOOK'));
        if (reader === undefined || next) break; // the next room gets everybody up anyway
        lose(reader, 'BOOK');
        life[i] = heart;
        fx({ kind: 'BACK', who: names[i]!, big: 'Back from the dead', text: `${names[reader]} reads the book of the dead`, say: '', icon: RELIC.BOOK.icon });
      }
      if (!standing().length && !next) {
        over = false;
        fx({ kind: 'LOST', who: monster?.name ?? 'The dungeon', big: 'Defeat', text: 'Everybody is down', say: 'Everybody is down', icon: monster?.icon ?? 'dungeon-gate' });
      }
    }
    // Choosing weapons is before the first round.
    const armed = arming > 0;
    if (armed) arming--;
    else turns--;
    if (bet) bet = { ...bet, left: turns };
    let fresh = false;
    if (over === undefined) {
      if (bet && !turns && !next) fx({ kind: 'TRAP', who: `${bet.points - bet.scored} points short`, big: 'Too late', text: 'You get nothing', say: 'You lose the bet', icon: 'podium' });
      if (play && !turns && !next) {
        // Out of time: double or nothing still pays what was won so far.
        const paid = play.id === 'LUCK' && play.done > 0;
        fx(paid ? { kind: 'WON', who: GAME[play.id].name, big: 'Time is up', text: PRIZES[play.done - 1]!, say: 'You win the game' } : { kind: 'TRAP', who: `${play.done} of ${play.need}`, big: 'Too late', text: 'You get nothing', say: 'You lose the game', icon: GAME[play.id].icon });
        if (paid) next = reward(play.done - 1);
      }
      if (!next && turns <= 0 && !monster && kind !== 'DOORS') next = 'LEAVE';
      if (next === 'LEAVE') leave();
      else if (next) {
        if (kind === 'DOORS') rooms![at] = next;
        walkIn(next);
      }
      if (next || (armed && !arming)) fresh = true;
      else if (turns <= 0) {
        [turns, fresh] = [standing().length, true];
        if (monster?.trait === 'REGEN') monster = { ...monster, hp: Math.min(monster.max, monster.hp + Math.round(monster.max * 0.04)) };
      }
      do current = (current + 1) % n; while (!life[current] || (arming && !choosesArm(current)));
      begin(fresh);
    }
    visit.complete = true;
    // Short, and without names: only the big moments, else the points.
    visit.call = [...new Set(says)].join('. ') || (visit.scored ? String(visit.scored) : '');
    stats[p]!.highestVisit = Math.max(stats[p]!.highestVisit, visit.scored);
    lastVisit[p] = { scored: visit.scored, bust: false };
    if (over !== undefined) {
      // A win is everybody's: it ends like a won match. After a defeat there is nothing to play a song for.
      visit.checkout = visit.ends = visit.matchShot = visit.song = over;
      if (over) visit.call = 'The monster is dead. You win!';
    }
    open = null;
  }

  stats.forEach((s, i) => {
    s.points = damage[i]!;
    s.average = s.darts ? Math.round((s.points / s.darts) * 300) / 100 : 0;
  });
  const best = names.map((_, i) => i).sort((a, b) => damage[b]! - damage[a]!);
  const winner = over === undefined ? null : best[0]!;
  const done = visits.filter((v) => v.complete).at(-1);
  const on = deep && rooms ? { n: floor() + 1, of: rules.floors!, name: FLOOR_NAME[floor()]! } : undefined;
  const title = on ? `Floor ${on.n} of ${on.of}, room ${step() + 1}` : rooms ? `Room ${at + 1} of ${rooms.length}` : boss.name;
  /** With floors, the map shows the one the team is on. */
  const map = on ? rooms!.slice(at - step(), at - step() + FLOOR!.length) : rooms;
  /** Under the ink everything looks the same, except what has to help right now. */
  const shown = circle ? [] : inked ? items.map((x): BoardItem => (x.extra ? x : { kind: 'INK', segment: x.segment })) : items;
  const aims: ColouredAim[] = kind === 'DOORS'
    ? [...[LEFT, RIGHT].flatMap((half, side) => lit(half, DOOR_COLOR[side]!)), ...(wild ? lit(WALL, PRISON_COLOR) : [])]
    : choice ? choice.options.flatMap((o) => lit(o.segments, o.color))
      : play ? play.targets.flatMap((t) => lit(t.segments, t.color))
      : circle ? []
      : [...lit(minions.map((m) => m.segment), MINION_COLOR), ...ground.map(({ segment, kind: k }): ColouredAim => ({ segment, ring: 0, color: GROUND_LOOK[k].color })), ...(strike && !strike.dodged ? lit(strike.zone, DODGE_COLOR) : []), ...(combo ? lit(combo.zone, COMBO_COLOR) : []), ...itemAims(shown)];
  const hint = kind === 'DOORS' ? wild ? 'Choose a door, left or right' : `Choose a door: left half ${ROOM[doors![0]].name}, right half ${ROOM[doors![1]].name}`
    : choice ? choice.title
      : bet ? `${bet.points - bet.scored} more points in ${bet.left} visit${bet.left === 1 ? '' : 's'}`
      : play ? play.id === 'RATS' ? `Hit the rats: ${play.need - play.done} to go` : `Hit ${or(play.targets[0]!.segments)}${play.targets[1] ? ', or stop on the left side' : ''}`
        : circle ? `${circle.name}! First dart: as close to ${RING_AIM[circle.at].label} as you can`
        : combo?.step ? `Combo ${combo.step} of 3! Now hit ${or(combo.zone)}`
          : strike && !strike.dodged && strike.special === 'CRUSH' ? `${strike.name}! ${shield[current] ? 'Your shield will stop it' : 'Nobody can dodge it: hit a shield'}`
          : strike && !strike.dodged && strike.special === 'MAGIC' ? `${strike.name}! ${rune[current] ? `Now the next dart: ${rules.hp ? 'its points are your shield' : 'single 1, double 2, triple 3 hearts'}` : strike.block ? `Your magic shield takes ${strike.block} off it` : `Hit a magic shield on ${or(vital())}`}`
          : strike && !strike.dodged ? `${strike.name}${strike.everyone ? ' at everybody' : ''}! Hit ${or(strike.zone)}${strike.left === 2 ? ' twice' : ''}${spare[current] ? ', or use a spare dodge' : ' to dodge'}`
            : combo ? `Combo! Hit ${or(combo.zone)}, then follow it with all three darts`
              : tricky && sick ? `Hit ${or(items.filter((x) => x.kind === 'CURE').map((x) => x.segment))} to cure the poison`
              : gone ? 'It is gone for this turn: take what you need'
              : minions.some((m) => m.ward) ? 'Put out the candles: nothing else hurts it'
              : charge?.flees ? 'It runs away: stop it now'
              : dazed ? 'Double damage: hit it now'
              : aloft ? 'It is in the air: hit the top half of the board'
              : tricky && nature?.skin && !open?.darts.length ? 'The first dart bounces off: take something with it'
              : monster ? (strike ? 'Dodged! Now strike back' : 'No attack coming: every point is damage') : ROOM[kind].text;
  return {
    champion: winner,
    finishers: [winner === null ? [] : best],
    finished: [],
    playOn: null,
    leg: 0,
    remaining: each(Infinity),
    legsWon: each(0),
    current: winner ?? current,
    visit: open?.darts ?? [],
    lastVisit,
    legWinners: [],
    winner,
    stats,
    legs: [visits],
    latest,
    lastCompleted: done ? { visit: done, leg: visits } : null,
    pendingStart: (!!config.wheel && !config.wheelDone) || !!config.bullOff,
    scores: life.map((k, i) => (!k ? 'DOWN' : rules.hp ? k : hearts(k, max[i]!))),
    // What three misses would take: at the doors the first one already decides.
    slots: wild && kind === 'DOORS' ? (open?.darts.length ?? 0) + 1 : slots,
    hint: winner === null ? hint : undefined,
    aims,
    items: shown,
    gear: names.map((_, i): Gear[] => [...(weapon[i] ? [weapon[i]!] : []), ...(shield[i] ? ['SHIELD' as const] : []), ...(spare[i] ? ['DODGE' as const] : []), ...(rune[i] ? ['RUNE' as const] : []), ...(poison[i] ? ['POISON' as const] : []), ...(cursed[i] ? ['CURSE' as const] : [])]),
    boss: {
      title, kind, monster: monster && moody ? { ...monster, lines: nature?.heads ? (monster.angry ? [] : [{ text: 'Kill a head, and the others strike at once' }]) : lines.map((m) => ({ at: Math.floor(m.at * full), text: m.next })) } : monster, strike, doors, rooms: map, at: step(), won: over, damage, ...(deep && { relics, floor: on }),
      ...(wild && { choice, bet, combo, minions, ground, charge, circle, landed, arms: arms.map((own, i) => ({ own, hand: hand[i] })) }), ...(rules.hp && { health: life.map((now, i) => ({ now, max: max[i]! })) }), ...((rules.hp || tricky) && { block: shield }), ...(rules.spares && { spare }),
      ...(tricky && { slips: monster && !choice && !minions.some((m) => m.ward) ? [...slips()] : [], ...(moody && { dazed: dazed > 0 }), gone: gone && !!monster && !choice, game: game && GAME[game], play, news: rules.steps && rooms && monster ? order.filter((s) => stepAt(s, rules.floors!, order) === fights()) : [] }),
    },
  };
}

export const BOSS_WEAPON: Record<Weapon, string> = {
  SWORD: 'Your next hit does double damage',
  BOMB: 'Your next hit does 50 more',
  FANGS: 'Your next hit gives you a heart',
};
