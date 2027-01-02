import { describe, expect, it } from 'vitest';
import { BOSSES, type BossRules } from './boss.ts';
import { NATURE } from './bossNature.ts';
import { bandAt, RING_AIM, ringAttack, ringZones, type RingAim } from './bossRings.ts';
import { ffaEvents, ffaThrow, ffaUndo, ffaView as play, newFfa, type FfaDart, type FfaGame, type FfaView } from './ffa.ts';
import type { Multiplier } from './scoring.ts';

/** A dart as AutoDarts sends it: with a place, somewhere in its number. */
const S = (segment: number, multiplier: Multiplier = 1, r = 0.79): FfaDart => ({ segment, multiplier, x: 0, y: -r });
const hand = ({ segment, multiplier }: FfaDart): FfaDart => ({ segment, multiplier });
const MISS: FfaDart = { segment: 0, multiplier: 0 };
const BULL = S(50, 1, 0.01);
const game = (rules: Partial<BossRules> = {}, seed = 1, names = ['A', 'B']) => newFfa({ game: 'BOSS', names, startingScore: 0, mode: 'STRAIGHT_OUT', legsToWin: 1, seed, boss: { dungeon: true, level: 2, lives: 5, length: 2, floors: 1, rings: 1, steps: false, moods: true, spares: true, magic: true, circles: true, ...rules } });
const seen = new WeakMap<FfaGame, FfaView>();
const view = (g: FfaGame) => seen.get(g) ?? (seen.set(g, play(g)), seen.get(g)!);
const boss = (g: FfaGame) => view(g).boss!;
const danger = (g: FfaGame) => { const s = boss(g).strike; return s && !s.dodged ? s : undefined; };
const shields = (g: FfaGame) => view(g).items!.filter((x) => x.kind === 'RUNE' && x.extra).map((x) => x.segment);
/** `careful`: shields, and doubles on the numbers that dodge. */
const smart = (g: FfaGame, careful = false): FfaDart => {
  const b = boss(g);
  if (b.kind === 'DOORS') return S(11);
  if (b.choice) return S(b.choice.options[0]!.segments[1]!);
  if (b.play) return S(b.play.targets[0]!.segments[0]!);
  if (b.circle) return b.circle.at === 'BULL' ? BULL : S(20, b.circle.at === 'TRIPLE' ? 3 : 2, RING_AIM[b.circle.at].r);
  const s = danger(g);
  if (s?.zone.length) return S(s.zone[0]!, careful ? 2 : 1);
  const shield = view(g).items!.find((x) => x.kind === 'SHIELD');
  if (careful && shield) return S(shield.segment);
  if (b.minions?.length) return S(b.minions[0]!.segment, 3);
  return S([20, 19, 18, 17, 16, 14].find((n) => !b.slips!.includes(n) && !view(g).aims!.some((a) => a.segment === n)) ?? 20, 3);
};
function seek(test: (g: FfaGame) => unknown, rules: Partial<BossRules> = {}, darts = 80, careful = false): FfaGame {
  for (let seed = 0; seed < 150; seed++) {
    let g = game(rules, seed);
    for (let i = 0; i < darts && view(g).winner === null; i++) {
      if (test(g)) return g;
      g = ffaThrow(g, smart(g, careful));
    }
  }
  throw new Error('No such game');
}
const last = (g: FfaGame) => ffaEvents(g).at(-1)!;
const health = (g: FfaGame, i: number) => boss(g).health![i]!.now;

describe('how close is a dart', () => {
  const attack = (at: RingAim, level: 1 | 2 | 3 = 2, hp = true) => ringAttack({ name: 'X', at }, level, hp, 10);
  it('the further from the bull or the ring, the more it hurts', () => {
    const takes = (at: RingAim, r: number) => bandAt(attack(at), S(20, 1, r))!.damage;
    expect([0.2, 0.4, 0.5, 0.7, 0.9].map((r) => takes('BULL', r))).toEqual([10, 20, 30, 40, 50]);
    expect([0.6, 0.5, 0.7, 0.3, 0.9].map((r) => takes('TRIPLE', r))).toEqual([0, 10, 10, 30, 30]);
    expect([0.98, 0.9, 0.8, 0.2].map((r) => takes('DOUBLE', r))).toEqual([0, 10, 20, 50]);
  });
  it('the number itself is enough for the best ring, off the board is none, and a single typed by hand is in the middle', () => {
    expect(bandAt(attack('BULL'), hand(BULL))!.damage).toBe(0);
    expect(bandAt(attack('BULL'), hand(S(20, 3)))!.damage).toBe(40);
    expect(bandAt(attack('TRIPLE'), hand(S(7, 3)))!.damage).toBe(0);
    expect(bandAt(attack('DOUBLE'), hand(S(7, 2)))!.damage).toBe(0);
    expect(bandAt(attack('DOUBLE'), hand(S(7)))!.damage).toBe(30);
    expect(bandAt(attack('BULL'), { ...MISS, x: 0, y: 1.05 })).toBeUndefined();
  });
  it('the rings cover the whole board, each place once', () => {
    for (const at of ['BULL', 'TRIPLE', 'DOUBLE'] as const) for (const hp of [true, false]) for (const level of [1, 2, 3] as const) {
      const zones = ringZones(attack(at, level, hp));
      expect(zones[0]!.from).toBe(0);
      expect(zones.at(-1)!.to).toBe(1);
      zones.slice(1).forEach((z, i) => expect(z.from).toBeCloseTo(zones[i]!.to, 6));
      for (const z of zones) expect(bandAt(attack(at, level, hp), S(20, 1, (z.from + z.to) / 2))!.damage).toBe(z.band.damage);
    }
  });
});

