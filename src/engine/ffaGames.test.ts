import { describe, expect, it } from 'vitest';
import { replayMoment } from '../services/replayMoment.ts';
import { boardTurn } from '../services/boardTurn.ts';
import { calloutKey, ffaCallerLines } from './caller.ts';
import { ffaRanking, ffaReorder, ffaRestart, ffaScore, ffaThrow, ffaUndo, ffaView, newFfa, type FfaConfig, type FfaGame } from './ffa.ts';
import { ffaLength } from './ffaGames.ts';
import { summarizeFfa } from './ffaHistory.ts';
import type { DartInput, Multiplier } from './scoring.ts';
import { createEmptyState } from './state.ts';

const base: FfaConfig = { names: ['A', 'B', 'C'], startingScore: 301, mode: 'DOUBLE_OUT', legsToWin: 1 };
const S = (segment: number, multiplier: Multiplier = 1): DartInput => ({ segment, multiplier });
const M = S(0, 0);
const play = (g: FfaGame, ...darts: DartInput[]) => darts.reduce(ffaThrow, g);
const scores = (g: FfaGame) => g.config.names.map((_, i) => ffaScore(ffaView(g), i));
const call = (g: FfaGame) => ffaView(g).lastCompleted!.visit.call;
const live = (ffa: FfaGame) => ({ ...createEmptyState(), meta: { id: 'm', name: 'x', createdAt: 1, kind: 'FFA' as const }, ffa });

describe('killer', () => {
  const killer: FfaConfig = { ...base, game: 'KILLER', numbers: [20, 5, 7] };

  it('needs the own number first, then takes lives, skips the dead and ends with the last one alive', () => {
    const before = play(newFfa(killer), S(5), M, M);
    expect(scores(before)).toEqual(['♥♥♥', '♥♥♥', '♥♥♥']); // not a killer yet
    const one = play(newFfa(killer), S(20), S(5), S(5, 3));
    expect(scores(one)).toEqual(['♥♥♥', '♥', '♥♥♥']);
    expect(call(one)).toBe('A is a killer. B loses 2 lives');
    expect(ffaView(one).badges).toMatchObject([{ text: '20', skull: true }, { text: '5', skull: false }, { text: '7', skull: false }]);
    const two = play(one, M, M, M, M, M, M, S(5), S(7), S(5)); // the last dart hits somebody already out
    expect(scores(two)).toEqual(['♥♥♥', 'OUT', '♥♥']);
    expect(call(two)).toBe('B is out. C loses a life');
    expect(ffaView(two).current).toBe(2);
    const won = play(two, M, M, M, S(7), S(7));
    const v = ffaView(won);
    expect([v.winner, ffaRanking(v)]).toEqual([0, [0, 2, 1]]);
    expect(v.lastCompleted!.visit).toMatchObject({ checkout: true, matchShot: true, song: true, call: 'A wins!' });
    expect(ffaThrow(won, M)).toBe(won);
    expect(ffaView(ffaUndo(won))).toMatchObject({ winner: null, current: 0 });
  });

  it('doubles only, the numbers follow the players, and a new leg starts fresh', () => {
    const g = newFfa({ ...killer, names: ['A', 'B'], numbers: [20, 5], doublesOnly: true, legsToWin: 2 });
    expect(ffaView(play(g, S(20), S(20, 3))).badges![0]!.skull).toBe(false);
    const leg = play(g, S(20, 2), S(5, 2), S(5, 2), M, M, M, S(5, 2));
    expect(ffaView(leg)).toMatchObject({ leg: 1, current: 1, legsWon: [1, 0], scores: ['♥♥♥', '♥♥♥'], winner: null });
    expect(ffaView(ffaReorder(g, [1, 0])).badges!.map((b) => b.text)).toEqual(['5', '20']);
    expect(ffaRestart(leg)).toMatchObject({ darts: [], config: { game: 'KILLER', numbers: [20, 5] } });
  });
});

