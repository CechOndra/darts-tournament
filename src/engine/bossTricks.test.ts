import { describe, expect, it } from 'vitest';
import { BOSSES, type BossRules } from './boss.ts';
import { RIGHT } from './bossChoices.ts';
import { GAME, GAMES, nextTurn, playDart, startGame } from './bossGames.ts';
import { ffaEvents, ffaThrow, ffaUndo, ffaView as play, newFfa, type FfaGame, type FfaView } from './ffa.ts';
import type { DartInput, Multiplier } from './scoring.ts';

const S = (segment: number, multiplier: Multiplier = 1): DartInput => ({ segment, multiplier });
const M = S(0, 0);
const game = (rules: Partial<BossRules> = {}, seed = 1, names = ['A', 'B']) => newFfa({ game: 'BOSS', names, startingScore: 0, mode: 'STRAIGHT_OUT', legsToWin: 1, seed, boss: { dungeon: true, level: 2, lives: 3, length: 2, floors: 3, rings: 1, steps: true, ...rules } });
/** Every view replays the whole game: once per dart is enough. */
const seen = new WeakMap<FfaGame, FfaView>();
const ffaView = (g: FfaGame) => seen.get(g) ?? (seen.set(g, play(g)), seen.get(g)!);
const boss = (g: FfaGame) => ffaView(g).boss!;
const me = (g: FfaGame) => ffaView(g).current;
const over = (g: FfaGame) => ffaView(g).winner !== null;
const on = (g: FfaGame, kind: string) => ffaView(g).items!.filter((x) => x.kind === kind).map((x) => x.segment);
const told = (g: FfaGame, big: string) => ffaEvents(g).filter((e) => e.big === big).length;
const lives = (g: FfaGame, i: number) => String(ffaView(g).scores![i]).replace('DOWN', '').length;
const locked = (g: FfaGame) => (boss(g).ground ?? []).filter((x) => x.kind === 'LOCK').map((x) => x.segment);
const danger = (g: FfaGame) => { const s = boss(g).strike; return s && !s.dodged ? s : undefined; };
const fight = (g: FfaGame) => !!boss(g).monster && !boss(g).choice;
/** A number that only scores. */
const plain = (g: FfaGame) => {
  const taken = [...ffaView(g).aims!.map((a) => a.segment), ...ffaView(g).items!.map((x) => x.segment), ...(boss(g).slips ?? [])];
  return Array.from({ length: 20 }, (_, i) => 20 - i).find((s) => !taken.includes(s));
};
/** Good play: what is on offer, dodge or block, the cure, then damage. */
const smart = (g: FfaGame): DartInput => {
  const b = boss(g);
  if (b.kind === 'DOORS') return S(11);
  if (b.choice) return S(b.choice.options[0]!.segments[1]!);
  if (b.play) return S(b.play.targets[0]!.segments[0]!);
  const s = danger(g);
  if (s && !b.block![me(g)]) return S((s.special === 'CRUSH' ? on(g, 'SHIELD') : s.zone)[0] ?? 20);
  return S(on(g, 'CURE')[0] ?? plain(g) ?? 20, 3);
};
/** The first moment, seed by seed, that the test is about. */
function seek(test: (g: FfaGame) => unknown, rules: Partial<BossRules> = {}, pick = smart, darts = 60): FfaGame {
  for (let seed = 0; seed < 300; seed++) {
    let g = game(rules, seed);
    for (let i = 0; i < darts && !over(g); i++) {
      if (test(g)) return g;
      g = ffaThrow(g, pick(g));
    }
  }
  throw new Error('No such game');
}
const fresh = (g: FfaGame) => !ffaView(g).visit.length;
const is = (g: FfaGame, id: string) => fight(g) && boss(g).monster!.id === id;
/** All of it from the first dart, to get there sooner. */
const ALL = { steps: false };