describe('ring attacks', () => {
  const hp = { hp: true, lives: 100 };
  const ready = (g: FfaGame) => boss(g).circle?.at === 'BULL' && health(g, view(g).current) > 60 && !boss(g).block![view(g).current] && !boss(g).relics!.flat().length;

  it('only come while the darts have a position', () => {
    for (let seed = 0; seed < 25; seed++) {
      let g = game({ dungeon: false, monster: 'demon', lives: 20 }, seed);
      for (let i = 0; i < 60 && view(g).winner === null; i++) {
        expect(boss(g).circle).toBeUndefined();
        g = ffaThrow(g, hand(smart(g)));
      }
    }
    expect(boss(seek((g) => boss(g).circle, { dungeon: false, monster: 'demon' })).circle!.name).toBe('Evil eye');
    expect(() => seek((g) => boss(g).circle, { circles: false }, 20)).toThrow();
    for (const { id } of BOSSES) expect(NATURE[id]!.rings).toBeDefined();
  }, 20_000);

  it('the first dart decides, and does nothing else', () => {
    const g = seek(ready, hp);
    const me = view(g).current;
    expect([view(g).items, view(g).aims, danger(g)]).toEqual([[], [], undefined]);
    const [near, far, off] = [BULL, S(20, 1, 0.9), MISS].map((d) => ffaThrow(g, d));
    expect([near, far, off].map((x) => health(x!, me))).toEqual([health(g, me), health(g, me) - 50, 10]);
    for (const x of [near!, far!, off!]) {
      expect(boss(x).monster!.hp).toBe(boss(g).monster!.hp);
      expect(boss(x).circle).toBeUndefined();
      expect(boss(x).landed!.name).toBe(boss(g).circle!.name);
      expect(view(x).visit).toHaveLength(1);
      expect(view(ffaUndo(x))).toEqual(view(g));
    }
    expect([last(near!).big, last(far!).big, last(off!).text]).toEqual(['Unharmed', '-50', `${boss(g).circle!.name}: off the board`]);
    expect(boss(ffaThrow(near!, S(20))).landed).toBeUndefined();
  });

  it('with hardly any health left a miss is the end of the turn', () => {
    const g = seek((x) => boss(x).circle && view(x).scores![view(x).current] === '♥' && !boss(x).block![view(x).current] && !boss(x).relics!.flat().length, { lives: 2 });
    const me = view(g).current;
    const x = ffaThrow(g, MISS);
    expect(view(x).scores![me]).toBe('DOWN');
    expect(view(x).visit).toHaveLength(0);
  });
});