describe('ludo', () => {
  const one = (points: number) => ({ points, oneDart: true });
  const more = (points: number) => ({ points, oneDart: false });
  const ludo: FfaConfig = { ...base, game: 'LUDO' };

  it('the same last two digits send a player back to 0, but not under 30', () => {
    const g = play(newFfa(ludo), S(20), S(20), S(5), S(20, 3), S(25), S(20, 3)); // A 45, B 145
    expect(scores(g)).toEqual([0, 145, 0]);
    expect(call(g)).toBe('145. A back to zero');
    expect(ffaView(g).lastCompleted!.visit.sentBack).toBe(3);
    const low = play(newFfa(ludo), S(20), M, M, S(20), M, M);
    expect(scores(low)).toEqual([20, 20, 0]);
    // Only 0-29 is safe: 107 goes back when somebody lands on 7.
    const high = play(newFfa(ludo), S(20, 3), S(20, 2), S(7));
    expect(ffaView(high)).toMatchObject({ current: 1, targets: [one(7), 'SAFE', 'SAFE'], aims: [{ segment: 7 }] });
    expect(scores(play(high, S(7)))).toEqual([0, 7, 0]);
  });

  it('every player sent back is a point, 7 points win the leg, and a new leg starts from 0', () => {
    const points = (g: FfaGame) => ffaView(g).badges!.map((x) => x.text);
    // Each D20 from 0 lands on the other player's 40: after A's first visit, every visit sends the other one back.
    const visit = [S(20, 2), M, M];
    const visits = (k: number) => Array.from({ length: k }, () => visit).flat();
    const game = newFfa({ ...ludo, names: ['A', 'B'], startingScore: 700, legsToWin: 2 });
    expect(points(play(game, ...visits(2)))).toEqual(['0/7', '1/7']);
    const six = play(game, ...visits(13));
    expect([points(six), scores(six), ffaView(six).hint]).toEqual([['6/7', '6/7'], [40, 0], '700 to win, or send anyone back']);
    const won = play(six, S(20, 2)); // the 7th point ends the leg at once
    expect(ffaView(won)).toMatchObject({ legsWon: [0, 1], leg: 1, scores: [0, 0] });
    expect([points(won), call(won), ffaView(won).lastCompleted!.visit.sentBack]).toEqual([['0/7', '0/7'], 'Leg B', 1]);
    expect(points(ffaUndo(won))).toEqual(['6/7', '6/7']);
  });

  it('no kills from the house: a thrower sends nobody back before reaching 30', () => {
    const g = play(newFfa({ ...ludo, killFrom30: true }), S(20, 3), S(20, 2), S(7)); // A 107
    expect(ffaView(g)).toMatchObject({ targets: [more(107), 'SAFE', 'SAFE'], aims: [] });
    expect(scores(play(g, S(7)))).toEqual([107, 7, 0]);
    // From 30 on it works, also with the dart that leaves the house.
    const out = play(newFfa({ ...ludo, killFrom30: true }), S(20, 2), M, M, S(20));
    expect(ffaView(out).targets).toEqual([one(20), 'SAFE', 'SAFE']);
    expect(scores(play(out, S(20)))).toEqual([0, 40, 0]);
  });

  it('kills from the house without a point: the player goes back, points only count from 30', () => {
    const g = play(newFfa({ ...ludo, houseNoPoint: true }), S(20, 3), S(20, 2), S(7), S(7)); // A 107, B lands on 7
    expect([scores(g), ffaView(g).badges![1]!.text]).toEqual([[0, 7, 0], '0/7']);
    const out = play(newFfa({ ...ludo, houseNoPoint: true }), S(20, 2), M, M, S(20, 2));
    expect([scores(out), ffaView(out).badges![1]!.text]).toEqual([[0, 40, 0], '1/7']);
  });

  it('last kill on a double: any other dart sends the player back but leaves 6 points', () => {
    const visit = [S(20, 2), M, M];
    const six = play(newFfa({ ...ludo, names: ['A', 'B'], lastOnDouble: true }), ...Array.from({ length: 13 }, () => visit).flat()); // 6/7 each, A 40, B to throw
    expect(ffaView(six)).toMatchObject({ hint: '301 to win, or send anyone back with a double', aims: [{ segment: 20, ring: 2 }] });
    const single = play(six, S(20), S(20));
    expect(ffaView(single)).toMatchObject({ winner: null, scores: [0, 40] });
    expect(ffaView(single).badges![1]!.text).toBe('6/7');
    expect(ffaView(play(six, S(20, 2))).winner).toBe(1);
    // 20 away: the board shows the double, not the single.
    expect(ffaView(play(six, S(20))).aims).toMatchObject([{ segment: 10, ring: 2 }]);
  });

  it('a kill with a double or a triple can be worth 2 points', () => {
    const two = { ...ludo, names: ['A', 'B'] };
    const badge = (g: FfaGame, i: number) => ffaView(g).badges![i]!.text;
    const on60 = (c: Partial<FfaConfig>, ...d: DartInput[]) => badge(play(newFfa({ ...two, ...c }), S(20, 3), M, M, ...d), 1);
    const byDouble = [S(20), S(20, 2)];
    expect([on60({}, S(20, 3)), on60({ triplePoints: 2 }, S(20, 3)), on60({ doublePoints: 2 }, S(20, 3))]).toEqual(['1/7', '2/7', '1/7']);
    expect([on60({}, ...byDouble), on60({ doublePoints: 2 }, ...byDouble), on60({ triplePoints: 2 }, ...byDouble)]).toEqual(['1/7', '2/7', '1/7']);
    expect(on60({ doublePoints: 2, triplePoints: 2 }, S(20), S(20), S(20))).toBe('1/7');

    // Every T20 from 0 sends the other one back. After 7 visits B has 6 (three kills of 2), A has 6 too.
    const visits = (c: Partial<FfaConfig>, k: number) => play(newFfa({ ...two, ...c }), ...Array.from({ length: k }, () => [S(20, 3), M, M]).flat());
    expect(ffaView(visits({ triplePoints: 2 }, 7)).hint).toBe('301 to win, or send anyone back');
    const won = visits({ triplePoints: 2 }, 8);
    expect([ffaView(won).winner, badge(won, 1)]).toEqual([1, '7/7']);
    // The last point still needs the double when it is set so.
    const stuck = visits({ triplePoints: 2, lastOnDouble: true }, 8);
    expect([ffaView(stuck).winner, badge(stuck, 1)]).toEqual([null, '6/7']);
    // On 5 points a double worth 2 wins, a single does not.
    const five = play(newFfa({ ...two, doublePoints: 2 }), ...Array.from({ length: 11 }, () => [S(20), S(20), M]).flat());
    expect([badge(five, 1), ffaView(five).hint]).toEqual(['5/7', '301 to win, or send anyone back with a double']);
    expect(ffaView(play(five, S(20, 2))).winner).toBe(1);
    expect(ffaView(play(five, S(20), S(20))).winner).toBe(null);
  });

  it('a miss captures nobody, everyone shows what sends them back or that they are safe, and going over the target wins', () => {
    const g = play(newFfa(ludo), S(20, 2), M, M, S(19), S(11), M);
    expect(scores(g)).toEqual([40, 30, 0]);
    const c = play(g, S(20), M, M); // C 20, then A is up on 40
    expect(ffaView(c).hint).toBe('261 to win');
    expect(ffaView(c).targets).toEqual([null, more(90), 'SAFE']); // A 40, B 30, C 20
    const b = play(c, M, M, M);
    expect(ffaView(b)).toMatchObject({ current: 1, targets: [one(10), null, 'SAFE'], hint: '271 to win', aims: [{ segment: 10 }] });
    // Too far for one dart still shows, but the board does not light. Each dart updates it.
    const far = play(newFfa(ludo), S(20, 3), S(19), M, S(20), S(16), M, M, M, M, M, M, M); // A 79, B 36 to throw
    expect(ffaView(far)).toMatchObject({ current: 1, targets: [more(43), null, 'SAFE'], aims: [] });
    expect(ffaView(play(far, S(3))).targets).toEqual([one(40), null, 'SAFE']);
    // The thrower is safe too; the same last two digits again are 100 away; no number when getting there would win.
    const level = play(newFfa({ ...ludo, startingScore: 201 }), S(20, 3), S(20, 2), M);
    expect(ffaView(level).targets).toEqual([more(100), 'SAFE', 'SAFE']);
    const end = play(newFfa({ ...ludo, startingScore: 200 }), S(20, 3), S(20, 3), S(10), S(20, 3), S(20), S(20), M, M, M);
    expect(ffaView(end).targets).toEqual([null, null, 'SAFE']); // A 130 needs 70 for B's 100, and 200 wins
    const over = play(newFfa({ ...ludo, startingScore: 101 }), S(20, 3), S(20, 3));
    expect(ffaView(over)).toMatchObject({ winner: 0, scores: [120, 0, 0] });
  });
});

