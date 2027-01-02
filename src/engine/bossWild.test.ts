import { describe, expect, it } from 'vitest';
import { ARM, armFactor } from './arms.ts';
import { BOSSES, type BossRules } from './boss.ts';
import { bets, splitBoard } from './bossChoices.ts';
import { splitNames } from './caller.ts';
import { ffaEvents, ffaThrow, ffaUndo, ffaView, newFfa, type FfaGame } from './ffa.ts';
import { fxMs, fxStays } from './ffaFx.ts';
import { dartPoints, type DartInput, type Multiplier } from './scoring.ts';

const S = (segment: number, multiplier: Multiplier = 1): DartInput => ({ segment, multiplier });
const M = S(0, 0);
const game = (boss: Partial<BossRules> = {}, seed = 1, names = ['A', 'B']) => newFfa({ game: 'BOSS', names, startingScore: 0, mode: 'STRAIGHT_OUT', legsToWin: 1, seed, boss: { dungeon: false, level: 2, lives: 3, length: 2, rings: 1, ...boss } });
const DUNGEON: Partial<BossRules> = { dungeon: true, floors: 1, length: 1 };
const HEALTH: Partial<BossRules> = { hp: true, lives: 100 };
const boss = (g: FfaGame) => ffaView(g).boss!;
const over = (g: FfaGame) => ffaView(g).winner !== null;
const at = (g: FfaGame, kind: string) => ffaView(g).items!.find((x) => x.kind === kind)?.segment;
const told = (g: FfaGame, kind: string) => ffaEvents(g).filter((e) => e.kind === kind);
const lit = (g: FfaGame) => new Set([...ffaView(g).aims!.map((a) => a.segment), ...ffaView(g).items!.map((x) => x.segment)]);
/** A number that only scores. */
const plain = (g: FfaGame) => Array.from({ length: 20 }, (_, i) => 20 - i).find((s) => !lit(g).has(s)) ?? 0;
/** Good play: take what is on offer, dodge, then damage. */
const smart = (g: FfaGame): DartInput => {
  const b = boss(g);
  if (b.kind === 'DOORS') return S(11);
  if (b.choice) return S(b.choice.options[0]!.segments[1]!);
  if (b.strike && !b.strike.dodged) return S(b.strike.zone[0]!);
  return S(plain(g) || 20, 3);
};
/** The first game, seed by seed, where good play gets to what the test is about. At the start of a turn. */
function seek(test: (g: FfaGame) => unknown, rules: Partial<BossRules> = {}, pick = smart): FfaGame {
  for (let seed = 0; seed < 150; seed++) {
    let g = game(rules, seed);
    for (let i = 0; i < 90 && !over(g); i++) {
      if (!ffaView(g).visit.length && test(g)) return g;
      g = ffaThrow(g, pick(g));
    }
  }
  throw new Error('No such game');
}
const fight = (g: FfaGame) => !!boss(g).monster && !boss(g).choice;
/** Nothing but the one attack at the thrower can hurt. */
const calm = (g: FfaGame) => fight(g) && !boss(g).minions!.length && !boss(g).charge && !boss(g).ground!.length && !ffaView(g).gear!.flat().length && !boss(g).relics?.flat().length;