describe('dark magic', () => {
  const magic = (g: FfaGame) => danger(g)?.special === 'MAGIC' && !view(g).visit.length && shields(g).length > 0 && !boss(g).relics!.flat().length && !boss(g).charge && !boss(g).combo;

  it('nothing but a magic shield helps, and the next dart says how much', () => {
    const hand = (x: FfaGame) => boss(x).arms![view(x).current]!.hand;
    const g = seek((x) => magic(x) && hand(x) !== 'MACE' && boss(x).spare![view(x).current] === 0 && boss(x).block![view(x).current] === 0 && view(x).scores![view(x).current] === '5♥');
    const me = view(g).current;
    expect(danger(g)).toMatchObject({ zone: [], everyone: false, damage: 2 });
    expect(view(g).hint).toContain('Hit a magic shield on');
    const on = shields(g)[0]!;
    const plain = smart(g).segment;
    const lost = (...darts: FfaDart[]) => { const x = darts.reduce(ffaThrow, g); return { lost: 5 - Number.parseInt(String(view(x).scores![me])), block: boss(x).block![me] }; };
    expect(lost(MISS, MISS, MISS)).toEqual({ lost: 2, block: 0 });
    expect(lost(S(on), MISS, MISS)).toEqual({ lost: 2, block: 0 });
    expect(lost(S(on), S(plain), MISS)).toEqual({ lost: 1, block: 0 });
    expect(lost(MISS, S(on), S(plain, 2))).toEqual({ lost: 0, block: 0 });
    // What it does not need is kept.
    expect(lost(S(on), S(plain, 3), MISS)).toEqual({ lost: 0, block: 1 });
    const stunned = seek((x) => magic(x) && hand(x) === 'MACE');
    const after = [S(shields(stunned)[0]!), S(smart(stunned).segment, 3), MISS].reduce(ffaThrow, stunned);
    expect(boss(after).block![view(stunned).current]).toBe(3);
  });

  it('a shield or a kept dodge does not stop it, and both stay', () => {
    for (const what of ['block', 'spare'] as const) {
      const g = seek((x) => magic(x) && boss(x)[what]![view(x).current]! > 0, { lives: 20 }, 120, true);
      const me = view(g).current;
      const x = [MISS, MISS, MISS].reduce(ffaThrow, g);
      expect(ffaEvents(x).slice(ffaEvents(g).length).map((e) => `${e.kind} ${e.text}`)).toEqual(expect.arrayContaining([expect.stringMatching(/^HURT Dark magic/)]));
      expect(boss(x)[what]![me]).toBe(boss(g)[what]![me]);
    }
  }, 20_000);

  it('its shields are never locked or burning', () => {
    let many = 0;
    for (let seed = 0; seed < 30; seed++) {
      let g = game({ floors: 2, lives: 20 }, seed);
      for (let i = 0; i < 120 && view(g).winner === null; i++) {
        if (danger(g)?.special === 'MAGIC') {
          many++;
          expect(boss(g).ground!.some((x) => shields(g).includes(x.segment))).toBe(false);
        }
        g = ffaThrow(g, smart(g));
      }
    }
    expect(many).toBeGreaterThan(15);
  }, 30_000);

  it('one by one: magic shields from the second fight, dark magic after them; none of it in games from before', () => {
    const order = (rules: Partial<BossRules>) => {
      const from: Record<string, number> = {};
      for (let seed = 0; seed < 8; seed++) {
        let g = game({ steps: true, floors: 2, lives: 20, ...rules }, seed);
        let fights = 0;
        let was = '';
        for (let i = 0; i < 300 && view(g).winner === null; i++) {
          const b = boss(g);
          const now = b.monster ? `${b.floor!.n} ${b.at}` : was;
          if (now !== was) fights++;
          was = now;
          if (view(g).items!.some((x) => x.kind === 'RUNE' && !x.extra)) from.RUNE = Math.min(from.RUNE ?? 9, fights);
          if (danger(g)?.special === 'MAGIC') from.MAGIC = Math.min(from.MAGIC ?? 9, fights);
          g = ffaThrow(g, smart(g));
        }
      }
      return from;
    };
    expect(order({})).toEqual({ RUNE: 2, MAGIC: 4 });
    expect(order({ magic: undefined })).toEqual({ RUNE: 6 });
  }, 30_000);
});

it('games with everything end, and undo leads back exactly', () => {
  let seed = 9;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let rings = 0;
  for (let k = 0; k < 12; k++) {
    const hp = k % 2 > 0;
    let g = game({ dungeon: k % 3 > 0, floors: ((k % 2) + 1) as 1 | 2, level: ((k % 3) + 1) as 1 | 2 | 3, lives: hp ? 200 : 10, hp, steps: k % 4 > 2, monster: BOSSES[k % 4]!.id }, k);
    for (let i = 0; i < 900 && view(g).winner === null; i++) {
      const r = rand();
      const next = ffaThrow(g, r < 0.7 ? smart(g) : r < 0.8 ? MISS : S(1 + Math.floor(rand() * 20), 1, 0.1 + 0.8 * rand()));
      rings += Number(!!boss(next).circle);
      if (i % 19 === 0) expect(view(ffaUndo(next))).toEqual(view(g));
      g = next;
    }
    expect(view(g).winner).not.toBeNull();
    ffaEvents(g).forEach((e) => expect(`${e.who} ${e.big} ${e.text}`).not.toMatch(/undefined|NaN/));
  }
  expect(rings).toBeGreaterThan(10);
}, 30_000);