describe('tennis', () => {
  const tennis: FfaConfig = { ...base, names: ['A', 'B'], game: 'TENNIS' };
  const miss = [M, M, M];
  const ace = [S(17), ...miss]; // the server A hits, B does not
  const fault = miss; // A misses the serve: the point is B's and A serves again

  it('a rally: any ball is served, returned on the same number, then every hit is one higher, 15 after the bull', () => {
    const start = ffaView(newFfa(tennis));
    expect([start.hint, start.aims!.map((a) => a.segment)]).toEqual(['Serve: hit 15 to 20 or bull', [15, 16, 17, 18, 19, 20, 25]]);
    const served = play(newFfa(tennis), S(5), S(19, 3)); // the hit ends the turn
    expect(ffaView(served)).toMatchObject({ current: 1, visit: [], hint: 'Hit 19 to return', aims: [{ segment: 19, ring: 0 }] });
    const back = play(served, S(20), S(7), S(19));
    expect([ffaView(back).current, ffaView(back).hint, call(back)]).toEqual([0, 'Hit 20 to return', 'Returned, now 20']);
    const bull = play(back, S(20, 2)); // the server's 20: now the receiver needs the bull, not 20
    expect(ffaView(bull)).toMatchObject({ current: 1, hint: 'Hit bull to return' });
    const fifteen = play(bull, S(50)); // either bull counts
    expect(ffaView(fifteen)).toMatchObject({ current: 0, hint: 'Hit 15 to return' });
    const loop = play(fifteen, S(15), S(16));
    expect(ffaView(loop)).toMatchObject({ current: 0, hint: 'Hit 17 to return', scores: ['0', '0'] });
    // The server cannot keep up: the point is the receiver's, and the server serves again.
    const lost = play(loop, S(16), M, S(14));
    expect(ffaView(lost)).toMatchObject({ current: 0, hint: 'Serve: hit 15 to 20 or bull', scores: ['0', '15'] });
    expect(call(lost)).toBe('love 15');
    expect(ffaView(ffaUndo(lost))).toMatchObject({ current: 0, hint: 'Hit 17 to return', scores: ['0', '0'] });
  });

  it('counts 15, 30, 40, deuce and advantage', () => {
    const g = play(newFfa(tennis), ...ace, ...ace, ...fault);
    expect([scores(g), call(g), ffaView(g).current]).toEqual([['30', '15'], '30 15', 0]);
    const deuce = play(g, ...ace, ...fault, ...fault);
    expect([scores(deuce), call(deuce)]).toEqual([['40', '40'], 'Deuce']);
    const ad = play(deuce, ...fault);
    expect([scores(ad), call(ad)]).toEqual([['40', 'AD'], 'Advantage B']);
    expect(scores(play(ad, ...ace))).toEqual(['40', '40']);
    expect(ffaView(play(ad, ...fault))).toMatchObject({ winner: 1, scores: ['40', 'WIN'] });
  });

  it('a game ends on the loser\'s miss, and the serve changes each game', () => {
    const v = ffaView(play(newFfa({ ...tennis, legsToWin: 2 }), ...ace, ...ace, ...ace, ...ace));
    expect(v).toMatchObject({ legsWon: [1, 0], leg: 1, current: 1, scores: ['0', '0'] });
    expect(v.lastCompleted!.visit).toMatchObject({ player: 1, checkout: false, ends: true, song: false, call: 'Game A' });
  });

  it('a double or triple has to be answered with the same ring for the first darts', () => {
    const rules = (respectDarts: number) => newFfa({ ...tennis, respectDarts });
    const triple = play(rules(2), S(16), S(16), S(17, 3));
    expect(ffaView(triple)).toMatchObject({ current: 1, hint: 'Hit triple 18 to return, any 18 after 2 darts', aims: [{ segment: 18, ring: 3 }] });
    const early = play(triple, S(18), S(18, 2)); // neither counts
    expect(ffaView(early)).toMatchObject({ current: 1, hint: 'Hit 18 to return', aims: [{ segment: 18, ring: 0 }] });
    expect(ffaView(play(early, S(18)))).toMatchObject({ current: 0, hint: 'Hit 19 to return' });
    expect(ffaView(play(triple, S(18, 3))).hint).toBe('Hit triple 19 to return, any 19 after 2 darts');
    // 3 darts: a single never counts, also against a serve. 0 darts: the ring never matters.
    const hard = play(rules(3), S(20, 2));
    expect(ffaView(hard).hint).toBe('Hit double 20 to return');
    expect(ffaView(play(hard, S(20), S(20), S(20)))).toMatchObject({ scores: ['15', '0'], current: 0 });
    expect(ffaView(play(rules(0), S(20, 2), S(20)))).toMatchObject({ current: 0, hint: 'Hit bull to return' });
    // No triple on the bull: the 50.
    const bull = play(rules(1), S(20), S(20, 3));
    expect(ffaView(bull)).toMatchObject({ hint: 'Hit double bull to return, any bull after this dart', aims: [{ segment: 50, ring: 1 }] });
    expect([ffaView(play(bull, S(25))).current, ffaView(play(bull, S(25), S(25))).current]).toEqual([0, 1]);
    expect(ffaView(play(bull, S(50))).hint).toBe('Hit double 15 to return, any 15 after this dart');
  });

  it('says how the point was lost: ace, failed serve, or net or out', () => {
    const how = (...darts: DartInput[]) => ffaView(play(newFfa(tennis), ...darts)).lastCompleted!.visit.tennis;
    expect([how(S(17)), how(...ace), how(...fault)]).toEqual(['HIT', 'ACE', 'FAULT']);
    const misses = Array.from({ length: 8000 }, (_, k) => [S(1 + (k % 14)), S(1 + (Math.floor(k / 14) % 14)), S(1 + (Math.floor(k / 196) % 14), 1 + (k % 3) as 1 | 2 | 3)]);
    const share = (last: DartInput) => {
      const ends = misses.map((m) => how(S(17), last, ...m)!);
      return Object.fromEntries([...new Set(ends)].map((e) => [e, ends.filter((x) => x === e).length / ends.length]));
    };
    // After a single it is the net or out, and one time in ten the shot was too good. After a double or triple it always was.
    const single = share(S(17));
    expect([single.NET, single.OUT, single.WINNER! + single.LINE! + single.DROP!].map((x) => Math.round(x! * 20) / 20)).toEqual([0.45, 0.45, 0.1]);
    const triple = share(S(17, 3));
    expect(Object.keys(triple).sort()).toEqual(['DROP', 'LINE', 'WINNER']);
    expect(Math.min(...Object.values(triple))).toBeGreaterThan(0.25);
    const shots = ffaView(play(newFfa({ ...tennis, legsToWin: 4 }), ...misses.slice(0, 12).flatMap((m) => [S(17), S(17, 3), ...m]))).legs.flat().map((v) => v.tennis).filter((r) => r !== 'HIT');
    expect(shots.length).toBe(12);
    expect(shots.some((r, i) => r === shots[i - 1])).toBe(false);
    const g = play(newFfa(tennis), ...ace);
    expect(ffaCallerLines(live(g), g, ffaView(g).lastCompleted!.visit)).toEqual(['Ace', '15 love', 'A, your throw']);
  });

  it('plays sets: the games start again in each, and the serve keeps changing', () => {
    const cfg = { ...tennis, legsToWin: 2, setsToWin: 2 };
    const held = [...ace, ...ace, ...ace, ...ace]; // the server wins the game
    const broken = [...fault, ...fault, ...fault, ...fault];
    const set = play(newFfa(cfg), ...held, ...broken); // A 2 games
    expect(ffaView(set)).toMatchObject({ sets: [1, 0], legsWon: [0, 0], server: 0, current: 0, winner: null });
    expect(call(set)).toBe('Game and set A');
    expect(ffaLength(cfg, ffaView(set))).toBe('first to 2 sets of 2 games · Set 2');
    const match = ffaView(play(set, ...held, ...broken));
    expect(match).toMatchObject({ sets: [2, 0], winner: 0, server: undefined });
    expect(match.stats.map((x) => x.legs)).toEqual([4, 0]);
    expect(ffaLength(cfg, match)).toMatch(/Set 2$/);
    // Without sets it is as before.
    expect(ffaView(play(newFfa(tennis), ...held))).toMatchObject({ winner: 0, sets: undefined });
  });
});

it('the caller, clips, automatic board and history understand these games', () => {
  const g = play(newFfa({ ...base, game: 'KILLER', numbers: [20, 5, 7] }), S(20), S(5), M);
  const visit = ffaView(g).lastCompleted!.visit;
  expect(calloutKey(visit, false)).toBe('spoken');
  expect(ffaCallerLines(live(g), g, visit)).toEqual(['A is a killer. B loses a life', 'B, your throw']);
  const quiet = play(newFfa({ ...base, game: 'KILLER', numbers: [20, 5, 7] }), M, M, M);
  expect(ffaCallerLines(live(quiet), quiet, ffaView(quiet).lastCompleted!.visit)).toEqual(['B, your throw']);
  expect(replayMoment(live(g))!.info).toMatchObject({ score: 'A is a killer. B loses a life', opponent: 'Next: B', opponentScore: '♥♥' });
  expect(boardTurn(live(g), false)).toBe('ffa/0/1/1');
  const won = play(newFfa({ ...base, game: 'LUDO', startingScore: 50 }), S(50));
  expect(ffaView(won).winner).toBe(0);
  expect(summarizeFfa(live(won))).toBeNull();
});
