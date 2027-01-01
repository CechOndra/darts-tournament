import { bestCheckout } from './checkout.ts';
import { exact } from './drills.ts';
import type { FfaConfig, FfaDart, FfaPlayerStats, FfaView, FfaVisit } from './ffa.ts';
import { dartPoints, isDoubleDart } from './scoring.ts';

/**
 * The free-for-all games that are not X01. They fill the same view, so the wheel, undo, screens and sounds work for all.
 * KILLER: hit your own number to become a killer, then the others' numbers to take their lives; the last one alive wins.
 * LUDO: count up to the target; the same last two digits as somebody else sends that player back to 0 (under 30 is safe)
 *   and earns a point; 7 points win too.
 * TENNIS: two players, three darts to hit the ball. The server hits any of 15-20 or bull, the receiver has to hit the same.
 *   With respectDarts a double or triple has to be answered with the same ring first.
 *   From then on every hit is one higher than the last, whoever throws (15 after bull). Who misses with all three loses the point; 15, 30, 40, deuce, game.
 */
export type FfaGameType = 'KILLER' | 'LUDO' | 'TENNIS';
export const KILLER_LIVES = 3;
/** A player under this is safe, but can send others back (7 hits 407) unless killFrom30 is set. */
export const LUDO_SAFE = 30;
export const LUDO_POINTS = 7;
/** Tennis: what can be served, in rally order (25 = the whole bull). */
const BALLS = [15, 16, 17, 18, 19, 20, 25];
const ballName = (ball: number) => (ball === 25 ? 'bull' : String(ball));
/** ACE: the serve did not come back (the visit is the receiver's). FAULT: the serve missed. NET and OUT: a miss later in the rally. */
export type TennisResult = 'HIT' | 'ACE' | 'FAULT' | 'NET' | 'OUT';
export const TENNIS_SAYS: Record<TennisResult, string> = { HIT: '', ACE: 'Ace', FAULT: 'Failed serve', NET: 'Hit the net', OUT: 'Out' };

/** What the screens call the game being played. */
export const ffaTitle = (c: FfaConfig): string => ({ KILLER: 'Killer', LUDO: `Ludo to ${c.startingScore}`, TENNIS: 'Tennis' })[c.game!] ?? String(c.startingScore);
export const legName = (c: FfaConfig): 'Game' | 'Leg' => (c.game === 'TENNIS' ? 'Game' : 'Leg');

/** How long the game is and where it stands, for the stage header. */
export function ffaLength(c: FfaConfig, { leg, sets }: Pick<FfaView, 'leg' | 'sets'>): string {
  const unit = legName(c);
  const many = (k: number, word: string) => `${k} ${word}${k > 1 ? 's' : ''}`;
  const length = many(c.legsToWin, unit.toLowerCase());
  return sets ? `first to ${many(c.setsToWin!, 'set')} of ${length} · Set ${sets[0]! + sets[1]! + (sets.includes(c.setsToWin!) ? 0 : 1)}` : `first to ${length} · ${unit} ${leg + 1}`;
}

const tennisScore = (mine: number, other: number): string =>
  mine < 3 || other < 3 ? ['0', '15', '30', '40'][Math.min(3, mine)]! : mine > other ? 'AD' : '40';

/** The score as an umpire says it, the server first. */
function umpire(server: number, receiver: number, names: [string, string]): string {
  if (server >= 3 && receiver >= 3) return server === receiver ? 'Deuce' : `Advantage ${names[server > receiver ? 0 : 1]}`;
  const say = (n: number) => ['love', '15', '30', '40'][n]!;
  return server === receiver ? `${say(server)} all` : `${say(server)} ${say(receiver)}`;
}

