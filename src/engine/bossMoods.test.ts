import { describe, expect, it } from 'vitest';
import { BOSSES, MONSTERS, type BossRules } from './boss.ts';
import { HEAD_RAGE, MOODS, reaches, spot, type Part } from './bossMoods.ts';
import { ffaEvents, ffaThrow, ffaUndo, ffaView as play, newFfa, type FfaGame, type FfaView } from './ffa.ts';
import { TONE } from './ffaFx.ts';
import type { DartInput, Multiplier } from './scoring.ts';

const S = (segment: number, multiplier: Multiplier = 1): DartInput => ({ segment, multiplier });
const M = S(0, 0);
const game = (rules: Partial<BossRules> = {}, seed = 1, names = ['A', 'B']) => newFfa({ game: 'BOSS', names, startingScore: 0, mode: 'STRAIGHT_OUT', legsToWin: 1, seed, boss: { dungeon: true, level: 2, lives: 5, length: 2, floors: 3, rings: 1, steps: false, moods: true, ...rules } });
/** Every view replays the whole game: once per dart is enough. */
const seen = new WeakMap<FfaGame, FfaView>();
const ffaView = (g: FfaGame) => seen.get(g) ?? (seen.set(g, play(g)), seen.get(g)!);
const boss = (g: FfaGame) => ffaView(g).boss!;
const over = (g: FfaGame) => ffaView(g).winner !== null;
const fresh = (g: FfaGame) => !ffaView(g).visit.length;
const fight = (g: FfaGame) => !!boss(g).monster && !boss(g).choice;
const is = (g: FfaGame, id: string) => fight(g) && boss(g).monster!.id === id;
const danger = (g: FfaGame) => { const s = boss(g).strike; return s && !s.dodged ? s : undefined; };
const on = (g: FfaGame, kind: string) => ffaView(g).items!.filter((x) => x.kind === kind).map((x) => x.segment);
/** Numbers that only score, the high ones first. */
const plain = (g: FfaGame) => {
  const taken = [...ffaView(g).aims!.map((a) => a.segment), ...(boss(g).slips ?? [])];
  return Array.from({ length: 20 }, (_, i) => 20 - i).filter((s) => !taken.includes(s));
};
/** Good play: what is on offer, small enemies, dodge or block, then damage where the monster is strongest. */
const smart = (g: FfaGame, dodge: Multiplier = 1): DartInput => {
  const b = boss(g);
  if (b.kind === 'DOORS') return S(11);
  if (b.choice) return S(b.choice.options[0]!.segments[1]!);
  if (b.play) return S(b.play.targets[0]!.segments[0]!);
  const s = danger(g);
  if (s && !b.block![ffaView(g).current]) return S((s.special === 'CRUSH' ? on(g, 'SHIELD') : s.zone)[0] ?? 20, dodge);
  if (b.minions?.length) return S(b.minions[0]!.segment, 3);
  const part = [...(b.monster?.parts ?? [])].sort((x, y) => y.hp - x.hp).find((x) => x.hits !== 'ALL');
  return S(plain(g).find((n) => !part || reaches(part, n)) ?? 20, 3);
};
/** The first moment, seed by seed, that the test is about. */
function seek(test: (g: FfaGame) => unknown, rules: Partial<BossRules> = {}, darts = 60, dodge: Multiplier = 1): FfaGame {
  for (let seed = 0; seed < 300; seed++) {
    let g = game(rules, seed);
    for (let i = 0; i < darts; i++) {
      if (test(g)) return g;
      if (over(g)) break;
      g = ffaThrow(g, smart(g, dodge));
    }
  }
  throw new Error('No such game');
}
const event = (g: FfaGame, big: string) => ffaEvents(g).some((e) => e.big === big);
const single = (monster: string) => ({ dungeon: false, monster });

