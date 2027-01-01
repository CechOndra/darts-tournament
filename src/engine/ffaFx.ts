import type { Aim } from './drills.ts';

/**
 * What Killer and the monster game share: things lying on numbers of the board, weapons from the chest, and the moments
 * the stage plays big (FxOverlay). All randomness comes from the game's seed, so every screen and every undo agree.
 */
export type ItemKind = 'CHEST' | 'HEART' | 'SHIELD' | 'TRAP' | 'WEAK' | 'RARE' | 'ALTAR';
export interface BoardItem { kind: ItemKind; segment: number; /** Only there for this turn (lucky clover). */ extra?: true }
export type Weapon = 'SWORD' | 'BOMB' | 'FANGS';
export type Gear = Weapon | 'SHIELD';
export const WEAPONS: Weapon[] = ['SWORD', 'BOMB', 'FANGS'];
export const WEAPON_NAME: Record<Weapon, string> = { SWORD: 'Magic sword', BOMB: 'Bomb', FANGS: 'Vampire fangs' };

export type FxKind =
  | 'KILLER' | 'HIT' | 'OUT' | 'HEAL' | 'CHEST' | 'SHIELD' | 'BLOCK' | 'DODGE' | 'TRAP' | 'BACK' | 'STORM'
  | 'CRIT' | 'HURT' | 'RAGE' | 'DOWN' | 'SLAIN' | 'DOOR' | 'LOST' | 'RARE' | 'EPIC';
/** One big moment: who it is about, the big word, what it means, and the sentence for the caller. */
export interface FxEvent { kind: FxKind; who: string; big: string; text: string; say: string; icon?: string }

/** Where a number on the board lights up, and in which colour. */
export type ColouredAim = Aim & { color?: string };
export const ITEM: Record<ItemKind, { icon: string; color: string; label: string }> = {
  CHEST: { icon: 'locked-chest', color: '#f59e0b', label: 'Chest' },
  HEART: { icon: 'hearts', color: '#f43f5e', label: 'Heart' },
  SHIELD: { icon: 'shield', color: '#818cf8', label: 'Shield' },
  TRAP: { icon: 'thunder-skull', color: '#a855f7', label: 'Trap' },
  WEAK: { icon: 'targeted', color: '#facc15', label: 'Weak spot' },
  RARE: { icon: 'gems', color: '#d946ef', label: 'Rare chest' },
  ALTAR: { icon: 'star-altar', color: '#a855f7', label: 'Altar' },
};
export const GEAR_ICON: Record<Gear, string> = { SWORD: 'broadsword', BOMB: 'unlit-bomb', FANGS: 'pretty-fangs', SHIELD: 'shield' };
export const GEAR_LABEL: Record<Gear, string> = { ...WEAPON_NAME, SHIELD: 'Shield' };
export const itemAims = (items: BoardItem[]): ColouredAim[] => items.map(({ kind, segment }) => ({ segment, ring: 0, color: ITEM[kind].color }));

export const pickOne = <T,>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;

/** Puts each kind on a number of its own; `taken` numbers stay free. */
export function placeItems(rand: () => number, kinds: readonly ItemKind[], taken: readonly number[]): BoardItem[] {
  const free = Array.from({ length: 20 }, (_, i) => i + 1).filter((s) => !taken.includes(s));
  return kinds.map((kind) => ({ kind, segment: free.splice(Math.floor(rand() * free.length), 1)[0]! }));
}

/** Lives on a card: hearts while they fit, else a number and one heart. */
export const hearts = (now: number, max: number): string => (max <= 3 ? '♥'.repeat(now) : `${now}♥`);
