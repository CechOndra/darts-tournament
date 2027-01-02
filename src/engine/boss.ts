import { seededRandom } from './cardPool.ts';
import type { FfaConfig, FfaDart, FfaPlayerStats, FfaView, FfaVisit } from './ffa.ts';
import { hearts, itemAims, pickOne, placeItems, WEAPON_NAME, WEAPONS, type BoardItem, type ColouredAim, type FxEvent, type Gear, type ItemKind, type Weapon } from './ffaFx.ts';
import { EPIC_CHANCE, EPICS, RARE_CHANCE, RARES, RELIC, type Relic } from './relics.ts';
import { dartPoints } from './scoring.ts';

/**
 * The monster game: everybody together against a monster, or through a dungeon full of them.
 * Every point is damage, the weak spot counts three times. Before a turn the monster may aim at the thrower (or at all):
 * one dart in the blue numbers dodges it. Chests give weapons, hearts heal whoever needs it most, shields block.
 * Out of hearts is out of the fight until a heart or the next room; the team loses when everybody is down.
 * Chests can also hold rare items (relics.ts) that work for the rest of the run.
 */
export interface BossRules {
  dungeon: boolean;
  /** 1 easy, 2 normal, 3 hard: how often and how hard it strikes, and how small the numbers to dodge are. */
  level: 1 | 2 | 3;
  /** Hearts per player. */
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
}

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
export interface Monster { id: string; name: string; icon: string; color: string; /** A strike at one player, at everybody, and a heavy one. */ moves: [string, string, string]; trait?: Trait }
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
export const BOSSES: Monster[] = [
  { id: 'dragon', name: 'Dragon', icon: 'spiked-dragon-head', color: '#ef4444', moves: ['Tail swipe', 'Fire breath', 'Bite'], trait: 'FURY' },
  { id: 'hydra', name: 'Hydra', icon: 'hydra', color: '#22c55e', moves: ['Snap', 'Poison cloud', 'Three heads'], trait: 'REGEN' },
  { id: 'kraken', name: 'Kraken', icon: 'giant-squid', color: '#06b6d4', moves: ['Tentacle', 'Tidal wave', 'Crush'], trait: 'THIEF' },
  { id: 'demon', name: 'Demon lord', icon: 'diablo-skull', color: '#d946ef', moves: ['Hellfire', 'Meteor shower', 'Soul grab'], trait: 'SWARM' },
];

