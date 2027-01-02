import { describe, expect, it } from 'vitest';
import type { BossRules } from './boss.ts';
import { ffaEvents, ffaThrow, ffaUndo, ffaView, newFfa, type FfaGame } from './ffa.ts';
import type { ItemKind } from './ffaFx.ts';
import { EPICS, RARES, RELIC, type Relic } from './relics.ts';
import type { DartInput, Multiplier } from './scoring.ts';

const S = (segment: number, multiplier: Multiplier = 1): DartInput => ({ segment, multiplier });
const M = S(0, 0);
const game = (seed: number, boss: Partial<BossRules> = {}, names = ['A', 'B']) =>
  newFfa({ game: 'BOSS', names, startingScore: 0, mode: 'STRAIGHT_OUT', legsToWin: 1, seed, boss: { dungeon: true, level: 2, lives: 3, length: 2, floors: 2, ...boss } });
const boss = (g: FfaGame) => ffaView(g).boss!;
const at = (g: FfaGame, kind: ItemKind) => ffaView(g).items!.find((x) => x.kind === kind)?.segment;
const throwAll = (g: FfaGame, darts: DartInput[]) => darts.reduce(ffaThrow, g);
const last = (g: FfaGame) => ffaEvents(g).at(-1)!;
const seeds = (count: number) => Array.from({ length: count }, (_, i) => i);
/** The highest number that only scores. */
const plain = (g: FfaGame) => seeds(20).map((i) => 20 - i).find((s) => !ffaView(g).items!.some((x) => x.segment === s) && !boss(g).strike?.zone.includes(s))!;
/** Games in which A opens the chest with a double and finds `relic`. */
function* holding(relic: Relic, rules: Partial<BossRules> = {}, names?: string[]) {
  for (const seed of seeds(4000)) {
    const start = game(seed, rules, names);
    if (boss(start).monster!.trait === 'ARMOR' || boss(start).monster!.trait === 'MIST' || at(start, 'CHEST') === undefined) continue;
    const g = ffaThrow(start, S(at(start, 'CHEST')!, 2));
    if (boss(g).relics![0]!.includes(relic)) yield g;
  }
}
const first = (games: Iterable<FfaGame>, test: (g: FfaGame) => boolean = () => true): FfaGame => {
  for (const g of games) if (test(g)) return g;
  throw new Error('no such game');
};
const hitFor = (g: FfaGame, d: DartInput) => boss(g).monster!.hp - boss(ffaThrow(g, d)).monster!.hp;
/** Health enough for the whole test, and nobody angry. */
const tough: Partial<BossRules> = { dungeon: false, length: 3 };

