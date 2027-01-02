import { describe, expect, it } from 'vitest';
import { ffaCallerLines } from './caller.ts';
import { ffaEvents, ffaRestart, ffaThrow, ffaUndo, ffaView, newFfa, type FfaGame } from './ffa.ts';
import type { ItemKind, Weapon } from './ffaFx.ts';
import type { KillerRules } from './killer.ts';
import type { DartInput, Multiplier } from './scoring.ts';
import { createEmptyState } from './state.ts';

const S = (segment: number, multiplier: Multiplier = 1): DartInput => ({ segment, multiplier });
const M = S(0, 0);
const play = (g: FfaGame, ...darts: DartInput[]) => darts.reduce(ffaThrow, g);
const game = (killer: KillerRules, names = ['A', 'B', 'C'], seed = 1) => newFfa({ game: 'KILLER', numbers: [20, 5, 7].slice(0, names.length), names, startingScore: 0, mode: 'STRAIGHT_OUT', legsToWin: 1, seed, killer });
const kinds = (g: FfaGame) => ffaEvents(g).map((e) => e.kind);
const at = (g: FfaGame, kind: ItemKind) => ffaView(g).items!.find((x) => x.kind === kind)!.segment;
const pass = [M, M, M];

describe('killer with its options', () => {
  it('counts hits to become a killer, and doubles and triples for more', () => {
    const g = play(game({ lives: 5, hits: 3, power: true }), S(20), M, S(20));
    expect(ffaView(g)).toMatchObject({ scores: ['5♥', '5♥', '5♥'], badges: [{ text: '20 2/3', skull: false }, {}, {}] });
    const killer = play(g, ...pass, ...pass, S(20, 2), S(5, 3), S(5));
    expect(ffaView(killer)).toMatchObject({ scores: ['5♥', '1♥', '5♥'], badges: [{ text: '20', skull: true }, {}, {}] });
    expect(kinds(killer)).toEqual(['KILLER', 'HIT', 'HIT']);
    expect(ffaView(killer).lastCompleted!.visit.call).toBe('A is a killer. B loses 4 lives');
    expect(kinds(ffaUndo(killer))).toEqual(['KILLER', 'HIT']);
  });

  it('one killer at a time: the crown moves, and the killer hits for two', () => {
    const g = play(game({ lives: 5, single: true }), S(20), S(5), M, S(5));
    expect(ffaView(g)).toMatchObject({ scores: ['5♥', '3♥', '5♥'], badges: [{ skull: false }, { skull: true }, { skull: false }] });
    expect(ffaEvents(g).at(-1)).toMatchObject({ kind: 'KILLER', who: 'B', text: 'Takes the crown from A' });
  });

  it('heals on the own number, never above the start', () => {
    const g = play(game({ lives: 3, selfHeal: true }), S(20), M, M, S(5), S(20), M, ...pass, S(20), S(20));
    expect(ffaView(g).scores).toEqual(['♥♥♥', '♥♥♥', '♥♥♥']);
    expect(kinds(g).filter((k) => k === 'HEAL')).toHaveLength(1);
  });

  it('items lie on free numbers, work once a round, and move every round', () => {
    const start = game({ lives: 3, items: ['CHEST', 'HEART', 'SHIELD', 'TRAP'] });
    const lying = ffaView(start).items!.map((x) => x.segment);
    expect(new Set([...lying, 20, 5, 7]).size).toBe(7);
    // The heart does nothing for a healthy player, so it stays.
    expect(ffaView(play(start, S(at(start, 'HEART')))).items).toHaveLength(4);
    const got = play(start, S(at(start, 'SHIELD')), S(at(start, 'CHEST')), S(at(start, 'TRAP')));
    expect(ffaView(got)).toMatchObject({ scores: ['♥♥', '♥♥♥', '♥♥♥'], gear: [[expect.any(String), 'SHIELD'], [], []] });
    expect(ffaView(got).items!.map((x) => x.kind)).toEqual(['HEART']);
    // B becomes a killer and attacks: the shield holds once.
    const attacked = play(got, S(5), S(20), S(20));
    expect(ffaView(attacked).scores).toEqual(['♥', '♥♥♥', '♥♥♥']);
    expect(kinds(attacked).slice(-2)).toEqual(['BLOCK', 'HIT']);
    const nextRound = play(attacked, ...pass);
    expect(ffaView(nextRound).items).toHaveLength(4);
    expect(ffaView(nextRound).items!.map((x) => x.segment)).not.toEqual(lying);
  });

  it('weapons: the sword doubles, the bomb hurts everybody, the fangs give lives back', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 40 && seen.size < 3; seed++) {
      const start = game({ lives: 5, items: ['CHEST', 'TRAP'] }, ['A', 'B', 'C'], seed);
      const armed = play(start, S(at(start, 'TRAP')), S(at(start, 'CHEST')), S(20));
      const weapon = ffaView(armed).gear![0]![0]!;
      seen.add(weapon);
      const hit = play(armed, ...pass, ...pass, S(5));
      expect(ffaView(hit).scores).toEqual({ SWORD: ['4♥', '3♥', '5♥'], BOMB: ['4♥', '4♥', '4♥'], FANGS: ['5♥', '4♥', '5♥'], SHIELD: [] }[weapon as Weapon | 'SHIELD']);
      expect(ffaView(hit).gear![0]).toEqual([]);
    }
    expect(seen.size).toBe(3);
  });

  it('ghosts come back once, and sudden death doubles the hits and stops healing', () => {
    const dead = play(game({ lives: 1, ghosts: true }), S(20), S(5), M);
    expect(ffaView(dead)).toMatchObject({ scores: ['♥', 'GHOST', '♥'], current: 1, hint: 'Hit 5 to come back' });
    const back = play(dead, S(5), M, M, ...pass);
    expect(ffaView(back).scores).toEqual(['♥', '♥', '♥']);
    const again = play(back, S(5), M, M);
    expect(ffaView(again)).toMatchObject({ scores: ['♥', 'OUT', '♥'], current: 2 });
    const storm = play(game({ lives: 5, selfHeal: true, storm: 1, items: ['HEART', 'TRAP'] }), S(20), M, M, S(5), S(20), M, ...pass);
    expect(ffaEvents(storm).at(-1)!.kind).toBe('STORM');
    expect(ffaCallerLines({ ...createEmptyState(), ffa: storm }, storm, ffaView(storm).lastCompleted!.visit)[0]).toBe('Sudden death');
    expect(ffaView(storm).items!.map((x) => x.kind)).toEqual(['TRAP']);
    expect(ffaView(play(storm, S(20), S(5))).scores).toEqual(['4♥', '3♥', '5♥']);
  });

  it('a dodge happens by luck but the same on every screen, and a new game lies differently', () => {
    const attacks = Array.from({ length: 60 }, (_, i) => play(game({ lives: 3, dodge: 25 }, ['A', 'B', 'C'], i), S(20), S(5)));
    const dodged = attacks.filter((g) => kinds(g).includes('DODGE')).length;
    expect(dodged).toBeGreaterThan(5);
    expect(dodged).toBeLessThan(30);
    expect(kinds(attacks[0]!)).toEqual(kinds(structuredClone(attacks[0]!)));
    const g = game({ items: ['CHEST', 'HEART', 'SHIELD'] });
    expect(ffaView(ffaRestart(g)).items).not.toEqual(ffaView(g).items);
  });
});