export type RoomKind = 'FIGHT' | 'TREASURE' | 'REST' | 'VAULT' | 'ELITE' | 'ALTAR' | 'LOOT';
export const ROOM: Record<RoomKind, { name: string; icon: string; text: string }> = {
  FIGHT: { name: 'Monster', icon: 'crossed-swords', text: 'Take it down' },
  TREASURE: { name: 'Treasure room', icon: 'open-treasure-chest', text: 'One turn each: grab a weapon' },
  REST: { name: 'Campfire', icon: 'campfire', text: 'One turn each: every heart heals somebody' },
  VAULT: { name: 'Trapped vault', icon: 'dungeon-gate', text: 'One turn each: dodge the trap, grab the loot' },
  ELITE: { name: 'Elite monster', icon: 'horned-skull', text: 'The last hit wins a rare item' },
  ALTAR: { name: 'Dark altar', icon: 'star-altar', text: 'One turn each: an altar takes a heart and gives a rare item' },
  LOOT: { name: 'Boss treasure', icon: 'jewel-crown', text: 'One turn each: a rare chest is waiting' },
};
const SIDE_ROOMS: RoomKind[] = ['TREASURE', 'REST', 'VAULT'];
const ALL_SIDE_ROOMS: RoomKind[] = [...SIDE_ROOMS, 'ELITE', 'ALTAR'];
const ROOM_ITEMS: Record<RoomKind, ItemKind[]> = {
  FIGHT: ['CHEST', 'HEART', 'SHIELD'], ELITE: ['CHEST', 'HEART', 'SHIELD'], TREASURE: ['CHEST', 'CHEST', 'CHEST', 'SHIELD'], REST: ['HEART', 'HEART', 'HEART', 'HEART'],
  VAULT: ['CHEST', 'CHEST', 'HEART', 'SHIELD'], ALTAR: ['ALTAR', 'ALTAR', 'ALTAR', 'HEART'], LOOT: ['RARE', 'CHEST', 'CHEST', 'HEART', 'HEART'],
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
/** Old rules only. */
const dungeonRooms = (length: 1 | 2 | 3): number => length * 2 + 1;

/** The numbers around the board, and the two halves for the doors (20 and 3 are the wall between them). */
const AROUND = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const RIGHT = AROUND.slice(1, 10);
const LEFT = AROUND.slice(11);
export const DOOR_COLOR = ['#fb923c', '#34d399'] as const;
export const DODGE_COLOR = '#38bdf8';

export interface Strike { name: string; damage: number; everyone: boolean; zone: number[]; dodged: boolean }
export interface BossView {
  title: string;
  kind: RoomKind | 'DOORS';
  monster?: Monster & { hp: number; max: number; angry: boolean };
  /** The rare items of every player (missing in games from before them). */
  relics?: Relic[][];
  floor?: { n: number; of: number; name: string };
  strike?: Strike;
  /** Left and right, while the team chooses. */
  doors?: [RoomKind, RoomKind];
  /** The dungeon (or this floor of it) so far and to come (null = not known yet), and where the team is. */
  rooms?: (RoomKind | 'BOSS' | null)[];
  at: number;
  /** Set once it is over. */
  won?: boolean;
  damage: number[];
}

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
  const shield = each(false);
  const damage = each(0);
  /** The rules with floors, rare items and traits. */
  const deep = rules.floors !== undefined;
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
    (open!.events ??= []).push(e);
    if (e.say) says.push(e.say);
  };
  const isLast = () => !rooms || at === rooms.length - 1;
  const floor = () => (deep && rooms ? Math.floor(at / FLOOR!.length) : 0);
  const step = () => (deep ? at % FLOOR!.length : at);
  const enter = (k: RoomKind) => {
    kind = k;
    doors = undefined;
    turns = standing().length;
    monster = undefined;
    if (k !== 'FIGHT' && k !== 'ELITE') return;
    const elite = k === 'ELITE';
    const big = isLast() || rooms![at] === 'BOSS';
    const { trait, ...who } = big ? (isLast() ? boss : others[floor()]!) : pickOne(rand, at ? BIG : SMALL);
    const health = !rooms ? FIGHT_HP[rules.length] * (deep ? 1.25 : 1)
      : !deep ? (big ? DUNGEON_HP.boss : DUNGEON_HP.first + DUNGEON_HP.more * (at / 2))
        : ((big ? FLOOR_HP.boss : FLOOR_HP.first + FLOOR_HP.more * (step() / 2)) + FLOOR_HP.floor * floor()) * (elite ? FLOOR_HP.elite : 1);
    // A big team waits longer between turns, so its monsters have a little less each.
    const hp = Math.round(n ** (deep ? 0.8 : 0.9) * health / 5) * 5;
    monster = { ...who, ...(elite && { name: `Elite ${who.name.toLowerCase()}` }), ...(deep && { trait }), hp, max: hp, angry: false };
  };
  /** Before every turn: what the monster is up to, the weak spot, and what lies on the board. */
  const begin = (fresh: boolean) => {
    strike = undefined;
    if (kind === 'DOORS') return void (items = []);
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
  /** True when it only cost hearts: a strike at everybody is told once, not once per player. */
  const hurt = (i: number, s: Strike): boolean => {
    const cloaks = count(i, 'CLOAK');
    if (cloaks && rand() < 0.1 * cloaks) {
      fx({ kind: 'DODGE', who: names[i]!, big: 'Dodged', text: `The cloak hides ${names[i]}`, say: `The cloak hides ${names[i]}`, icon: RELIC.CLOAK.icon });
      return false;
    }
    if (shield[i]) {
      shield[i] = false;
      fx({ kind: 'BLOCK', who: names[i]!, big: 'Blocked', text: `The shield stops the ${s.name.toLowerCase()}`, say: `${names[i]} blocks` });
      return false;
    }
    life[i] = Math.max(0, life[i]! - s.damage);
    if (life[i]) return true;
    weapon[i] = null;
    if (count(i, 'PHOENIX')) {
      lose(i, 'PHOENIX');
      life[i] = max[i]!;
      fx({ kind: 'BACK', who: names[i]!, big: 'Phoenix', text: 'Falls, and rises with all hearts', say: `${names[i]} rises from the ashes`, icon: RELIC.PHOENIX.icon });
      return false;
    }
    const book = count(i, 'BOOK') > 0;
    relics[i] = relics[i]!.filter((r) => r !== 'BOOK');
    fx({ kind: 'DOWN', who: names[i]!, big: 'Down', text: book ? 'And the book of the dead is lost' : 'Hit a heart to help', say: `${names[i]} is down` });
    return false;
  };
  const lose = (i: number, r: Relic) => void relics[i]!.splice(relics[i]!.indexOf(r), 1);
  /** A rare item for somebody, or even an epic one. */
  const find = (p: number, epicChance: number) => {
    const epics = EPICS.filter((r) => !relics.some((own) => own.includes(r)));
    const epic = epics.length > 0 && rand() < epicChance;
    const r = pickOne(rand, epic ? epics : RARES);
    const { name, text, icon } = RELIC[r];
    relics[p]!.push(r);
    if (r === 'AMULET') [max[p], life[p]] = [max[p]! + 1, life[p]! + 1];
    fx({ kind: epic ? 'EPIC' : 'RARE', who: names[p]!, big: name, text, say: `${epic ? 'Epic! ' : ''}${names[p]} finds the ${name.toLowerCase()}`, icon });
  };
  const mend = (p: number): boolean => {
    const weakest = names.map((_, i) => i).filter((i) => life[i]! < max[i]!).sort((a, b) => life[a]! - life[b]! || Number(b === p) - Number(a === p))[0];
    if (weakest === undefined) return false;
    const was = life[weakest]!++;
    if (was) fx({ kind: 'HEAL', who: names[weakest]!, big: '+1', text: weakest === p ? `${life[weakest]} hearts` : `from ${names[p]}`, say: `${names[weakest]} heals` });
    else fx({ kind: 'BACK', who: names[weakest]!, big: 'Back on your feet', text: `thanks to ${names[p]}`, say: `${names[p]} saves ${names[weakest]}` });
    return true;
  };
  /** The next room, or the doors to it. */
  const leave = () => {
    life.forEach((k, i) => { if (!k) life[i] = 1; }); // nobody is left behind
    at++;
    const grail = relics.some((own) => own.includes('GRAIL'));
    const before = [...life];
    // The boss of a floor is dead: everybody is well again.
    const rest = rooms![at] === 'LOOT';
    names.forEach((_, i) => { life[i] = rest ? max[i]! : Math.min(max[i]!, life[i]! + count(i, 'RING') + Number(grail)); });
    const gained = life.map((k, i) => (rest ? Number(k > before[i]!) : k - before[i]!));
    // One moment for everybody who got the same number of hearts: two rings give two.
    for (const k of new Set(gained.filter(Boolean))) {
      const healed = names.filter((_, i) => gained[i] === k);
      const from = [grail && RELIC.GRAIL, k > Number(grail) && RELIC.RING].filter((r) => r !== false);
      fx({ kind: 'HEAL', who: healed.length === n && n > 1 ? 'Everybody' : healed.join(', '), big: rest ? 'All hearts' : `+${k}`, text: rest ? 'The floor is yours' : from.map((r) => r.name).join(' + '), say: '', icon: rest ? undefined : from[0]!.icon });
    }
    if (rooms![at] === null) {
      const choice = deep ? ALL_SIDE_ROOMS : SIDE_ROOMS;
      const left = pickOne(rand, choice);
      doors = [left, pickOne(rand, choice.filter((r) => r !== left))];
      kind = 'DOORS';
      monster = undefined;
      turns = 1;
      return;
    }
    if (rooms![at] === 'LOOT') return walkIn('LOOT');
    enter('FIGHT');
    const { name, icon, trait } = monster!;
    const next = `Next, the ${name.toLowerCase()}`;
    if (deep && !step()) fx({ kind: 'DOOR', who: `Floor ${floor() + 1}`, big: FLOOR_NAME[floor()]!, text: `${name} blocks the way`, say: `Floor ${floor() + 1}. ${next}`, icon: 'stairs' });
    else fx({ kind: 'DOOR', who: isLast() ? 'The last room' : rooms![at] === 'BOSS' ? `The boss of floor ${floor() + 1}` : `Room ${step() + 1}`, big: name, text: trait ? `${TRAIT[trait].name}: ${TRAIT[trait].text}` : isLast() ? 'The boss' : 'Blocks the way', say: next, icon });
  };
  /** Through a door, or to the treasure of a boss. */
  const walkIn = (k: RoomKind) => {
    enter(k);
    const { name, icon } = monster ?? ROOM[k];
    fx({ kind: 'DOOR', who: `Room ${step() + 1}`, big: name, text: ROOM[k].text, say: name, icon });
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
    }
    const visit: FfaVisit = open;
    visit.darts.push(d);
    stats[p]!.darts++;
    latest = { dart: d, visit, leg: visits };
    const seg = d.segment;
    let done = visit.darts.length === 3;
    let next: RoomKind | 'LEAVE' | null = null;
    /** Takes health off the monster. */
    const wound = (i: number, hit: number) => {
      monster = { ...monster!, hp: monster!.hp - hit };
      damage[i]! += hit;
      if (i === p) visit.scored += hit;
    };
    /** After a wound: true when the monster is dead. Half dead, it gets angry. */
    const slain = (i: number): boolean => {
      const m = monster!;
      if (!m.hp) {
        fx({ kind: 'SLAIN', who: m.name, big: 'Slain', text: `The last hit is ${names[i]}'s`, say: `The ${m.name.toLowerCase()} is dead`, icon: m.icon });
        if (kind === 'ELITE') find(i, EPIC_CHANCE.guarded);
        return true;
      }
      if (!m.angry && m.hp <= m.max / 2) {
        monster = { ...m, angry: true };
        fx({ kind: 'RAGE', who: m.name, big: 'Enraged', text: 'It hits harder and is harder to dodge', say: `The ${m.name.toLowerCase()} is angry`, icon: m.icon });
      }
      return false;
    };

    if (kind === 'DOORS') {
      const side = LEFT.includes(seg) ? 0 : RIGHT.includes(seg) ? 1 : done ? Math.floor(rand() * 2) : -1;
      if (side >= 0) {
        next = doors![side]!;
        done = true;
      }
    } else {
      if (strike && !strike.dodged && strike.zone.includes(seg)) {
        strike = { ...strike, dodged: true };
        fx({ kind: 'DODGE', who: names[p]!, big: 'Dodged', text: strike.everyone ? `${names[p]} saves the team from the ${strike.name.toLowerCase()}` : `The ${strike.name.toLowerCase()} misses`, say: `${names[p]} dodges` });
      }
      const item = items.find((x) => x.segment === seg);
      const weak = item?.kind === 'WEAK';
      const trait = weak ? undefined : monster?.trait;
      const points = trait === 'MIST' && seg < 10 ? 0 : trait === 'ARMOR' && seg <= 20 && d.multiplier === 1 ? Math.floor(seg / 2) : dartPoints(d);
      if (monster && points) {
        const arm = weapon[p];
        weapon[p] = null;
        const tenths = 10 + 2 * count(p, 'DAGGER') + relics.flat().filter((r) => r === 'BANNER').length;
        const strong = points * (weak ? 3 + count(p, 'EYE') : 1) * (arm === 'SWORD' ? 2 : 1) * (count(p, 'SLAYER') ? 2 : 1);
        const thunder = d.multiplier > 1 && count(p, 'HAMMER') > 0;
        const hit = Math.min(monster.hp, Math.floor((strong * tenths) / 10) + (arm === 'BOMB' ? 50 : 0) + (thunder ? 40 : 0));
        wound(p, hit);
        if (weak || arm || thunder) fx({ kind: 'CRIT', who: names[p]!, big: `-${hit}`, text: [weak && 'Weak spot', arm && WEAPON_NAME[arm], thunder && RELIC.HAMMER.name].filter(Boolean).join(' + '), say: weak ? 'Critical hit' : arm ? WEAPON_NAME[arm] : 'Thunder', icon: monster.icon });
        if (arm === 'FANGS' && life[p]! < max[p]!) {
          life[p]!++;
          fx({ kind: 'HEAL', who: names[p]!, big: '+1', text: 'The fangs drink it', say: '' });
        }
        if (slain(p)) {
          done = true;
          if (isLast()) over = true;
          else next = 'LEAVE';
        }
      }
      if (item && item.kind !== 'WEAK' && over === undefined) {
        let used = true;
        if (item.kind === 'RARE') find(p, EPIC_CHANCE.guarded);
        else if (item.kind === 'ALTAR') {
          used = life[p]! > 1; // never the last heart
          if (used) {
            life[p]!--;
            find(p, EPIC_CHANCE.chest);
          }
        } else if (item.kind === 'CHEST' && deep && (d.multiplier > 1 || rand() < RARE_CHANCE * 2 ** count(p, 'CLOVER'))) find(p, EPIC_CHANCE.chest);
        else if (item.kind === 'CHEST') {
          const w = pickOne(rand, WEAPONS);
          weapon[p] = w;
          fx({ kind: 'CHEST', who: names[p]!, big: WEAPON_NAME[w], text: BOSS_WEAPON[w], say: `${names[p]} finds ${w === 'FANGS' ? 'vampire fangs' : `a ${WEAPON_NAME[w].toLowerCase()}`}`, icon: w });
        } else if (item.kind === 'HEART') used = mend(p);
        else if (!shield[p]) {
          shield[p] = true;
          fx({ kind: 'SHIELD', who: names[p]!, big: 'Shield', text: 'Blocks the next attack', say: `${names[p]} takes the shield` });
        } else used = false;
        if (used) items = items.filter((x) => x !== item);
      }
    }
    if (!done) continue;

    // The end of the turn: the monster strikes, unless it was dodged or is dead.
    if (strike && !strike.dodged && !next && over === undefined) {
      const s = strike;
      const aimed = s.everyone ? standing() : [p];
      const before = aimed.map((i) => life[i]!);
      const hit = aimed.filter((i) => hurt(i, s));
      const wounded = aimed.filter((i, k) => life[i]! < before[k]!);
      const robbed = monster?.trait === 'THIEF' ? hit.filter((i) => weapon[i]) : [];
      robbed.forEach((i) => { weapon[i] = null; });
      const drunk = monster?.trait === 'DRAIN' && wounded.length ? Math.min(monster.max - monster.hp, Math.round(monster.max / 10)) : 0;
      if (drunk) monster = { ...monster!, hp: monster!.hp + drunk };
      if (hit.length) {
        const who = hit.length > 1 && hit.length === standing().length ? 'Everybody' : hit.map((i) => names[i]).join(', ');
        const text = [hit.length > 1 ? `-${s.damage} each` : `-${s.damage} · ${life[hit[0]!] === 1 ? 'last heart' : `${life[hit[0]!]} hearts left`}`, robbed.length && 'weapon stolen', drunk && `it heals ${drunk}`].filter(Boolean).join(' · ');
        fx({ kind: 'HURT', who, big: s.name, text, say: `${s.name} hits ${who === 'Everybody' ? 'everybody' : who}`, icon: monster?.icon });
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
      for (const i of aimed.filter((a) => !life[a])) {
        const reader = standing().find((a) => count(a, 'BOOK'));
        if (reader === undefined || next) break; // the next room gets everybody up anyway
        lose(reader, 'BOOK');
        life[i] = 1;
        fx({ kind: 'BACK', who: names[i]!, big: 'Back from the dead', text: `${names[reader]} reads the book of the dead`, say: `${names[reader]} brings ${names[i]} back`, icon: RELIC.BOOK.icon });
      }
      if (!standing().length && over === undefined && !next) {
        over = false;
        fx({ kind: 'LOST', who: monster?.name ?? 'The dungeon', big: 'Defeat', text: 'Everybody is down', say: 'Everybody is down', icon: monster?.icon ?? 'dungeon-gate' });
      }
    }
    turns--;
    let fresh = false;
    if (over === undefined) {
      if (!next && turns <= 0 && !monster && kind !== 'DOORS') next = 'LEAVE';
      if (next === 'LEAVE') leave();
      else if (next) {
        rooms![at] = next;
        walkIn(next);
      }
      if (next) fresh = true;
      else if (turns <= 0) {
        [turns, fresh] = [standing().length, true];
        if (monster?.trait === 'REGEN') monster = { ...monster, hp: Math.min(monster.max, monster.hp + Math.round(monster.max * 0.04)) };
      }
      do current = (current + 1) % n; while (!life[current]);
      begin(fresh);
    }
    visit.complete = true;
    visit.call = [...new Set(says)].join('. ') || (monster ? (visit.scored ? `${visit.scored} damage` : 'No damage') : '');
    stats[p]!.highestVisit = Math.max(stats[p]!.highestVisit, visit.scored);
    lastVisit[p] = { scored: visit.scored, bust: false };
    if (over !== undefined) {
      // A win is everybody's: it ends like a won match. After a defeat there is nothing to play a song for.
      visit.checkout = visit.ends = visit.matchShot = visit.song = over;
      if (over) visit.call = `The ${monster!.name.toLowerCase()} is dead. You win!`;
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
  const aims: ColouredAim[] = kind === 'DOORS'
    ? [LEFT, RIGHT].flatMap((half, side) => half.map((segment): ColouredAim => ({ segment, ring: 0, color: DOOR_COLOR[side] })))
    : [...(strike && !strike.dodged ? strike.zone.map((segment): ColouredAim => ({ segment, ring: 0, color: DODGE_COLOR })) : []), ...itemAims(items)];
  const hint = kind === 'DOORS' ? `Choose a door: left half ${ROOM[doors![0]].name}, right half ${ROOM[doors![1]].name}`
    : strike && !strike.dodged ? `${strike.name}${strike.everyone ? ' at everybody' : ''}! Hit ${or(strike.zone)} to dodge`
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
    scores: life.map((k, i) => (k ? hearts(k, max[i]!) : 'DOWN')),
    hint: winner === null ? hint : undefined,
    aims,
    items,
    gear: names.map((_, i): Gear[] => [...(weapon[i] ? [weapon[i]!] : []), ...(shield[i] ? ['SHIELD' as const] : [])]),
    boss: { title, kind, monster, strike, doors, rooms: map, at: step(), won: over, damage, ...(deep && { relics, floor: on }) },
  };
}

export const BOSS_WEAPON: Record<Weapon, string> = {
  SWORD: 'Your next hit does double damage',
  BOMB: 'Your next hit does 50 more',
  FANGS: 'Your next hit gives you a heart',
};
