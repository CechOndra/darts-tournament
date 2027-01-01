import { describe, expect, it } from 'vitest';
import { replayMoment } from '../services/replayMoment.ts';
import { boardTurn } from '../services/boardTurn.ts';
import type { BossRules } from './boss.ts';
import { ffaLength, ffaTitle } from './ffaGames.ts';
import { ffaEvents, ffaThrow, ffaUndo, ffaView, newFfa, type FfaGame } from './ffa.ts';
import { dartPoints, type DartInput, type Multiplier } from './scoring.ts';
import { createEmptyState } from './state.ts';

const S = (segment: number, multiplier: Multiplier = 1): DartInput => ({ segment, multiplier });
const M = S(0, 0);
const game = (boss: Partial<BossRules> = {}, seed = 1, names = ['A', 'B']) => newFfa({ game: 'BOSS', names, startingScore: 0, mode: 'STRAIGHT_OUT', legsToWin: 1, seed, boss: { dungeon: false, level: 2, lives: 3, length: 2, ...boss } });
const live = (ffa: FfaGame) => ({ ...createEmptyState(), meta: { id: 'm', name: 'x', createdAt: 1, kind: 'FFA' as const }, ffa });
/** Plays on until `stop`, each dart chosen from the board as it is. */
function until(g: FfaGame, pick: (g: FfaGame) => DartInput, stop: (g: FfaGame) => boolean): FfaGame {
  for (let i = 0; i < 600 && !stop(g); i++) g = ffaThrow(g, pick(g));
  expect(stop(g)).toBe(true);
  return g;
}
const boss = (g: FfaGame) => ffaView(g).boss!;
const over = (g: FfaGame) => ffaView(g).winner !== null;
/** A number that only scores. */
const plain = (g: FfaGame) => Array.from({ length: 20 }, (_, i) => 20 - i).find((s) => !ffaView(g).items!.some((x) => x.segment === s) && !boss(g).strike?.zone.includes(s))!;
const find = (test: (g: FfaGame) => boolean, rules: Partial<BossRules> = {}) => {
  const g = Array.from({ length: 200 }, (_, i) => game(rules, i)).find(test);
  expect(g).toBeDefined();
  return g!;
};

describe('monster fight', () => {
  it('every point is damage, and the weak spot counts three times', () => {
    const g = game();
    const { hp } = boss(g).monster!;
    const hit = ffaThrow(g, S(plain(g), 2));
    expect(boss(hit).monster!.hp).toBe(hp - 2 * plain(g));
    const weak = ffaView(g).items!.find((x) => x.kind === 'WEAK')!.segment;
    const crit = ffaThrow(g, S(weak));
    expect(boss(crit)).toMatchObject({ monster: { hp: hp - 3 * weak }, damage: [3 * weak, 0] });
    expect(ffaEvents(crit).map((e) => e.kind)).toContain('CRIT');
    expect(boss(ffaUndo(crit)).monster!.hp).toBe(hp);
  });

  it('an attack is dodged with one dart, or it costs a heart after the third', () => {
    const g = find((x) => !!boss(x).strike && !boss(x).strike!.everyone && boss(x).strike!.damage === 1);
    const { zone, name } = boss(g).strike!;
    expect(ffaView(g).hint).toBe(`${name}! Hit ${zone.join(' or ')} to dodge`);
    const dodged = ffaThrow(g, S(zone[0]!));
    expect(boss(dodged).strike!.dodged).toBe(true);
    expect(ffaView([M, M].reduce(ffaThrow, dodged)).scores).toEqual(['♥♥♥', '♥♥♥']);
    const hurt = [M, M, M].reduce(ffaThrow, g);
    expect(ffaView(hurt)).toMatchObject({ scores: ['♥♥', '♥♥♥'], current: 1 });
    expect(ffaView(hurt).lastCompleted!.visit).toMatchObject({ call: `${name} hits A`, checkout: false });
  });

  it('a shield blocks, a heart goes to the weakest player', () => {
    const g = find((x) => !!boss(x).strike && !boss(x).strike!.everyone);
    const shield = ffaView(g).items!.find((x) => x.kind === 'SHIELD')!.segment;
    const blocked = [S(shield), M, M].reduce(ffaThrow, g);
    expect(ffaView(blocked)).toMatchObject({ scores: ['♥♥♥', '♥♥♥'], gear: [[], []] });
    const hurt = [M, M, M].reduce(ffaThrow, g);
    const heart = ffaView(hurt).items!.find((x) => x.kind === 'HEART')!.segment;
    expect(ffaEvents(ffaThrow(hurt, S(heart))).find((e) => e.kind === 'HEAL')).toMatchObject({ who: 'A', text: 'from B' });
  });

  it('is won together, with the best player first, and is not a statistic', () => {
    const won = until(game({ length: 1 }), (g) => (boss(g).strike && !boss(g).strike!.dodged ? S(boss(g).strike!.zone[0]!) : S(plain(g), 3)), over);
    const v = ffaView(won);
    expect(v.boss).toMatchObject({ won: true, monster: { hp: 0 } });
    expect(v.boss!.damage[v.winner!]).toBe(Math.max(...v.boss!.damage));
    expect(v.lastCompleted!.visit).toMatchObject({ checkout: true, song: true, matchShot: true });
    expect(ffaThrow(won, M)).toBe(won);
    expect(boardTurn(live(won), false)).toBeNull();
  });

  it('is lost when everybody is down, without a win song', () => {
    const lost = until(game({ level: 3, lives: 1 }), () => M, over);
    const v = ffaView(lost);
    expect(v.boss!.won).toBe(false);
    expect(v.scores).toEqual(['DOWN', 'DOWN']);
    expect(v.lastCompleted!.visit).toMatchObject({ checkout: false, ends: false, song: false });
    expect(ffaEvents(lost).at(-1)!.kind).toBe('LOST');
    expect(ffaView(ffaUndo(lost)).winner).toBeNull();
  });

  it('a player who is down is skipped until a heart helps', () => {
    const down = until(game({ level: 3, lives: 1 }, 3, ['A', 'B', 'C']), () => M, (g) => ffaView(g).scores!.includes('DOWN') && !ffaView(g).visit.length);
    if (over(down)) return;
    expect(ffaView(down).scores![ffaView(down).current]).not.toBe('DOWN');
    const heart = until(down, () => M, (g) => over(g) || ffaView(g).items!.some((x) => x.kind === 'HEART'));
    if (!over(heart)) expect(ffaEvents(ffaThrow(heart, S(ffaView(heart).items!.find((x) => x.kind === 'HEART')!.segment))).some((e) => e.kind === 'BACK')).toBe(true);
  });

  it('clips say how the monster was doing', () => {
    const g = ffaThrow(game(), S(20));
    expect(replayMoment(live(g))!.info).toMatchObject({ opponent: boss(g).monster!.name, opponentScore: `${boss(game()).monster!.max} health` });
    expect(replayMoment(live(g))!.monster).toBe(true); // no automatic replays here
  });
});

