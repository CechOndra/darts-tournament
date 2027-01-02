import type { Aim } from './drills.ts';

/**
 * What Killer and the monster game share: things lying on numbers of the board, weapons from the chest, and the moments
 * the stage plays big (FxOverlay). All randomness comes from the game's seed, so every screen and every undo agree.
 */
export type ItemKind = 'CHEST' | 'HEART' | 'SHIELD' | 'TRAP' | 'WEAK' | 'RARE' | 'ALTAR' | 'MYSTERY' | 'ALARM' | 'CURE' | 'RUNE' | 'JEWEL' | 'RISK' | 'FRAGILE' | 'INK';
export interface BoardItem { kind: ItemKind; segment: number; /** Only there for this turn (lucky clover, cure). */ extra?: true; /** Only this ring counts: 2 double, 3 triple. */ ring?: 2 | 3 }
export type Weapon = 'SWORD' | 'BOMB' | 'FANGS';
export type Gear = Weapon | 'SHIELD' | 'DODGE' | 'RUNE' | 'POISON' | 'CURSE';
export const WEAPONS: Weapon[] = ['SWORD', 'BOMB', 'FANGS'];
export const WEAPON_NAME: Record<Weapon, string> = { SWORD: 'Magic sword', BOMB: 'Bomb', FANGS: 'Vampire fangs' };

export type FxKind =
  | 'KILLER' | 'HIT' | 'OUT' | 'HEAL' | 'CHEST' | 'SHIELD' | 'BLOCK' | 'DODGE' | 'TRAP' | 'BACK' | 'STORM'
  | 'CRIT' | 'HURT' | 'RAGE' | 'DOWN' | 'SLAIN' | 'DOOR' | 'LOST' | 'RARE' | 'EPIC'
  | 'POISON' | 'CURE' | 'CURSE' | 'ALARM' | 'COMBO' | 'WON';
/** One big moment: who it is about, the big word, what it means, and the sentence for the caller. */
export interface FxEvent { kind: FxKind; who: string; big: string; text: string; say: string; icon?: string; /** Bad news, although its kind is good (see TONE). */ bad?: true }
/** Good news or bad news for the players: the stage shows them differently. The rest is neither. */
export const TONE: Partial<Record<FxKind, 'good' | 'bad'>> = {
  HEAL: 'good', CHEST: 'good', SHIELD: 'good', BLOCK: 'good', DODGE: 'good', BACK: 'good', CRIT: 'good', SLAIN: 'good', RARE: 'good', EPIC: 'good', CURE: 'good', COMBO: 'good', WON: 'good',
  OUT: 'bad', TRAP: 'bad', HURT: 'bad', RAGE: 'bad', DOWN: 'bad', LOST: 'bad', POISON: 'bad', CURSE: 'bad', ALARM: 'bad',
};
/** How long a moment stays on the stage, in ms: an item long enough to read what it does. */
const READ: Partial<Record<FxKind, number>> = { RARE: 5500, EPIC: 6500, CHEST: 3500, SHIELD: 3000, TRAP: 3000, POISON: 3500, CURSE: 3500, ALARM: 2600, WON: 3000, RAGE: 2800 };
export const fxMs = (kind: FxKind): number => READ[kind] ?? 1900;
/** These wait their turn: the next dart does not take them off the screen. */
export const fxStays = (kind: FxKind): boolean => kind === 'RARE' || kind === 'EPIC' || kind === 'CHEST';

/** Where a number on the board lights up, and in which colour. */
export type ColouredAim = Aim & { color?: string };
/** `text`: what it does in the monster game. */
export const ITEM: Record<ItemKind, { icon: string; color: string; label: string; text: string }> = {
  CHEST: { icon: 'locked-chest', color: '#f59e0b', label: 'Chest', text: 'Power for your next hit. Double or triple: a rare item' },
  HEART: { icon: 'hearts', color: '#f43f5e', label: 'Heart', text: 'Heals whoever needs it most' },
  SHIELD: { icon: 'shield', color: '#818cf8', label: 'Shield', text: 'Blocks the next attack' },
  TRAP: { icon: 'thunder-skull', color: '#a855f7', label: 'Trap', text: 'Hurts you' },
  WEAK: { icon: 'targeted', color: '#facc15', label: 'Weak spot', text: 'Triple damage' },
  RARE: { icon: 'gems', color: '#d946ef', label: 'Rare chest', text: 'A rare item or a new weapon' },
  ALTAR: { icon: 'star-altar', color: '#a855f7', label: 'Altar', text: 'A heart for a rare item' },
  MYSTERY: { icon: 'uncertainty', color: '#e2e8f0', label: 'Surprise', text: 'Something good or something bad' },
  ALARM: { icon: 'ringing-bell', color: '#c084fc', label: 'Alarm', text: 'Ends your turn, and it attacks' },
  CURE: { icon: 'health-potion', color: '#22c55e', label: 'Cure', text: 'Stops the poison' },
  RUNE: { icon: 'magic-shield', color: '#22d3ee', label: 'Magic shield', text: 'Your next dart says how much it blocks' },
  JEWEL: { icon: 'cut-diamond', color: '#d946ef', label: 'Jewel', text: 'A rare item, but only in this ring' },
  RISK: { icon: 'skull-crossed-bones', color: '#b45309', label: 'Cursed chest', text: 'Single hurts you. Double or triple: a rare item' },
  FRAGILE: { icon: 'glass-heart', color: '#fda4af', label: 'Glass heart', text: 'Single heals. Double or triple hurts you' },
  INK: { icon: 'ink-swirl', color: '#94a3b8', label: 'Ink', text: 'Nobody sees what lies there' },
};
export const GEAR_ICON: Record<Gear, string> = { SWORD: 'broadsword', BOMB: 'unlit-bomb', FANGS: 'pretty-fangs', SHIELD: 'shield', DODGE: 'dodging', RUNE: 'magic-shield', POISON: 'poison-bottle', CURSE: 'cursed-star' };
export const GEAR_LABEL: Record<Gear, string> = { ...WEAPON_NAME, SHIELD: 'Shield', DODGE: 'Spare dodge', RUNE: 'The next dart makes a shield', POISON: 'Poisoned', CURSE: 'Cursed: 2 darts' };
export const itemAims = (items: BoardItem[]): ColouredAim[] => items.map(({ kind, segment, ring }) => ({ segment, ring: ring ?? 0, color: ITEM[kind].color }));

export const pickOne = <T,>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;

/** Puts each kind on a number of its own; `taken` numbers stay free. */
export function placeItems(rand: () => number, kinds: readonly ItemKind[], taken: readonly number[]): BoardItem[] {
  const free = Array.from({ length: 20 }, (_, i) => i + 1).filter((s) => !taken.includes(s));
  return kinds.slice(0, free.length).map((kind) => ({ kind, segment: free.splice(Math.floor(rand() * free.length), 1)[0]! }));
}

/** Lives on a card: hearts while they fit, else a number and one heart. */
export const hearts = (now: number, max: number): string => (max <= 3 ? '♥'.repeat(now) : `${now}♥`);