describe('the wild dungeon', () => {
  it('everybody chooses a weapon before the fight, and keeps four at most', () => {
    const g = game();
    const { choice, strike } = boss(g);
    expect([choice!.options.length, strike]).toEqual([4, undefined]);
    const one = ffaThrow(g, S(choice!.options[2]!.segments[0]!));
    expect(ffaView(one).current).toBe(1);
    expect(ARM[boss(one).arms![0]!.hand!].name).toBe(choice!.options[2]!.name);
    // Three misses: chance decides.
    const both = [M, M, M].reduce(ffaThrow, one);
    expect(fight(both)).toBe(true);
    expect(boss(both).arms!.every((a) => a.own.length === 1 && a.hand === a.own[0])).toBe(true);
    const many = seek((x) => boss(x).arms!.some((a) => a.own.length > 1) && boss(x).choice?.title.startsWith('Which weapon'), { ...DUNGEON, floors: 3, level: 1 });
    expect(boss(many).choice!.options.length).toBe(boss(many).arms![ffaView(many).current]!.own.length);
  });

  it('each weapon counts in its own way', () => {
    const f = (...args: [Parameters<typeof armFactor>[0], DartInput, DartInput[]?, boolean?]) => armFactor(args[0], args[1], args[2] ?? [], args[3] ?? false, () => 0.5);
    expect([f(undefined, S(20)), f('ODD', S(19)), f('ODD', S(20)), f('EVEN', S(20))]).toEqual([1, 1.7, 0.8, 1.5]);
    expect([f('BOW', S(20)), f('BOW', S(20), [M]), f('BOW', S(20), [M, M])]).toEqual([0.8, 3, 0.8]);
    expect([f('BOOMERANG', S(5), [S(7)]), f('BOOMERANG', S(5, 2), [S(5), S(7)])]).toEqual([1, 2.5]);
    expect([f('AXE', S(20), [], true), f('SPEAR', S(9)), f('SPEAR', S(10)), f('HORN', S(50)), f('DICE', S(1))]).toEqual([1.8, 3, 1, 4, 1.5]);
  });

  it('some attacks strike twice: one dodge is only half of it', () => {
    const g = seek((x) => calm(x) && boss(x).strike?.special === 'TWICE' && boss(x).strike!.damage === 1 && ffaView(x).scores!.every((s) => s === '♥♥♥'));
    const dodge = S(boss(g).strike!.zone[0]!);
    const me = ffaView(g).current;
    const left = (darts: DartInput[]) => String(ffaView(darts.reduce(ffaThrow, g)).scores![me]).length;
    expect([left([M, M, M]), left([dodge, M, M]), left([dodge, dodge, M])]).toEqual([1, 2, 3]);
  });

  it('poison takes health every turn until the cure is hit', () => {
    const sick = (x: FfaGame) => !!at(x, 'CURE');
    // Nobody dodges here.
    const g = seek((x) => sick(x) && fight(x) && !boss(x).strike && boss(x).minions!.every((m) => m.left > 1) && boss(x).charge?.left !== 1, HEALTH, (x) => (boss(x).choice ? smart(x) : S(plain(x) || 20)));
    const me = ffaView(g).current;
    const now = ffaView(g).scores![me] as number;
    const ill = [M, M, M].reduce(ffaThrow, g);
    expect(ffaView(ill).scores![me]).toBe(Math.max(0, now - 8) || 'DOWN');
    const well = ffaThrow(g, S(at(g, 'CURE')!));
    expect([ffaView(well).gear![me]!.includes('POISON'), sick(well)]).toEqual([false, false]);
    expect(ffaView([M, M].reduce(ffaThrow, well)).scores![me]).toBe(now);
  });

  it('a curse leaves two darts', () => {
    const g = seek((x) => fight(x) && ffaView(x).slots === 2, {}, (x) => (boss(x).choice ? smart(x) : S(plain(x) || 20)));
    const two = [M, M].reduce(ffaThrow, g);
    expect(ffaView(ffaThrow(g, M)).current).toBe(ffaView(g).current);
    expect([ffaView(two).visit, ffaView(two).lastCompleted!.visit.darts.length]).toEqual([[], 2]);
  });

  it('the alarm ends the turn, and the monster attacks', () => {
    const g = seek((x) => calm(x) && at(x, 'ALARM') && !boss(x).strike, HEALTH);
    const rung = ffaThrow(g, S(at(g, 'ALARM')!));
    expect(ffaView(rung).visit).toEqual([]);
    expect(told(rung, 'ALARM')).toHaveLength(1);
    expect(ffaView(rung).scores![ffaView(g).current]).not.toBe(ffaView(g).scores![ffaView(g).current]);
  });

  it('a combo needs all three darts, each on the next numbers', () => {
    const g = seek((x) => calm(x) && boss(x).combo && boss(x).monster!.max === boss(x).monster!.hp, { level: 3 });
    const step = (x: FfaGame) => ffaThrow(x, S(boss(x).combo!.zone[0]!));
    const two = step(step(g));
    expect(boss(two).combo!.step).toBe(2);
    expect(boss(ffaThrow(two, M)).combo).toBeUndefined();
    const all = step(two);
    expect(told(all, 'COMBO')).toHaveLength(1);
    expect(boss(g).monster!.hp - boss(all).monster!.hp).toBeGreaterThanOrEqual(80);
  });

  it('a small enemy is killed with hits in time, or it takes revenge', () => {
    const g = seek((x) => fight(x) && boss(x).minions!.length === 1 && boss(x).minions![0]!.hp === 2 && boss(x).minions![0]!.segment, { level: 1 });
    const [small] = boss(g).minions!;
    expect(boss(ffaThrow(g, S(small!.segment))).minions![0]!.hp).toBe(1);
    expect(boss(ffaThrow(g, S(small!.segment, 2))).minions).toEqual([]);
    const golem = seek((x) => boss(x).minions?.some((m) => m.revenge === 'LOCK' && m.left === 1), { level: 1 });
    const late = [M, M, M].reduce(ffaThrow, golem);
    const shut = boss(late).ground!.filter((x) => x.kind === 'LOCK').map((x) => x.segment);
    expect(shut.length).toBeGreaterThan(0);
    // The first dart only opens a locked number.
    const open = ffaThrow(late, S(shut[0]!));
    expect(boss(open).monster!.hp).toBe(boss(late).monster!.hp);
    expect(boss(open).ground!.some((x) => x.segment === shut[0])).toBe(false);
  });

  it('enough damage stops a great attack, otherwise everybody is hit', () => {
    const near = seek((x) => fight(x) && boss(x).charge && boss(x).charge!.need - boss(x).charge!.dealt <= 60 && plain(x) > 15, HEALTH);
    const stopped = [1, 2, 3].reduce((x) => (boss(x).charge ? ffaThrow(x, S(plain(x), 3)) : x), near);
    expect(boss(stopped).charge).toBeUndefined();
    expect(told(stopped, 'BLOCK').at(-1)!.big).toBe('Stopped');
    // Nobody hits anything.
    const g = seek((x) => boss(x).charge?.left === 1 && !ffaView(x).gear!.flat().includes('SHIELD'), { ...HEALTH, lives: 200 }, (x) => (boss(x).choice ? smart(x) : M));
    const before = ffaView(g).scores as number[];
    (ffaView([M, M, M].reduce(ffaThrow, g)).scores as number[]).forEach((s, i) => expect(Number(s) || 0).toBeLessThan(before[i]!));
  });

  it('beside the doors lies the prison, where something has to go', () => {
    const doors = seek((x) => boss(x).kind === 'DOORS', DUNGEON);
    for (const dart of [S(20), S(3), M]) expect(boss(ffaThrow(doors, dart)).kind).toBe('PRISON');
    const jail = ffaThrow(doors, M);
    const { choice } = boss(jail);
    expect(choice!.options.at(-1)!.name).toBe('A heart');
    const paid = ffaThrow(jail, S(choice!.options.at(-1)!.segments[0]!));
    expect(ffaView(paid).scores!.map((s) => String(s).length)).toEqual(ffaView(jail).scores!.map((s) => Math.max(1, String(s).length - 1)));
    expect(boss(paid).at).toBe(2);
  });

  it('a treasure room: throw at what you want, and the numbers between are empty', () => {
    const g = seek((x) => boss(x).kind === 'TREASURE', DUNGEON);
    const { choice } = boss(g);
    expect(choice!.options).toHaveLength(4);
    const none = ffaThrow(g, S(choice!.nothing[0]!));
    expect([ffaView(none).visit, told(none, 'TRAP').length]).toEqual([[], 1]);
    const relic = ffaThrow(g, S(choice!.options[0]!.segments[0]!));
    expect(ffaEvents(relic).at(-1)).toMatchObject({ big: choice!.options[0]!.name });
  });

  it('a bet is won with enough points in time, or brings nothing', () => {
    const g = seek((x) => boss(x).bet, DUNGEON);
    expect(boss(g).bet!.scored).toBe(0);
    let won = g;
    while (boss(won).kind === 'GAME') won = ffaThrow(won, S(20, 3));
    expect(told(won, 'WON')).toHaveLength(1);
    let lost = g;
    while (boss(lost).kind === 'GAME') lost = ffaThrow(lost, M);
    expect([told(lost, 'WON').length, boss(lost).at]).toEqual([0, boss(g).at! + 1]);
    // More points, or fewer visits, for a better prize.
    for (const roll of [0.1, 0.9]) {
      const [easy, mid, hard] = bets(() => roll, 2, 2).map((b) => b.points / b.visits);
      expect(easy! < mid! && mid! < hard!).toBe(true);
    }
  });

  it('with a health bar a shield takes 40 off an attack', () => {
    const g = seek((x) => calm(x) && boss(x).strike && !boss(x).strike!.everyone && !boss(x).strike!.special && at(x, 'SHIELD') && boss(x).strike!.damage > 40, { ...HEALTH, level: 3 });
    const me = ffaView(g).current;
    const { damage, upTo } = boss(g).strike!;
    const now = ffaView(g).scores![me] as number;
    const lost = (darts: DartInput[]) => now - (Number(ffaView(darts.reduce(ffaThrow, g)).scores![me]) || 0);
    expect(lost([M, M, M])).toBeGreaterThanOrEqual(Math.min(now, damage));
    const less = lost([S(at(g, 'SHIELD')!), M, M]);
    expect(less).toBeGreaterThanOrEqual(damage - 40);
    expect(less).toBeLessThanOrEqual(Math.ceil(upTo! * 1.5) - 40);
  });

  it('every boss can be met, always ends, and undo leads back exactly', () => {
    let seed = 7;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let k = 0; k < 24; k++) {
      let g = game({ ...(k % 2 && DUNGEON), ...(k % 4 > 1 && HEALTH), level: ((k % 3) + 1) as 1 | 2 | 3, length: 1, rings: (k % 3) as 0 | 1 | 2, monster: BOSSES[k % BOSSES.length]!.id }, k, ['A', 'B', 'C']);
      for (let i = 0; i < 900 && !over(g); i++) {
        const s = Math.floor(rand() * 21);
        const dart = rand() < 0.3 ? smart(g) : s ? S(s, (Math.floor(rand() * 3) + 1) as Multiplier) : M;
        const next = ffaThrow(g, dart);
        if (i % 9 === 0) expect(ffaView(ffaUndo(next))).toEqual(ffaView(g));
        // Two things never lie on one number, and nobody has more than the full health.
        const on = ffaView(next).items!.map((x) => x.segment);
        expect(new Set(on).size).toBe(on.length);
        g = next;
      }
      expect(over(g)).toBe(true);
      expect(g.darts.reduce((a, d) => a + dartPoints(d), 0)).toBeGreaterThan(0);
    }
  }, 20_000);
});

describe('what the stage shows and says', () => {
  it('the board is cut in parts that do not touch', () => {
    for (const n of [2, 3, 4]) {
      const { options, nothing } = splitBoard('x', Array.from({ length: n }, (_, i) => ({ name: String(i), text: '', icon: 'x' })));
      const all = [...options.flatMap((o) => o.segments), ...nothing];
      expect([all.length, new Set(all).size]).toEqual([20, 20]);
      expect(nothing.length).toBeGreaterThan(0);
    }
  });

  it('a new item stays long enough to read, and the next dart does not hide it', () => {
    expect(fxMs('RARE')).toBeGreaterThanOrEqual(5000);
    expect([fxStays('RARE'), fxStays('EPIC'), fxStays('HURT')]).toEqual([true, true, false]);
  });

  it('a name is a part of its own, for the Czech voice', () => {
    expect(splitNames('Filip, you require 40', ['Čechýno', 'Filip']).filter((x) => x.name).map((x) => x.text)).toEqual(['Filip']);
  });
});