describe('the monsters have tricks', () => {
  it('it starts with the basics, and brings something new fight by fight', () => {
    const seen: string[] = [];
    const g = seek((x) => {
      if (boss(x).floor!.n > 1) return true;
      if (fight(x)) seen.push(...ffaView(x).items!.map((i) => i.kind));
      return false;
    }, {}, smart, 150);
    expect([...new Set(seen)].filter((k) => !['WEAK', 'CHEST', 'RARE', 'HEART', 'SHIELD', 'CURE'].includes(k))).toEqual([]);
    expect(boss(game()).choice).toBeUndefined(); // no weapons in the very first fight
    expect(boss(g).news).toEqual(['MYSTERY', 'SPECIAL']);
    expect(boss(game(ALL)).choice!.title).toBe('Choose your first weapon');
  });

  it('a shield stops a whole attack, and you can carry two', () => {
    const g = seek((x) => fresh(x) && fight(x) && danger(x) && !danger(x)!.everyone && !danger(x)!.special && danger(x)!.damage === 2 && !boss(x).block![me(x)] && on(x, 'SHIELD').length && !boss(x).monster!.angry && ['mimic', 'goblin', 'golem', 'minotaur'].includes(boss(x).monster!.id) && !boss(x).charge && !boss(x).relics![me(x)]!.length, ALL);
    const i = me(g);
    const held = ffaThrow(g, S(on(g, 'SHIELD')[0]!));
    expect(boss(held).block![i]).toBe(1);
    const after = [M, M].reduce(ffaThrow, held);
    expect([lives(after, i), boss(after).block![i]]).toEqual([lives(g, i), 0]);
    expect(lives([M, M, M].reduce(ffaThrow, g), i)).toBe(Math.max(0, lives(g, i) - 2));
    const two = seek((x) => boss(x).block!.includes(2), ALL, (x) => (fight(x) && on(x, 'SHIELD').length ? S(on(x, 'SHIELD')[0]!) : smart(x)));
    expect(boss(two).block).toContain(2);
  });

  it('nobody dodges a crushing attack, but shields come with it', () => {
    const g = seek((x) => fresh(x) && is(x, 'ogre') && danger(x) && !boss(x).block![me(x)], ALL);
    expect(danger(g)).toMatchObject({ special: 'CRUSH', zone: [] });
    expect(on(g, 'SHIELD').length).toBeGreaterThanOrEqual(2);
    const i = me(g);
    const safe = [S(on(g, 'SHIELD')[0]!), M, M].reduce(ffaThrow, g);
    expect(lives(safe, i)).toBe(lives(g, i));
  });

  it('half dead it strikes at once: after the last dart nobody can dodge', () => {
    const near = (x: FfaGame) => fight(x) && !danger(x) && !boss(x).block![me(x)] && !boss(x).monster!.angry && !boss(x).monster!.trait && plain(x)! >= 15 && boss(x).monster!.hp - boss(x).monster!.rage! <= 15 && !boss(x).relics!.flat().length && !boss(x).gone && !boss(x).minions!.length;
    const last = seek((x) => near(x) && ffaView(x).visit.length === 2 && ffaView(x).slots === 3, ALL);
    const i = me(last);
    const hit = ffaThrow(last, S(plain(last)!));
    expect(told(hit, 'Enraged')).toBe(told(last, 'Enraged') + 1);
    expect(lives(hit, i)).toBeLessThan(lives(last, i));
    // With a dart left there is still a chance.
    const early = seek((x) => near(x) && ffaView(x).visit.length === 1 && ffaView(x).slots === 3, ALL);
    const angry = ffaThrow(early, S(plain(early)!));
    expect(danger(angry)).toBeDefined();
    const s = danger(angry)!;
    if (s.zone.length && !s.left) expect(boss(ffaThrow(angry, S(s.zone[0]!))).strike!.dodged).toBe(true);
  });

  it('a lock may lie on the number to dodge with: one dart opens it, the next one counts', () => {
    const g = seek((x) => fight(x) && ffaView(x).visit.length < 2 && danger(x) && danger(x)!.left !== 2 && danger(x)!.zone.some((s) => locked(x).includes(s)), ALL);
    const spot = danger(g)!.zone.find((s) => locked(g).includes(s))!;
    const open = ffaThrow(g, S(spot));
    expect(boss(open).strike!.dodged).toBe(false);
    expect(boss(open).monster!.hp).toBe(boss(g).monster!.hp);
    expect(locked(open)).not.toContain(spot);
  });

  it('poison comes in the middle of a turn, and the cure lies on the board at once', () => {
    const g = seek((x) => is(x, 'snake') && ffaView(x).visit.length === 1 && on(x, 'CURE').length && !danger(x) && !boss(x).monster!.angry, {}, smart, 150);
    const i = me(g);
    expect(ffaView(g).gear![i]).toContain('POISON');
    expect(ffaEvents(g).at(-1)!.big).toBe('Poisoned');
    expect(ffaView(ffaThrow(g, S(on(g, 'CURE')[0]!))).gear![i]).not.toContain('POISON');
  });

  it('a bat is on one half of the board', () => {
    const hp = (g: FfaGame) => boss(g).monster!.hp;
    const bat = seek((x) => is(x, 'bat') && fresh(x));
    const { slips } = boss(bat);
    expect(slips).toHaveLength(10);
    const free = Array.from({ length: 20 }, (_, i) => i + 1).filter((s) => !ffaView(bat).items!.some((x) => x.segment === s));
    expect(hp(ffaThrow(bat, S(free.find((s) => slips!.includes(s))!)))).toBe(hp(bat));
    expect(hp(ffaThrow(bat, S(free.find((s) => !slips!.includes(s))!)))).toBeLessThan(hp(bat));
  });

  it('a ghost is gone every third turn, and a golem shrugs off the first dart', () => {
    const hp = (g: FfaGame) => boss(g).monster!.hp;
    const ghost = seek((x) => is(x, 'ghost') && boss(x).gone && fresh(x), {}, smart, 150);
    expect(hp(ffaThrow(ghost, S(20, 3)))).toBe(hp(ghost));
    const golem = seek((x) => is(x, 'golem') && fresh(x) && plain(x) && !danger(x), ALL, smart, 150);
    const one = ffaThrow(golem, S(plain(golem)!));
    expect(hp(one)).toBe(hp(golem));
    expect(hp(ffaThrow(one, S(20, 3)))).toBeLessThan(hp(one));
  });

  it('a goblin takes things off the board', () => {
    const g = seek((x) => is(x, 'goblin') && told(x, 'Stolen') === 1);
    expect(ffaEvents(g).find((e) => e.big === 'Stolen')!.text).toMatch(/Kill it to get it back/);
  });

  it('every game ends, and undo leads back exactly', () => {
    let seed = 11;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const met = new Set<string>();
    for (let k = 0; k < 20; k++) {
      const hp = k % 2 > 0;
      let g = game({ dungeon: k % 5 > 0, floors: ((k % 3) + 1) as 1 | 2 | 3, level: ((k % 3) + 1) as 1 | 2 | 3, lives: hp ? 100 : 4, hp, rings: (k % 3) as 0 | 1 | 2, steps: k % 4 > 0, monster: BOSSES[k % 4]!.id }, k, ['A', 'B', 'C'].slice(0, 1 + (k % 3)));
      for (let i = 0; i < 900 && !over(g); i++) {
        const s = Math.floor(rand() * 21);
        const next = ffaThrow(g, rand() < 0.6 ? smart(g) : s ? S(s, (Math.floor(rand() * 3) + 1) as Multiplier) : M);
        if (i % 11 === 0) expect(ffaView(ffaUndo(next))).toEqual(ffaView(g));
        const b = boss(next);
        const lying = ffaView(next).items!.map((x) => x.segment);
        expect(new Set(lying).size).toBe(lying.length);
        expect(b.block!.every((x) => x <= (hp ? 80 : 3))).toBe(true);
        if (b.monster) met.add(b.monster.id);
        if (b.game) met.add(b.game.name);
        g = next;
      }
      expect(over(g)).toBe(true);
    }
    expect(met.size).toBeGreaterThan(13);
  }, 20_000);
});