/** `names`: what the screens call the players. */
export function partyView({ config, darts }: { config: FfaConfig; darts: FfaDart[] }, names: string[]): FfaView {
  const { game, legsToWin } = config;
  const n = names.length;
  const each = <T,>(value: T): T[] => Array.from({ length: n }, () => value);
  const numbers = config.numbers ?? [];
  const stats: FfaPlayerStats[] = names.map(() => ({ legs: 0, darts: 0, points: 0, average: 0, highestVisit: 0 }));
  const legs: FfaVisit[][] = [[]];
  const finishers: number[][] = [[]];
  const legWinners: number[] = [];
  const legsWon = each(0);
  let lastVisit: FfaView['lastVisit'] = each(null);
  let leg = 0;
  let current = 0;
  let winner: number | null = null;
  let open: FfaVisit | null = null;
  let latest: FfaView['latest'] = null;
  // Of this leg: lives (Killer) or points, who is a killer, and who is out, first one first.
  let score = each(game === 'KILLER' ? KILLER_LIVES : 0);
  let killer = each(false);
  let out: number[] = [];
  // Ludo: how many players each one has sent back to 0 this leg.
  let sent = each(0);
  // Of this visit: who was hit, how often, and whether the thrower turned killer.
  let hits = new Map<number, number>();
  let turned = false;
  // Tennis: the number to hit, null before a serve.
  let ball: number | null = null;
  // How the ball was last hit (1 single, 2 double, 3 triple), the hits of this rally, and the sets won.
  let ring = 1;
  let rally = 0;
  const sets = each(0);
  const respect = config.respectDarts ?? 0;
  // The ring the next dart has to hit, null = any. The bull has no triple, so that asks for the 50.
  const needs = (thrown: number) => (ball !== null && ring > 1 && thrown < respect ? (ball === 25 ? 2 : ring) : null);
  const target = (thrown: number) => `${({ 2: 'double ', 3: 'triple ' })[needs(thrown) ?? 1] ?? ''}${ballName(ball!)}`;
  // Net or out is a coin toss that every screen has to call the same way, so it comes from the darts.
  let toss = 7;

  for (const d of darts) {
    if (winner !== null) break;
    const p = current;
    const visits = legs[leg]!;
    if (!open) {
      open = { legIndex: leg, visitIndex: visits.length, player: p, playerId: String(p), darts: [], scoreBefore: 0, scored: 0, bust: false, checkout: false, complete: false };
      visits.push(open);
      hits = new Map();
      turned = false;
    }
    const visit: FfaVisit = open;
    const points = dartPoints(d);
    toss = (toss * 31 + d.segment * 4 + d.multiplier + 1) % 9973;
    visit.darts.push(d);
    visit.scored += points;
    stats[p]!.darts++;
    stats[p]!.points += points;
    latest = { dart: d, visit, leg: visits };
    let legWinner: number | null = null;
    const server = leg % n;
    let struck = false;
    const serving = ball === null;

    if (game === 'KILLER') {
      const target = !config.doublesOnly || isDoubleDart(d) ? numbers.indexOf(d.segment) : -1;
      if (target === p && !killer[p]) killer[p] = turned = true;
      else if (target >= 0 && target !== p && killer[p] && score[target]! > 0) {
        hits.set(target, (hits.get(target) ?? 0) + 1);
        if (--score[target]! === 0) out.push(target);
        if (out.length === n - 1) legWinner = p;
      }
    } else if (game === 'LUDO') {
      score[p]! += points;
      if (score[p]! >= config.startingScore) legWinner = p;
      else if (points && (!config.killFrom30 || score[p]! >= LUDO_SAFE)) {
        for (let i = 0; i < n; i++) {
          if (i === p || score[i]! < LUDO_SAFE || score[i]! % 100 !== score[p]! % 100) continue;
          score[i] = 0;
          hits.set(i, 1);
          visit.sentBack = visit.darts.length;
          // The player goes back either way, but it is no point from the house (if set so), nor the last one without the double.
          if (config.houseNoPoint && score[p]! < LUDO_SAFE) continue;
          const worth = (isDoubleDart(d) ? config.doublePoints : d.multiplier === 3 ? config.triplePoints : 1) ?? 1;
          sent[p] = Math.min(sent[p]! + worth, config.lastOnDouble && !isDoubleDart(d) ? LUDO_POINTS - 1 : LUDO_POINTS);
        }
        if (sent[p]! >= LUDO_POINTS) legWinner = p;
      }
    } else {
      const at = d.segment === 50 ? 25 : d.segment;
      const hitRing = isDoubleDart(d) ? 2 : d.multiplier === 3 ? 3 : 1;
      const need = needs(visit.darts.length - 1);
      struck = ball === null ? BALLS.includes(at) : at === ball && (need === null || need === hitRing);
      if (struck) [ball, ring, rally] = [at, hitRing, rally + 1];
    }
    if (legWinner === null && !struck && visit.darts.length < 3) continue;

    if (game === 'TENNIS') {
      if (struck) {
        // The serve is returned on the same number; every hit after that sends the ball back one higher.
        if (!serving) ball = BALLS[(BALLS.indexOf(ball!) + 1) % BALLS.length]!;
        visit.tennis = 'HIT';
        visit.call = serving ? target(0) : `Returned, now ${target(0)}`;
      } else {
        const point = 1 - p;
        visit.tennis = serving ? 'FAULT' : rally === 1 ? 'ACE' : toss % 2 ? 'NET' : 'OUT';
        ball = null;
        rally = 0;
        score[point]!++;
        if (score[point]! >= 4 && score[point]! - score[p]! >= 2) legWinner = point;
        visit.call = umpire(score[server]!, score[1 - server]!, [names[server]!, names[1 - server]!]);
      }
    }
    if (game === 'KILLER') {
      visit.call = [
        ...(turned ? [`${names[p]} is a killer`] : []),
        ...[...hits].map(([i, k]) => `${names[i]} ${score[i] ? `loses ${k > 1 ? `${k} lives` : 'a life'}` : 'is out'}`),
      ].join('. ');
    }
    if (game === 'LUDO' && hits.size) visit.call = `${visit.scored}. ${[...hits.keys()].map((i) => names[i]).join(' and ')} back to zero`;
    visit.complete = true;
    stats[p]!.highestVisit = Math.max(stats[p]!.highestVisit, visit.scored);
    lastVisit[p] = { scored: visit.scored, bust: false };
    open = null;

    if (legWinner === null) {
      if (game === 'TENNIS' && ball === null) current = server; // every point starts with a serve
      else do current = (current + 1) % n; while (out.includes(current));
      continue;
    }
    const won = legWinner;
    legsWon[won]!++;
    legWinners.push(won);
    const setWon = legsWon[won]! >= legsToWin;
    if (setWon) sets[won]!++;
    const match = setWon && sets[won]! >= (config.setsToWin ?? 1);
    // In tennis the last dart is the loser's miss.
    visit.ends = true;
    visit.checkout = won === p;
    visit.matchShot = visit.song = match;
    visit.call = match ? `${names[won]} wins!` : `${legName(config)}${setWon ? ' and set' : ''} ${names[won]}`;
    finishers[leg] = game === 'KILLER' ? [won, ...out.reverse()] : names.map((_, i) => i).sort((a, b) => Number(b === won) - Number(a === won) || score[b]! - score[a]!);
    if (match) {
      winner = current = won;
      break;
    }
    if (setWon) legsWon.fill(0);
    leg++;
    legs.push([]);
    finishers.push([]);
    score = each(game === 'KILLER' ? KILLER_LIVES : 0);
    killer = each(false);
    out = [];
    sent = each(0);
    lastVisit = each(null);
    current = leg % n; // the starter rotates each leg
  }

  for (const [i, s] of stats.entries()) {
    s.legs = legWinners.filter((w) => w === i).length;
    s.average = s.darts ? Math.round((s.points / s.darts) * 300) / 100 : 0;
  }
  const last = legs.flatMap((visits) => visits.filter((v) => v.complete).map((visit) => ({ visit, leg: visits }))).at(-1) ?? null;

  let hint = '';
  let aims: FfaView['aims'] = [];
  let targets: FfaView['targets'];
  if (game === 'KILLER') {
    const ring = config.doublesOnly ? 2 : 0;
    const mine = numbers[current]!;
    hint = killer[current] ? `Hit ${config.doublesOnly ? 'the double of ' : ''}another number to take a life` : `Hit ${config.doublesOnly ? 'double ' : ''}${mine} to become a killer`;
    aims = (killer[current] ? numbers.filter((_, i) => i !== current && score[i]! > 0) : [mine]).map((segment) => ({ segment, ring }));
  } else if (game === 'LUDO') {
    const me = score[current]!;
    const need = LUDO_POINTS - sent[current]!;
    const anyWins = need === 1 && !config.lastOnDouble;
    const doubleWins = (config.doublePoints ?? 1) >= need;
    const ways = [doubleWins && 'a double', !config.lastOnDouble && (config.triplePoints ?? 1) >= need && 'a triple'].filter(Boolean).join(' or ');
    targets = score.map((other, i) => {
      if (other < LUDO_SAFE) return 'SAFE';
      // The same last two digits again are a full 100 away.
      let points = (other - me + 1000) % 100 || 100;
      // Landing there would still be in the house: it takes the next time round.
      if (config.killFrom30 && me + points < LUDO_SAFE) points += 100;
      if (i === current || me + points >= config.startingScore) return null;
      const dart = ((doubleWins && !anyWins && bestCheckout(points, 1, 'DOUBLE_OUT')) || bestCheckout(points, 1, 'STRAIGHT_OUT'))?.darts[0];
      if (dart) aims!.push(exact(dart));
      return { points, oneDart: !!dart };
    });
    hint = `${config.startingScore - me} to win${anyWins ? ', or send anyone back' : ways && `, or send anyone back with ${ways}`}`;
  } else {
    const thrown = open?.darts.length ?? 0;
    const need = needs(thrown);
    const left = respect - thrown;
    hint = ball === null ? 'Serve: hit 15 to 20 or bull'
      : `Hit ${target(thrown)} to return${need && respect < 3 ? `, any ${ballName(ball)} after ${left > 1 ? `${left} darts` : 'this dart'}` : ''}`;
    aims = need ? [ball === 25 ? exact({ segment: 50, multiplier: 1 }) : { segment: ball!, ring: need as 2 | 3 }] : (ball === null ? BALLS : [ball]).map((segment) => ({ segment, ring: 0 }));
  }

  return {
    champion: winner,
    finishers,
    finished: [],
    playOn: null,
    leg,
    remaining: each(Infinity), // nothing to check out
    legsWon,
    current,
    visit: open?.darts ?? [],
    lastVisit,
    legWinners,
    winner,
    stats,
    legs,
    latest,
    lastCompleted: last,
    pendingStart: (!!config.wheel && !config.wheelDone) || !!config.bullOff,
    scores: score.map((s, i) => (game === 'TENNIS' ? (winner === i ? 'WIN' : tennisScore(s, score[1 - i]!)) : game === 'KILLER' ? '♥'.repeat(s) || 'OUT' : s)),
    badges: game === 'KILLER' ? numbers.map((number, i) => ({ text: String(number), skull: killer[i]!, label: `Number ${number}${killer[i] ? ', killer' : ''}` }))
      : game === 'LUDO' ? sent.map((k) => ({ text: `${k}/${LUDO_POINTS}`, skull: k > 0, label: `Sent back ${k} of ${LUDO_POINTS}` })) : undefined,
    hint: winner === null ? hint : undefined,
    aims,
    targets: winner === null ? targets : undefined,
    server: game === 'TENNIS' && winner === null ? leg % n : undefined,
    sets: (config.setsToWin ?? 1) > 1 ? sets : undefined,
  };
}