describe('every monster gets angry in its own way', () => {
  it('has one to three lines on its health, the last one makes it angry', () => {
    for (const { id } of [...MONSTERS, ...BOSSES]) {
      const { lines } = MOODS[id]!;
      if (id === 'hydra') continue;
      expect(lines!.length).toBeGreaterThan(0);
      expect(lines!.length).toBeLessThan(4);
      expect([...lines!].sort((a, b) => b.at - a.at)).toEqual(lines);
      expect(lines!.at(-1)!.rage || id === 'goblin').toBeTruthy();
    }
    const at = Object.values(MOODS).map((m) => m.lines!.at(-1)?.at);
    expect(new Set(at).size).toBeGreaterThan(5);
  });

  it('the first of several floors has only the last line', () => {
    const first = (rules: Partial<BossRules>, n: number) => boss(seek((g) => is(g, 'bat') && fresh(g) && boss(g).floor!.n === n, rules, 250)).monster!.lines!.length;
    expect(first({ steps: true }, 1)).toBe(1);
    expect(first({ steps: false }, 1)).toBe(2);
  });

  it('crossing a line does what it says, once', () => {
    const g = seek((x) => is(x, 'bat') && boss(x).monster!.lines!.length === 2 && boss(x).monster!.hp - boss(x).monster!.lines![0]!.at! <= 30 && !boss(x).minions!.length && !danger(x) && plain(x)[0]! >= 15);
    const next = ffaThrow(g, S(plain(g)[0]!, 3));
    expect(boss(next).minions!.map((m) => m.name)).toEqual(['Little bat', 'Little bat']);
    expect(boss(next).monster!.lines).toHaveLength(1);
    expect(event(next, 'Little bats')).toBe(true);
  });

  it('an angry bat changes sides after every dart', () => {
    const g = seek((x) => is(x, 'bat') && boss(x).monster!.angry && fresh(x) && boss(x).monster!.hp > 10);
    const sides = [g, ffaThrow(g, M), [M, M].reduce(ffaThrow, g)].map((x) => spot(boss(x).slips!)!.where);
    expect(sides[0]).not.toBe(sides[1]);
    expect(sides[2]).toBe(sides[0]);
  });

  it('a goblin runs away with the loot, and the run goes on', () => {
    const g = seek((x) => is(x, 'goblin') && boss(x).charge?.flees && fresh(x));
    expect(boss(g).strike).toBeUndefined();
    let x = g;
    for (let i = 0; i < 12 && boss(x).monster; i++) x = ffaThrow(x, M);
    expect(event(x, 'Got away')).toBe(true);
    expect([boss(x).monster, over(x)]).toEqual([undefined, false]);
  });
});

describe('monsters in parts', () => {
  const part = (hits: Part['hits']): Part => ({ name: '', hits, hp: 1, max: 1 });
  it('odd, even, all, left and right', () => {
    expect([19, 20, 25].map((s) => reaches(part('ODD'), s))).toEqual([1, 0, 1]);
    expect([19, 20, 50].map((s) => reaches(part('EVEN'), s))).toEqual([0, 1, 1]);
    expect([19, 20].map((s) => reaches(part('ALL'), s))).toEqual([0.5, 0.5]);
    expect([11, 6].map((s) => reaches(part('LEFT'), s))).toEqual([1, 0]);
    expect(spot([1, 3, 5, 7, 9, 11, 13, 15, 17, 19])).toMatchObject({ where: 'even' });
    expect(spot([10, 15, 2, 17, 3, 19, 7, 16, 8])).toMatchObject({ where: 'top' });
    expect(spot([])).toBeUndefined();
  });

  it('the hydra: a dart hits its own head, and the middle one for half', () => {
    const g = seek((x) => is(x, 'hydra') && !danger(x) && plain(x).length > 2, single('hydra'));
    const s = plain(g)[0]!;
    const next = ffaThrow(g, S(s));
    const lost = boss(g).monster!.parts!.map((p, i) => p.hp - boss(next).monster!.parts![i]!.hp);
    expect(lost[1]).toBeGreaterThan(0);
    expect(lost[s % 2 ? 2 : 0]).toBe(0);
    expect(Math.abs(lost[s % 2 ? 0 : 2]! - 2 * lost[1]!)).toBeLessThan(2);
    expect(boss(next).monster!.hp).toBe(boss(next).monster!.parts!.reduce((sum, p) => sum + p.hp, 0));
  });

  it('a dead head stays dead for one more turn and grows back weaker; all three dead is the end', () => {
    const g = seek((x) => is(x, 'hydra') && boss(x).monster!.parts!.some((p) => p.back === 2), single('hydra'));
    expect(event(g, HEAD_RAGE.big)).toBe(true);
    const k = boss(g).monster!.parts!.findIndex((p) => p.back === 2);
    const before = boss(g).monster!.parts![k]!;
    let x = g;
    const turn = () => { const n = ffaView(x).legs[0]!.length + Number(fresh(x)); while (!over(x) && !(fresh(x) && ffaView(x).legs[0]!.length >= n)) x = ffaThrow(x, M); };
    turn();
    expect(boss(x).monster!.parts![k]).toMatchObject({ hp: 0, back: 1 });
    turn();
    const after = boss(x).monster!.parts![k]!;
    expect(after.hp).toBe(after.max);
    expect(after.max).toBe(Math.max(5, Math.round(before.max / 2)));
    const won = seek((y) => over(y) && boss(y).won, { ...single('hydra'), level: 1, lives: 20 }, 400);
    expect(boss(won).monster!.parts!.every((p) => !p.hp)).toBe(true);
  }, 20_000);

  it('a slime becomes two, one on each half', () => {
    const g = seek((x) => is(x, 'slime') && boss(x).monster!.parts?.some((p) => !p.hp));
    const dead = boss(g).monster!.parts!.find((p) => !p.hp)!;
    expect(dead.back).toBeUndefined();
    expect(spot(boss(g).slips!)!.where).toBe(dead.hits === 'LEFT' ? 'right' : 'left');
  });
});