describe('rare items', () => {
  it('about one chest in ten hides one, a double or a triple always finds one', () => {
    const open = (multiplier: Multiplier) => seeds(600).filter((seed) => {
      const g = game(seed);
      const chest = at(g, 'CHEST');
      return chest !== undefined && boss(ffaThrow(g, S(chest, multiplier))).relics![0]!.length > 0;
    }).length;
    const chests = seeds(600).filter((seed) => at(game(seed), 'CHEST') !== undefined).length;
    expect(open(2)).toBe(chests);
    expect(open(3)).toBe(chests);
    expect(open(1) / chests).toBeGreaterThan(0.06);
    expect(open(1) / chests).toBeLessThan(0.15);
  });

  it('a rare chest is rare itself, and never empty', () => {
    const rare = seeds(600).map((seed) => game(seed)).filter((g) => at(g, 'RARE') !== undefined);
    expect(rare.length).toBeGreaterThan(10);
    expect(rare.length).toBeLessThan(60);
    for (const g of rare) expect(boss(ffaThrow(g, S(at(g, 'RARE')!))).relics![0]).toHaveLength(1);
  });

  it('a game from before them has none, and no floors or traits', () => {
    for (const seed of seeds(30)) {
      const g = game(seed, { floors: undefined });
      const b = boss(ffaThrow(g, S(at(g, 'CHEST')!, 3)));
      expect([b.relics, b.floor, b.monster?.trait]).toEqual([undefined, undefined, undefined]);
    }
  });

  it('dagger and war banner: more damage, rounded down', () => {
    const dagger = first(holding('DAGGER', tough));
    expect(hitFor(dagger, S(plain(dagger)))).toBe(Math.floor(plain(dagger) * 1.2));
    const banner = throwAll(first(holding('BANNER', tough)), [M, M]);
    expect(ffaView(banner).current).toBe(1); // it works for teammates
    expect(hitFor(banner, S(plain(banner)))).toBe(Math.floor(plain(banner) * 1.1));
  });

  it("dragonslayer, thunder hammer and hunter's eye", () => {
    const slayer = first(holding('SLAYER', tough));
    expect(hitFor(slayer, S(plain(slayer)))).toBe(2 * plain(slayer));
    const hammer = first(holding('HAMMER', tough));
    expect(hitFor(hammer, S(plain(hammer)))).toBe(plain(hammer));
    expect(hitFor(hammer, S(plain(hammer), 2))).toBe(2 * plain(hammer) + 40);
    const eye = first(holding('EYE', tough));
    expect(hitFor(eye, S(at(eye, 'WEAK')!))).toBe(4 * at(eye, 'WEAK')!);
  });

  it('cloak: one attack in ten misses', () => {
    const attacked = [...holding('CLOAK', tough)].filter((g) => boss(g).strike && !boss(g).strike!.everyone);
    const hidden = attacked.filter((g) => ffaEvents(throwAll(g, [M, M])).some((e) => e.text === 'The cloak hides A'));
    expect(hidden.length / attacked.length).toBeGreaterThan(0.04);
    expect(hidden.length / attacked.length).toBeLessThan(0.18);
    expect(ffaView(throwAll(hidden[0]!, [M, M])).scores![0]).toBe('♥♥♥');
  });

  it('clover: twice the chance, and one more good thing on the board of its owner only', () => {
    const good = (g: FfaGame) => ffaView(g).items!.filter((x) => x.kind !== 'WEAK').length;
    const g = first(holding('CLOVER', tough, ['A', 'B']));
    const other = throwAll(g, [M, M]);
    const own = throwAll(other, [M, M, M]);
    expect([ffaView(own).current, good(own) - 1]).toEqual([0, 3]); // the next round has all three again
    expect(good(throwAll(own, [M, M, M]))).toBe(3);
  });

  it('amulet, boots and thorns', () => {
    expect(ffaView(first(holding('AMULET'))).scores).toEqual(['4♥', '♥♥♥']);
    const boots = first(holding('BOOTS', tough), (g) => !!boss(throwAll(g, [M, M, M, M, M])).strike);
    expect(boss(throwAll(boots, [M, M, M, M, M])).strike!.zone).toHaveLength(3);
    const thorns = first(holding('THORNS', tough), (g) => !!boss(g).strike && !boss(g).strike!.everyone && boss(g).monster!.trait === 'FURY');
    expect(boss(thorns).monster!.hp - boss(throwAll(thorns, [M, M])).monster!.hp).toBe(30);
  });

  it('book of the dead: brings a teammate back once, and is lost when its owner falls', () => {
    const falls = (who: number) => (g: FfaGame) => {
      const s = boss(g).strike;
      return !!s && !s.everyone && ffaView(g).current === who;
    };
    const rules = { ...tough, lives: 1 };
    const saved = first(holding('BOOK', rules), (g) => !boss(g).strike && falls(1)(throwAll(g, [M, M])));
    const after = throwAll(saved, [M, M, M, M, M]);
    expect(ffaView(after).scores).toEqual(['♥', '♥']);
    expect(boss(after).relics).toEqual([[], []]);
    expect(ffaEvents(after).slice(-2).map((e) => e.kind)).toEqual(['DOWN', 'BACK']);
    expect(boss(ffaUndo(after)).relics![0]).toEqual(['BOOK']);
    const lost = throwAll(first(holding('BOOK', rules), falls(0)), [M, M]);
    expect(ffaView(lost).scores).toEqual(['DOWN', '♥']);
    expect(boss(lost).relics).toEqual([[], []]);
  });

  it('phoenix feather: up again with all hearts, once', () => {
    const g = first(holding('PHOENIX', { ...tough, lives: 1 }), (x) => !!boss(x).strike && !boss(x).strike!.everyone);
    const after = throwAll(g, [M, M]);
    expect(ffaView(after).scores).toEqual(['♥', '♥']);
    expect(boss(after).relics![0]).toEqual([]);
    expect(last(after)).toMatchObject({ kind: 'BACK', big: 'Phoenix' });
  });

  it('every item has a picture name and a text, and epic ones are kept apart', () => {
    expect([RARES.length, EPICS.length]).toEqual([10, 4]);
    for (const r of [...RARES, ...EPICS]) expect(RELIC[r].icon && RELIC[r].text).toBeTruthy();
  });
});

