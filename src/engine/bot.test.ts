import { describe, expect, it } from 'vitest';
import { BOT_LEVELS, botDart, botGameView, botRecord, botThrow, botTotals, newBotGame, playerThrow, playerUndo, sdRange, type BotConfig, type BotGame, type BotSkill } from './bot.ts';
import { bestCheckout } from './checkout.ts';
import { dartPoints, evaluateDart, type DartInput } from './scoring.ts';
import type { CheckoutMode } from './types.ts';

const S = (segment: number, multiplier: 0 | 1 | 2 | 3 = 1): DartInput => ({ segment, multiplier });
const pro = BOT_LEVELS[6]!.skill;
const club = BOT_LEVELS[3]!.skill;

/** Solo 501 legs: whole-leg average, checkout % (darts at a one-dart finish) and scoring-visit SD. */
function measure(skill: BotSkill, mode: CheckoutMode, legs: number) {
  let points = 0, darts = 0, atFinish = 0, finishes = 0, seed = 7;
  const visits: number[] = [];
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let l = 0; l < legs; l++) {
    let rem = 501;
    while (rem > 0) {
      const start = rem;
      let scored = 0;
      for (let i = 0; i < 3; i++) {
        const d = botDart(skill, mode, rem, 3 - i, rnd());
        darts++;
        if (rem <= 60 && bestCheckout(rem, 1, mode)) atFinish++;
        const e = evaluateDart(d, rem, mode);
        if (e.outcome === 'BUST') {
          rem = start;
          break;
        }
        rem = e.remaining;
        scored += dartPoints(d);
        if (e.outcome === 'CHECKOUT') {
          finishes++;
          break;
        }
      }
      points += start - rem;
      if (start > 200) visits.push(scored);
    }
  }
  const mean = visits.reduce((a, b) => a + b, 0) / visits.length;
  return { avg: (points / darts) * 3, co: (100 * finishes) / atFinish, sd: Math.sqrt(visits.reduce((a, b) => a + (b - mean) ** 2, 0) / visits.length) };
}

describe('bot skill', () => {
  it.each([BOT_LEVELS[0]!, BOT_LEVELS[3]!, BOT_LEVELS[6]!])('$name plays at its set average, checkout % and SD', ({ skill }) => {
    const m = measure(skill, 'DOUBLE_OUT', 200);
    expect(Math.abs(m.avg - skill.average)).toBeLessThan(3.5);
    expect(Math.abs(m.co - skill.doublePct)).toBeLessThan(4);
    expect(Math.abs(m.sd - skill.sd)).toBeLessThan(3);
  });

  it('the same average can be steady or streaky', () => {
    const [lo, hi] = sdRange(60);
    expect(hi - lo).toBeGreaterThan(20);
    expect(measure({ ...club, sd: lo }, 'DOUBLE_OUT', 100).sd).toBeLessThan(measure({ ...club, sd: hi }, 'DOUBLE_OUT', 100).sd - 15);
    for (const { skill } of BOT_LEVELS) {
      const [a, b] = sdRange(skill.average);
      expect(skill.sd).toBeGreaterThanOrEqual(a);
      expect(skill.sd).toBeLessThanOrEqual(b);
    }
  });

  it('takes the safest finish for the visit: singles at 40 with darts to spare, the double with the last dart', () => {
    // r = 0 always lands on the aim, so it shows what the bot went for.
    expect(botDart(pro, 'SINGLE_DOUBLE_OUT', 40, 3, 0)).toEqual(S(20));
    expect(botDart(pro, 'SINGLE_DOUBLE_OUT', 40, 1, 0)).toEqual(S(20, 2));
    expect(botDart(BOT_LEVELS[0]!.skill, 'SINGLE_DOUBLE_OUT', 40, 1, 0)).toEqual(S(20, 2));
    expect(botDart(pro, 'DOUBLE_OUT', 501, 3, 0)).toEqual(S(20, 3));
    expect(botDart(pro, 'DOUBLE_OUT', 32, 2, 0)).toEqual(S(16, 2));
  });
});

