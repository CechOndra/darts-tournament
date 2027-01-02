import type { DartInput } from './scoring.ts';

/** The monster game: the weapon a player takes into a fight. Everybody can own four, and chooses one before every monster (boss.ts). */
export type Arm = 'ODD' | 'EVEN' | 'BLOOD' | 'BOW' | 'BOOMERANG' | 'AXE' | 'MACE' | 'DICE' | 'SPEAR' | 'HORN';
export const ARM: Record<Arm, { name: string; icon: string; text: string }> = {
  ODD: { name: 'Crooked blade', icon: 'curvy-knife', text: 'Odd numbers do 70% more damage, even ones 20% less' },
  EVEN: { name: 'Twin axes', icon: 'crossed-axes', text: 'Even numbers do 50% more damage, odd ones 20% less' },
  BLOOD: { name: 'Blood sword', icon: 'bloody-sword', text: 'A double or triple also heals you, once a turn' },
  BOW: { name: 'Longbow', icon: 'high-shot', text: 'Your second dart does triple damage, the others a bit less' },
  BOOMERANG: { name: 'Boomerang', icon: 'boomerang', text: 'Hit the same number again in a turn: two and a half times the damage' },
  AXE: { name: "Executioner's axe", icon: 'sharp-axe', text: '80% more damage once the monster is angry, a bit less before' },
  MACE: { name: 'Stun mace', icon: 'flanged-mace', text: 'A double or triple stuns the monster: no attack this turn' },
  DICE: { name: 'Cursed dice', icon: 'rolling-dices', text: 'Every dart does between half and two and a half times the damage' },
  SPEAR: { name: 'Old spear', icon: 'stone-spear', text: 'The numbers 1 to 9 do triple damage' },
  HORN: { name: 'War horn', icon: 'hunting-horn', text: 'The bull does four times the damage' },
};
export const ARMS = Object.keys(ARM) as Arm[];
/** Slots for weapons. */
export const SLOTS = 4;

/** What a dart's points are multiplied with. `before`: the darts of this turn so far, without this one. */
export function armFactor(arm: Arm | undefined, { segment }: DartInput, before: readonly DartInput[], angry: boolean, rand: () => number): number {
  const odd = segment % 2 === 1;
  switch (arm) {
    case 'ODD': return odd ? 1.7 : 0.8;
    case 'EVEN': return odd ? 0.8 : 1.5;
    case 'BOW': return before.length === 1 ? 3 : 0.8;
    case 'BOOMERANG': return before.some((d) => d.segment === segment) ? 2.5 : 1;
    case 'AXE': return angry ? 1.8 : 0.9;
    case 'DICE': return 0.5 + 2 * rand();
    case 'SPEAR': return segment < 10 ? 3 : 1;
    case 'HORN': return segment >= 25 ? 4 : 1;
    default: return 1;
  }
}