describe('a dungeon with floors', () => {
  /** Plays well: dodges, then hits the best thing for the room. */
  const smart = (g: FfaGame): DartInput => {
    const b = boss(g);
    if (b.doors) return S(11); // left
    if (b.strike && !b.strike.dodged) return S(b.strike.zone[0]!);
    const special = at(g, 'RARE') ?? (b.kind === 'ALTAR' ? at(g, 'ALTAR') : undefined);
    return special !== undefined ? S(special) : S(at(g, 'WEAK') ?? 20, b.monster ? 2 : 1);
  };
  const run = (seed: number, rules: Partial<BossRules> = {}) => {
    const seen: FfaGame[] = [game(seed, { level: 1, lives: 6, ...rules }, ['A', 'B', 'C'])];
    while (ffaView(seen.at(-1)!).winner === null && seen.length < 2500) seen.push(ffaThrow(seen.at(-1)!, smart(seen.at(-1)!)));
    return seen;
  };

  it('goes down floor by floor: a boss each, its treasure, and all hearts back', () => {
    const seen = run(3, { monster: 'dragon' });
    const end = boss(seen.at(-1)!);
    expect(end).toMatchObject({ won: true, title: 'Floor 2 of 2, room 5', monster: { id: 'dragon', hp: 0 }, floor: { n: 2, of: 2, name: 'Catacombs' } });
    const loot = seen.find((g) => boss(g).kind === 'LOOT')!;
    expect(boss(loot)).toMatchObject({ at: 5, title: 'Floor 1 of 2, room 6' });
    expect(boss(loot).rooms).toHaveLength(6);
    expect(at(loot, 'RARE')).toBeDefined();
    expect(ffaView(loot).scores!.every((s) => Number.parseInt(String(s)) >= 6)).toBe(true);
    const names = new Set(seen.filter((g) => boss(g).rooms![boss(g).at] === 'BOSS').map((g) => boss(g).monster!.id));
    expect(names.size).toBe(2); // another boss on every floor
    const hp = (floor: number) => boss(seen.find((g) => boss(g).floor!.n === floor && boss(g).at === 0)!).monster!.max;
    expect(hp(2)).toBeGreaterThan(hp(1));
  });

  it('the altar takes a heart for an item, an elite monster leaves one', () => {
    let [altars, elites] = [0, 0];
    for (const seed of seeds(12)) {
      const seen = run(seed, { floors: 1 });
      seen.forEach((g, i) => {
        const next = seen[i + 1];
        if (!next) return;
        const [a, b] = [boss(g), boss(next)];
        const gained = b.relics!.flat().length - a.relics!.flat().length;
        if (a.kind === 'ALTAR' && ffaEvents(next).length > ffaEvents(g).length && gained === 1 && b.kind === 'ALTAR' && ffaView(next).current === ffaView(g).current) altars++;
        if (a.kind === 'ELITE' && b.kind !== 'ELITE') {
          expect(gained).toBeGreaterThanOrEqual(1);
          elites++;
        }
      });
    }
    expect(altars).toBeGreaterThan(0);
    expect(elites).toBeGreaterThan(0);
  });

  it('a new room gives a heart for every ring and for the grail, and says how many', () => {
    // This run has the grail and two rings when a monster falls with dart 62.
    let g = game(23, { level: 3, lives: 6 }, ['A', 'B', 'C']);
    let before = g;
    for (let i = 0; i < 62; i++) [before, g] = [g, ffaThrow(g, S(at(g, 'RARE') ?? at(g, 'CHEST') ?? 20, 2))];
    expect([ffaView(before).scores, ffaView(g).scores]).toEqual([['5♥', '3♥', '6♥'], ['6♥', '6♥', '7♥']]);
    expect(ffaEvents(g).filter((e) => e.kind === 'HEAL').slice(-2).map((e) => [e.who, e.big, e.text])).toEqual([['A, C', '+1', 'Holy grail'], ['B', '+3', 'Holy grail + Troll ring']]);
  });

  it('always ends, whatever is thrown, and undo leads back exactly', () => {
    let seed = 7;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let k = 0; k < 12; k++) {
      let g = game(k, { dungeon: k % 4 > 0, level: ((k % 3) + 1) as 1 | 2 | 3, floors: ((k % 2) + 1) as 1 | 2 }, ['A', 'B', 'C']);
      for (let i = 0; i < 1500 && ffaView(g).winner === null; i++) { const s = Math.floor(rand() * 21); g = ffaThrow(g, s ? S(s, (Math.floor(rand() * 3) + 1) as Multiplier) : M); }
      const v = ffaView(g);
      expect(v.winner).not.toBeNull();
      expect(v.items!.every((x) => x.segment >= 1 && x.segment <= 20)).toBe(true);
      expect(ffaView(ffaThrow(ffaUndo(g), g.darts.at(-1)!))).toEqual(v);
    }
  });
});
