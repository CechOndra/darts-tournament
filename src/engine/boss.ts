import { seededRandom } from './cardPool.ts';
import type { FfaConfig, FfaDart, FfaPlayerStats, FfaView, FfaVisit } from './ffa.ts';
import { hearts, itemAims, pickOne, placeItems, WEAPON_NAME, WEAPONS, type BoardItem, type ColouredAim, type FxEvent, type Gear, type ItemKind, type Weapon } from './ffaFx.ts';
import { dartPoints } from './scoring.ts';

/**
 * The monster game: everybody together against a monster, or through a dungeon full of them.
 * Every point is damage, the weak spot counts three times. Before a turn the monster may aim at the thrower (or at all):
 * one dart in the blue numbers dodges it. Chests give weapons, hearts heal whoever needs it most, shields block.
 * Out of hearts is out of the fight until a heart or the next room; the team loses when everybody is down.
 */
export interface BossRules {
  dungeon: boolean;
  /** 1 easy, 2 normal, 3 hard: how often and how hard it strikes, and how small the numbers to dodge are. */
  level: 1 | 2 | 3;
  /** Hearts per player. */
  lives: number;
  /** 1 short, 2 normal, 3 long: the monster's health, or the rooms of the dungeon. */
  length: 1 | 2 | 3;
  /** Which big monster (missing = any). */
  monster?: string;
}

export interface Monster { id: string; name: string; icon: string; color: string; /** A strike at one player, at everybody, and a heavy one. */ moves: [string, string, string] }
const SMALL: Monster[] = [
  { id: 'slime', name: 'Slime', icon: 'slime', color: '#4ade80', moves: ['Slime spit', 'Slime rain', 'Body slam'] },
  { id: 'bat', name: 'Giant bat', icon: 'bat', color: '#c084fc', moves: ['Bite', 'Screech', 'Dive'] },
  { id: 'goblin', name: 'Goblin', icon: 'goblin-head', color: '#a3e635', moves: ['Dagger', 'Smoke bomb', 'Backstab'] },
  { id: 'spider', name: 'Spider', icon: 'spider-face', color: '#fb7185', moves: ['Venom', 'Web storm', 'Pounce'] },
  { id: 'ghost', name: 'Ghost', icon: 'spectre', color: '#93c5fd', moves: ['Cold touch', 'Wail', 'Possession'] },
  { id: 'mimic', name: 'Mimic', icon: 'mimic-chest', color: '#fbbf24', moves: ['Snap', 'Coin storm', 'Swallow'] },
];
const BIG: Monster[] = [
  { id: 'ogre', name: 'Ogre', icon: 'ogre', color: '#84cc16', moves: ['Club', 'Ground shake', 'Body slam'] },
  { id: 'werewolf', name: 'Werewolf', icon: 'werewolf', color: '#a8a29e', moves: ['Claws', 'Howl', 'Leap'] },
  { id: 'golem', name: 'Rock golem', icon: 'rock-golem', color: '#d6a77a', moves: ['Stone fist', 'Earthquake', 'Boulder'] },
  { id: 'minotaur', name: 'Minotaur', icon: 'minotaur', color: '#f97316', moves: ['Horns', 'Stampede', 'Axe'] },
];
export const BOSSES: Monster[] = [
  { id: 'dragon', name: 'Dragon', icon: 'spiked-dragon-head', color: '#ef4444', moves: ['Tail swipe', 'Fire breath', 'Bite'] },
  { id: 'hydra', name: 'Hydra', icon: 'hydra', color: '#22c55e', moves: ['Snap', 'Poison cloud', 'Three heads'] },
  { id: 'kraken', name: 'Kraken', icon: 'giant-squid', color: '#06b6d4', moves: ['Tentacle', 'Tidal wave', 'Crush'] },
  { id: 'demon', name: 'Demon lord', icon: 'diablo-skull', color: '#d946ef', moves: ['Hellfire', 'Meteor shower', 'Soul grab'] },
];

export type RoomKind = 'FIGHT' | 'TREASURE' | 'REST' | 'VAULT';
export const ROOM: Record<RoomKind, { name: string; icon: string; text: string }> = {
  FIGHT: { name: 'Monster', icon: 'crossed-swords', text: 'Take it down' },
  TREASURE: { name: 'Treasure room', icon: 'open-treasure-chest', text: 'One turn each: grab a weapon' },
  REST: { name: 'Campfire', icon: 'campfire', text: 'One turn each: every heart heals somebody' },
  VAULT: { name: 'Trapped vault', icon: 'dungeon-gate', text: 'One turn each: dodge the trap, grab the loot' },
};
const SIDE_ROOMS: RoomKind[] = ['TREASURE', 'REST', 'VAULT'];
const ROOM_ITEMS: Record<RoomKind, ItemKind[]> = { FIGHT: ['CHEST', 'HEART', 'SHIELD'], TREASURE: ['CHEST', 'CHEST', 'CHEST', 'SHIELD'], REST: ['HEART', 'HEART', 'HEART', 'HEART'], VAULT: ['CHEST', 'CHEST', 'HEART', 'SHIELD'] };