describe('dungeon', () => {
  const smart = (g: FfaGame) => {
    const b = boss(g);
    if (b.kind === 'DOORS') return S(20); // the wall between the doors
    if (b.strike && !b.strike.dodged) return S(b.strike.zone[0]!);
    return S(plain(g), 3);
  };

  it('goes fight, doors, side room, and ends with the boss', () => {
    const start = game({ dungeon: true, length: 1, monster: 'dragon' });
    expect([ffaTitle(start.config), ffaLength(start.config, ffaView(start))]).toEqual(['Dungeon', 'Normal · Room 1 of 3']);
    expect(boss(start).rooms).toEqual(['FIGHT', null, 'BOSS']);
    const doors = until(start, smart, (g) => boss(g).kind === 'DOORS');
    const [left, right] = boss(doors).doors!;
    expect(left).not.toBe(right);
    expect(boss(ffaThrow(doors, S(20))).kind).toBe('DOORS');
    expect(boss(ffaThrow(doors, S(11))).kind).toBe(left);
    const room = ffaThrow(doors, S(6, 2));
    expect(boss(room)).toMatchObject({ kind: right, at: 1, rooms: ['FIGHT', right, 'BOSS'] });
    // The door dart ends the turn; three misses open one anyway.
    expect(ffaView(room).visit).toEqual([]);
    expect(boss([M, M, M].reduce(ffaThrow, doors)).kind).not.toBe('DOORS');
    // One turn each, then the boss.
    const last = until(room, smart, (g) => boss(g).at === 2);
    expect(boss(last).monster!.name).toBe('Dragon');
    expect(ffaView(last).legs[0]!.length - ffaView(room).legs[0]!.length).toBe(2);
    expect(boss(until(last, smart, over)).won).toBe(true);
  });

  it('always ends, whatever is thrown, and undo leads back exactly', () => {
    let seed = 7;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let k = 0; k < 12; k++) {
      let g = game({ dungeon: k % 2 === 0, level: ((k % 3) + 1) as 1 | 2 | 3, length: 1 }, k, ['A', 'B', 'C']);
      g = until(g, () => { const s = Math.floor(rand() * 21); return s ? S(s, (Math.floor(rand() * 3) + 1) as Multiplier) : M; }, over);
      const v = ffaView(g);
      expect(v.boss!.damage.reduce((a, b) => a + b)).toBeGreaterThan(0);
      expect(dartPoints(g.darts[0]!)).toBeGreaterThanOrEqual(0);
      const before = ffaUndo(g);
      expect(ffaView(ffaThrow(before, g.darts.at(-1)!))).toEqual(v);
    }
  });
});