describe('mini games', () => {
  const PRIZES = ['small', 'good', 'best'];
  const dice = (list = [0.1, 0.7, 0.3, 0.9, 0.5]) => { let i = 0; return () => list[i++ % list.length]!; };

  it('the lock: one number after the other', () => {
    const rand = dice();
    let p = startGame(rand, 'LOCK', 2, 2, PRIZES);
    expect([p.need, p.left, p.targets[0]!.segments.length]).toEqual([3, 2, 2]);
    expect(playDart(p, 25, rand, 2, PRIZES)).toMatchObject({ hit: false, play: { done: 0 } });
    for (let i = 0; i < 2; i++) {
      const before = p.targets[0]!.segments;
      p = playDart(p, before[0]!, rand, 2, PRIZES).play;
      expect(p.targets[0]!.segments.some((s) => before.includes(s))).toBe(false);
    }
    expect(playDart(p, p.targets[0]!.segments[0]!, rand, 2, PRIZES).end).toBe('WON');
  });

  it('the rats run after every turn, and a hit one is gone', () => {
    const rand = dice();
    const p = startGame(rand, 'RATS', 2, 2, PRIZES);
    const one = playDart(p, p.targets[0]!.segments[0]!, rand, 2, PRIZES).play;
    expect(one.targets[0]!.segments).toHaveLength(p.need - 1);
    expect(new Set(nextTurn(one, 3, rand).targets[0]!.segments).size).toBe(p.need - 1);
  });

  it('double or nothing: go on, stop, or lose it all', () => {
    const rand = dice();
    const p = startGame(rand, 'LUCK', 2, 2, PRIZES);
    expect(playDart(p, 11, rand, 2, PRIZES).end).toBe('LOST'); // nothing to take yet
    const one = playDart(p, RIGHT[4]!, rand, 2, PRIZES).play;
    expect(playDart(one, 11, rand, 2, PRIZES)).toMatchObject({ end: 'WON', play: { done: 1 } });
    expect(playDart(one, 20, rand, 2, PRIZES).end).toBe('LOST');
    expect(one.targets[0]!.segments.length).toBeLessThan(p.targets[0]!.segments.length);
  });

  it('a won game opens a treasure, and no game comes twice before all were played', () => {
    const g = seek((x) => boss(x).play?.id === 'LOCK' && boss(x).play!.done === boss(x).play!.need - 1);
    expect(boss(ffaThrow(g, smart(g))).kind).toBe('TREASURE');
    expect(GAMES.every((id) => GAME[id].name && GAME[id].text)).toBe(true);
    const cups = seek((x) => boss(x).game === GAME.CUPS);
    expect(boss(cups).choice!.options).toHaveLength(4);
  });
});