export const LEVEL_NAME = { 1: 'Easy', 2: 'Normal', 3: 'Hard' } as const;
/**
 * How often it strikes, how many strikes hit everybody or hit for two, and how many numbers next to each other dodge it.
 * Tuned with simulated games (3 hearts, 2 to 6 players): beginners win nearly always on easy, about 3 in 4 on normal and 1 in 4 on hard.
 */
const LEVEL = { 1: { strikes: 0.7, everyone: 0.15, heavy: 0.15, zone: 3 }, 2: { strikes: 0.85, everyone: 0.25, heavy: 0.3, zone: 2 }, 3: { strikes: 0.95, everyone: 0.3, heavy: 0.4, zone: 1 } };
/** Health per player (see `enter`). */
const FIGHT_HP = { 1: 150, 2: 240, 3: 340 };
const DUNGEON_HP = { first: 65, more: 25, boss: 180 };
export const dungeonRooms = (length: 1 | 2 | 3): number => length * 2 + 1;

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
  strike?: Strike;
  /** Left and right, while the team chooses. */
  doors?: [RoomKind, RoomKind];
  /** The dungeon so far and to come (null = not known yet), and where the team is. */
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
  const rooms: BossView['rooms'] = rules.dungeon ? Array.from({ length: dungeonRooms(rules.length) }, (_, i, all = dungeonRooms(rules.length)) => (i === all - 1 ? 'BOSS' : i % 2 ? null : 'FIGHT')) : undefined;
  const boss = BOSSES.find((b) => b.id === rules.monster) ?? pickOne(rand, BOSSES);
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
  const isBoss = () => !rooms || at === rooms.length - 1;
  const enter = (k: RoomKind) => {
    kind = k;
    doors = undefined;
    turns = standing().length;
    monster = undefined;
    if (k !== 'FIGHT') return;
    const last = isBoss();
    const who = last ? boss : pickOne(rand, at ? BIG : SMALL);
    // A big team waits longer between turns, so its monsters have a little less each.
    const max = Math.round(n ** 0.9 * (!rooms ? FIGHT_HP[rules.length] : last ? DUNGEON_HP.boss : DUNGEON_HP.first + DUNGEON_HP.more * (at / 2)) / 5) * 5;
    monster = { ...who, hp: max, max, angry: false };
  };
  /** Before every turn: what the monster is up to, the weak spot, and what lies on the board. */
  const begin = (fresh: boolean) => {
    strike = undefined;
    if (kind === 'DOORS') return void (items = []);
    const angry = !!monster?.angry;
    if (kind === 'VAULT' || (kind === 'FIGHT' && rand() < level.strikes + (angry ? 0.1 : 0))) {
      const roll = rand();
      const everyone = !!monster && roll < level.everyone;
      const heavy = !!monster && roll > 1 - level.heavy - (angry ? 0.2 : 0);
      const from = Math.floor(rand() * 20);
      const size = Math.max(1, level.zone - (angry ? 1 : 0));
      strike = { name: monster ? monster.moves[everyone ? 1 : heavy ? 2 : 0] : 'Spikes', damage: heavy ? 2 : 1, everyone, zone: Array.from({ length: size }, (_, i) => AROUND[(from + i) % 20]!), dodged: false };
    }
    const zone = strike?.zone ?? [];
    // In a fight the items stay for the round; in a side room every player finds new ones.
    const keep = fresh || kind !== 'FIGHT' ? [] : items.filter((x) => x.kind !== 'WEAK' && !zone.includes(x.segment));
    const moved = fresh || kind !== 'FIGHT' ? ROOM_ITEMS[kind] : items.filter((x) => x.kind !== 'WEAK' && zone.includes(x.segment)).map((x) => x.kind);
    items = [...keep, ...placeItems(rand, monster ? [...moved, 'WEAK'] : moved, [...zone, ...keep.map((x) => x.segment)])];
  };
  /** True when it only cost hearts: a strike at everybody is told once, not once per player. */
  const hurt = (i: number, s: Strike): boolean => {
    if (shield[i]) {
      shield[i] = false;
      fx({ kind: 'BLOCK', who: names[i]!, big: 'Blocked', text: `The shield stops the ${s.name.toLowerCase()}`, say: `${names[i]} blocks` });
      return false;
    }
    life[i] = Math.max(0, life[i]! - s.damage);
    if (life[i]) return true;
    weapon[i] = null;
    fx({ kind: 'DOWN', who: names[i]!, big: 'Down', text: 'Hit a heart to help', say: `${names[i]} is down` });
    return false;
  };
  const mend = (p: number): boolean => {
    const weakest = names.map((_, i) => i).sort((a, b) => life[a]! - life[b]! || Number(b === p) - Number(a === p))[0]!;
    if (life[weakest]! >= rules.lives) return false;
    const was = life[weakest]!++;
    if (was) fx({ kind: 'HEAL', who: names[weakest]!, big: '+1', text: weakest === p ? `${life[weakest]} hearts` : `from ${names[p]}`, say: `${names[weakest]} heals` });
    else fx({ kind: 'BACK', who: names[weakest]!, big: 'Back on your feet', text: `thanks to ${names[p]}`, say: `${names[p]} saves ${names[weakest]}` });
    return true;
  };
  /** The next room, or the doors to it. */
  const leave = () => {
    life.forEach((k, i) => { if (!k) life[i] = 1; }); // nobody is left behind
    at++;
    if (rooms![at] === null) {
      const left = pickOne(rand, SIDE_ROOMS);
      doors = [left, pickOne(rand, SIDE_ROOMS.filter((r) => r !== left))];
      kind = 'DOORS';
      monster = undefined;
      turns = 1;
      return;
    }
    enter('FIGHT');
    fx({ kind: 'DOOR', who: isBoss() ? 'The last room' : `Room ${at + 1}`, big: monster!.name, text: isBoss() ? 'The boss' : 'Blocks the way', say: `Next, the ${monster!.name.toLowerCase()}`, icon: monster!.icon });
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
      const points = dartPoints(d);
      if (monster && points) {
        const arm = weapon[p];
        weapon[p] = null;
        const weak = item?.kind === 'WEAK';
        const hit = Math.min(monster.hp, points * (weak ? 3 : 1) * (arm === 'SWORD' ? 2 : 1) + (arm === 'BOMB' ? 50 : 0));
        monster = { ...monster, hp: monster.hp - hit };
        damage[p]! += hit;
        visit.scored += hit;
        if (weak || arm) fx({ kind: 'CRIT', who: names[p]!, big: `-${hit}`, text: [weak && 'Weak spot', arm && WEAPON_NAME[arm]].filter(Boolean).join(' + '), say: weak ? 'Critical hit' : WEAPON_NAME[arm!], icon: monster.icon });
        if (arm === 'FANGS' && life[p]! < rules.lives) {
          life[p]!++;
          fx({ kind: 'HEAL', who: names[p]!, big: '+1', text: 'The fangs drink it', say: '' });
        }
        if (!monster.hp) {
          fx({ kind: 'SLAIN', who: monster.name, big: 'Slain', text: `The last hit is ${names[p]}'s`, say: `The ${monster.name.toLowerCase()} is dead`, icon: monster.icon });
          done = true;
          if (isBoss()) over = true;
          else next = 'LEAVE';
        } else if (!monster.angry && monster.hp <= monster.max / 2) {
          monster = { ...monster, angry: true };
          fx({ kind: 'RAGE', who: monster.name, big: 'Enraged', text: 'It hits harder and is harder to dodge', say: `The ${monster.name.toLowerCase()} is angry`, icon: monster.icon });
        }
      }
      if (item && item.kind !== 'WEAK' && over === undefined) {
        let used = true;
        if (item.kind === 'CHEST') {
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
      const hit = (s.everyone ? standing() : [p]).filter((i) => hurt(i, s));
      if (hit.length) {
        const who = hit.length > 1 && hit.length === standing().length ? 'Everybody' : hit.map((i) => names[i]).join(', ');
        const text = hit.length > 1 ? `-${s.damage} each` : `-${s.damage} · ${life[hit[0]!] === 1 ? 'last heart' : `${life[hit[0]!]} hearts left`}`;
        fx({ kind: 'HURT', who, big: s.name, text, say: `${s.name} hits ${who === 'Everybody' ? 'everybody' : who}`, icon: monster?.icon });
      }
      if (!standing().length) {
        over = false;
        fx({ kind: 'LOST', who: monster?.name ?? 'The dungeon', big: 'Defeat', text: 'Everybody is down', say: 'Everybody is down', icon: monster?.icon ?? 'dungeon-gate' });
      }
    }
    turns--;
    let fresh = false;
    if (over === undefined) {
      if (!next && !turns && kind !== 'FIGHT' && kind !== 'DOORS') next = 'LEAVE';
      if (next === 'LEAVE') leave();
      else if (next) {
        rooms![at] = next;
        enter(next);
        fx({ kind: 'DOOR', who: `Room ${at + 1}`, big: ROOM[next].name, text: ROOM[next].text, say: ROOM[next].name, icon: ROOM[next].icon });
      }
      if (next) fresh = true;
      else if (turns <= 0) [turns, fresh] = [standing().length, true];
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
  const title = rooms ? `Room ${at + 1} of ${rooms.length}` : boss.name;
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
    scores: life.map((k) => (k ? hearts(k, rules.lives) : 'DOWN')),
    hint: winner === null ? hint : undefined,
    aims,
    items,
    gear: names.map((_, i): Gear[] => [...(weapon[i] ? [weapon[i]!] : []), ...(shield[i] ? ['SHIELD' as const] : [])]),
    boss: { title, kind, monster, strike, doors, rooms, at, won: over, damage },
  };
}

export const BOSS_WEAPON: Record<Weapon, string> = {
  SWORD: 'Your next hit does double damage',
  BOMB: 'Your next hit does 50 more',
  FANGS: 'Your next hit gives you a heart',
};
