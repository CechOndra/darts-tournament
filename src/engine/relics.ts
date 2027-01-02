/** Rare and epic items of the monster game: found in chests and kept for the whole run. What they do is in boss.ts. */
export type Relic =
  | 'CLOAK' | 'DAGGER' | 'CLOVER' | 'BOOK' | 'AMULET' | 'EYE' | 'THORNS' | 'RING' | 'BOOTS' | 'BANNER'
  | 'MEDICINE' | 'SLAYER' | 'PHOENIX' | 'HAMMER' | 'GRAIL';

/** Rare ones add up when somebody finds the same again. Of each epic there is only one at a time. */
export const RELIC: Record<Relic, { name: string; icon: string; text: string; epic?: true }> = {
  CLOAK: { name: 'Shadow cloak', icon: 'cloak', text: '10% chance to dodge any attack' },
  DAGGER: { name: 'Dagger', icon: 'plain-dagger', text: '20% more damage' },
  CLOVER: { name: 'Lucky clover', icon: 'clover', text: 'Twice the chance of rare items, and more good things on your board' },
  BOOK: { name: 'Book of the dead', icon: 'evil-book', text: 'Brings back the next teammate who falls. Lost if you fall' },
  AMULET: { name: 'Heart amulet', icon: 'heart-necklace', text: 'One more heart' },
  EYE: { name: "Hunter's eye", icon: 'eye-target', text: 'Weak spots count 4 times instead of 3' },
  THORNS: { name: 'Thorn armor', icon: 'spiked-armor', text: 'A monster that hurts you takes 30 damage' },
  RING: { name: 'Troll ring', icon: 'skull-ring', text: 'You get a heart back in every new room' },
  BOOTS: { name: 'Winged boots', icon: 'wingfoot', text: 'Half of the attacks on your turn: one more number to dodge with', epic: true },
  BANNER: { name: 'War banner', icon: 'knight-banner', text: '10% more damage for the whole team' },
  MEDICINE: { name: 'Medicine', icon: 'medicines', text: 'Cures you when you miss the cure. Used up by it' },
  SLAYER: { name: 'Dragonslayer', icon: 'winged-sword', text: 'Double damage, for the whole run', epic: true },
  PHOENIX: { name: 'Phoenix feather', icon: 'feather', text: 'When you fall, you get up again with all hearts', epic: true },
  HAMMER: { name: 'Thunder hammer', icon: 'thor-hammer', text: 'Every double and triple does 40 more damage', epic: true },
  GRAIL: { name: 'Holy grail', icon: 'holy-grail', text: 'Everybody gets a heart back in every new room', epic: true },
};
const ALL = Object.keys(RELIC) as Relic[];
export const RARES = ALL.filter((r) => !RELIC[r].epic);
export const EPICS = ALL.filter((r) => RELIC[r].epic);
/** Before special attacks the boots were only rare, and there was no medicine. */
export const OLD_RARES = ALL.filter((r) => r === 'BOOTS' || (!RELIC[r].epic && r !== 'MEDICINE'));
export const OLD_EPICS = EPICS.filter((r) => r !== 'BOOTS');
/** The chance of a rare item in a normal chest (a double or a triple always finds one). */
export const RARE_CHANCE = 0.1;
/** How many of the rare finds are epic: normally, and from a rare chest or an elite monster. */
export const EPIC_CHANCE = { chest: 0.04, guarded: 0.12 };

/** What somebody carries, each item once with its number. */
export const counted = (own: readonly Relic[]): { relic: Relic; n: number }[] => [...new Set(own)].map((relic) => ({ relic, n: own.filter((r) => r === relic).length }));