describe('bot game', () => {
  const cfg: BotConfig = { kind: 'BOT', level: 3, skill: club, startingScore: 101, mode: 'DOUBLE_OUT', firstTo: 2, botStarts: false };
  const you = (g: BotGame, ...d: DartInput[]) => d.reduce(playerThrow, g);
  const botVisit = (g: BotGame) => {
    while (botGameView(g).turn === 1 && !botGameView(g).done) g = botThrow(g);
    return g;
  };

  it('alternates visits, reverts a bust to the visit start, and only lets the right side throw', () => {
    let g = you(newBotGame(cfg, 1), S(20, 3), S(1), S(1));
    expect(botGameView(g).turn).toBe(1);
    expect(playerThrow(g, S(20))).toBe(g);
    g = botVisit(g);
    expect(botGameView(g).owners.slice(0, 3)).toEqual([0, 0, 0]);
    expect(botGameView(g).sides[0].remaining).toBe(39);
    g = you(g, S(19), S(20)); // 39 -> 20 -> bust
    const v = botGameView(g);
    expect(v.sides[0]).toMatchObject({ remaining: 39, points: 62, darts: 5 });
    expect(v.sides[0].last).toMatchObject({ bust: true, scored: 0 });
    expect(v.turn).toBe(1);
  });

  it('wins legs, alternates the starter, ends the match and records it', () => {
    let g = you(newBotGame(cfg, 2), S(20, 3), S(1), S(20, 2)); // 101 checkout
    let v = botGameView(g);
    expect(v.sides[0]).toMatchObject({ legs: 1, finishes: 1, highFinish: 101, bestLeg: 3, atFinish: 1 });
    expect(v).toMatchObject({ leg: 2, turn: 1 });
    g = botVisit(g);
    if (botGameView(g).sides[1].legs === 0) {
      g = you(g, S(20, 3), S(1), S(20, 2));
      v = botGameView(g);
      expect(v).toMatchObject({ done: true, winner: 0 });
      expect(botRecord(g)).toMatchObject({ won: true, legsFor: 2, legsAgainst: 0, finishes: 2, points: 202, darts: 6 });
      expect(botThrow(g)).toBe(g);
    }
  });

  it('undo takes back your last dart and the bot darts after it; the bot replays the same', () => {
    const g = botVisit(you(newBotGame(cfg, 3), S(20), S(20), S(20)));
    const back = playerUndo(g);
    expect(back.darts).toEqual(g.darts.slice(0, 2));
    expect(botVisit(you(back, S(20))).darts).toEqual(g.darts);
    const empty = newBotGame(cfg);
    expect(playerUndo(empty)).toBe(empty);
  });

  it('a bot that starts throws first', () => {
    const g = newBotGame({ ...cfg, botStarts: true }, 4);
    expect(botGameView(g).turn).toBe(1);
    expect(playerThrow(g, S(20))).toBe(g);
    expect(playerUndo(botThrow(g)).darts).toEqual(botThrow(g).darts);
  });
});

it('adds up records across matches', () => {
  const r = { level: 0, mode: 'DOUBLE_OUT' as const, won: true, legsFor: 3, legsAgainst: 1, points: 1000, darts: 60, atFinish: 10, finishes: 3, botPoints: 900, botDarts: 66 };
  const t = botTotals([r, { ...r, won: false, legsFor: 1, legsAgainst: 3, points: 500, darts: 30, atFinish: 0, finishes: 0 }]);
  expect(t).toMatchObject({ matches: 2, wins: 1, legsFor: 4, legsAgainst: 4, average: 50, checkoutPct: 30 });
  expect(botTotals([]).checkoutPct).toBeNull();
});

it('a coin toss picks the starter from the seed: both sides come up, and the same seed gives the same result', () => {
  const cfg: BotConfig = { kind: 'BOT', level: 0, skill: BOT_LEVELS[0]!.skill, startingScore: 301, mode: 'DOUBLE_OUT', firstTo: 1, botStarts: false, tossed: true };
  const starts = Array.from({ length: 40 }, (_, seed) => newBotGame(cfg, seed).config.botStarts);
  expect(starts).toContain(true);
  expect(starts).toContain(false);
  expect(newBotGame(cfg, 5).config.botStarts).toBe(newBotGame(cfg, 5).config.botStarts);
  expect(botGameView(newBotGame(cfg, 5)).turn).toBe(newBotGame(cfg, 5).config.botStarts ? 1 : 0);
});