describe('the other new things', () => {
  it('a double dodges twice and a triple three times; the rest is kept, and used when nothing else helps', () => {
    const spares = { spares: true };
    const once = (g: FfaGame) => fight(g) && fresh(g) && danger(g)?.left === 1 && danger(g)!.zone.length > 0 && !boss(g).ground!.length && !boss(g).spare!.some(Boolean);
    const g = seek(once, spares);
    const p = ffaView(g).current;
    const kept = [1, 2, 3].map((m) => boss(ffaThrow(g, S(danger(g)!.zone[0]!, m as Multiplier))).spare![p]);
    expect(kept).toEqual([0, 1, 2]);
    // Both strikes of a double attack with one dart, and nothing left.
    const two = seek((x) => fight(x) && danger(x)?.left === 2 && !boss(x).ground!.length && !boss(x).spare!.some(Boolean), { ...spares, level: 3 }, 120);
    const hit = ffaThrow(two, S(danger(two)!.zone[0]!, 2));
    expect(ffaEvents(hit).some((e) => e.big === 'Double dodge' && e.text === 'Both strikes miss')).toBe(true);
    expect(boss(hit).spare![ffaView(two).current]).toBe(0);
    // A kept one works like a dodge: three misses, and nobody is hurt.
    const saved = seek((x) => fight(x) && fresh(x) && danger(x)?.left === 1 && danger(x)!.special !== 'CRUSH' && boss(x).spare![ffaView(x).current] === 1 && !boss(x).charge, spares, 60, 2);
    const me = ffaView(saved).current;
    const after = [M, M, M].reduce(ffaThrow, saved);
    const count = (x: FfaGame, what: (e: { kind: string; big: string }) => boolean) => ffaEvents(x).filter(what).length;
    expect(count(after, (e) => e.big === 'Spare dodge')).toBe(count(saved, (e) => e.big === 'Spare dodge') + 1);
    expect(count(after, (e) => e.kind === 'HURT')).toBe(count(saved, (e) => e.kind === 'HURT'));
    expect(boss(after).spare![me]).toBe(0);
    // A game from before plays on as it was.
    const old = seek((x) => fight(x) && fresh(x) && danger(x)?.left === 2 && !boss(x).ground!.length, { level: 3 }, 120);
    expect(danger(ffaThrow(old, S(danger(old)!.zone[0]!, 3)))!.left).toBe(1);
  });

  it('nothing hurts the demon while a candle burns', () => {
    const g = seek((x) => is(x, 'demon') && boss(x).minions!.some((m) => m.ward) && plain(x).length, single('demon'));
    expect(boss(ffaThrow(g, S(plain(g)[0]!, 3))).monster!.hp).toBe(boss(g).monster!.hp);
  });

  it('a tired ogre and a fallen minotaur take double damage, and do not strike', () => {
    for (const id of ['ogre', 'minotaur']) {
      const g = seek((x) => is(x, id) && boss(x).dazed && fresh(x), {}, 200);
      expect(danger(g)).toBeUndefined();
    }
  }, 20_000);

  it('the ink hides what lies on the board, but not what helps right now', () => {
    const g = seek((x) => is(x, 'kraken') && on(x, 'INK').length, single('kraken'));
    expect(new Set(ffaView(g).items!.filter((x) => !x.extra).map((x) => x.kind))).toEqual(new Set(['INK']));
  });

  it('good and bad news are told apart', () => {
    expect([TONE.HEAL, TONE.DODGE, TONE.POISON, TONE.RAGE, TONE.DOOR]).toEqual(['good', 'good', 'bad', 'bad', undefined]);
    const g = seek((x) => event(x, 'Flies away'));
    expect(ffaEvents(g).find((e) => e.big === 'Flies away')!.bad).toBe(true);
  });

  it('every game ends, every line is crossed some time, and undo leads back exactly', () => {
    let seed = 5;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const told = new Set<string>();
    for (let k = 0; k < 18; k++) {
      const hp = k % 2 > 0;
      let g = game({ dungeon: k % 4 > 0, floors: ((k % 3) + 1) as 1 | 2 | 3, level: ((k % 3) + 1) as 1 | 2 | 3, lives: hp ? 300 : 15, hp, steps: k % 5 > 3, spares: k % 4 !== 1, monster: BOSSES[(k >> 2) % 4]!.id }, k, ['A', 'B', 'C'].slice(0, 1 + (k % 3)));
      for (let i = 0; i < 900 && !over(g); i++) {
        const s = Math.floor(rand() * 21);
        const next = ffaThrow(g, rand() < 0.75 ? smart(g, k % 4 === 2 ? 2 : 1) : s ? S(s, (Math.floor(rand() * 3) + 1) as Multiplier) : M);
        if (i % 17 === 0) expect(ffaView(ffaUndo(next))).toEqual(ffaView(g));
        const { monster } = boss(next);
        if (monster) expect(monster.hp >= 0 && monster.hp <= monster.max && Number.isInteger(monster.hp)).toBe(true);
        g = next;
      }
      expect(over(g)).toBe(true);
      ffaEvents(g).forEach((e) => { told.add(e.big); expect(`${e.big} ${e.text}`).not.toMatch(/undefined|NaN/); });
    }
    const all = [HEAD_RAGE, ...Object.values(MOODS).flatMap((m) => m.lines!)].map((m) => m.big);
    expect(all.filter((big) => !told.has(big))).toEqual([]);
  }, 30_000);
});
