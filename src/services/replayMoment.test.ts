import { describe, expect, it } from 'vitest';
import type { EngineAction } from '../engine/actions.ts';
import { newFfa } from '../engine/ffa.ts';
import { DEFAULT_RULES } from '../engine/defaults.ts';
import { oneOffSetup } from '../engine/oneOff.ts';
import { tournamentReducer } from '../engine/reducer.ts';
import { upNextMatch } from '../engine/selectors.ts';
import { createEmptyState, type TournamentState } from '../engine/state.ts';
import { buildTournament } from '../engine/tournament.ts';
import { dartStands, lastDartId, replayMoment } from './replayMoment.ts';

let seq = 0;
const visit = (...darts: [number, 1 | 2 | 3][]): EngineAction[] =>
  darts.map(([segment, multiplier]) => ({ type: 'THROW_DART', id: 'd' + ++seq, segment, multiplier, at: seq }));
const run = (s: TournamentState, actions: EngineAction[]) => actions.reduce(tournamentReducer, s);
const at = (s: TournamentState) => replayMoment(s);

function start() {
  const library = ['Ann', 'Bob'].map((name, i) => ({ id: 'p' + i, kind: 'PLAYER' as const, name }));
  const s = buildTournament(oneOffSetup({ id: 't', createdAt: 1, library, rules: { ...DEFAULT_RULES, startingScore: 301, checkoutMode: 'DOUBLE_OUT' },
    format: 'BO3', ranked: false, sides: library.map(p => ({ teamId: '', playerIds: [p.id] })) }));
  return run(s, [{ type: 'START_MATCH', matchId: upNextMatch(s)!.id, at: 1 },
    { type: 'SET_LEG_START', legIndex: 0, firstTeam: 'home', resolvedBy: 'MANUAL' }, { type: 'BEGIN_PLAY' }]);
}
const t20: [number, 3] = [20, 3];

describe('replay moments', () => {
  it('describes a 180 by its thrower, even though the turn has passed on', () => {
    const s = run(start(), visit(t20, t20, t20));
    expect(at(s)).toMatchObject({ kind: 'max', title: 'Ann · 180', info: {
      player: 'Ann', score: 'Scored 180 · 121 left', opponent: 'Bob', opponentScore: '301 left', leg: 'Leg 1 · 0–0' } });
  });

  it('describes a checkout with the leg it won, and keeps the snapshot', () => {
    const s = run(start(), [...visit(t20, t20, t20), ...visit([20, 1], [20, 1], [20, 1]), ...visit(t20, [11, 3], [14, 2])]);
    const moment = at(s)!;
    expect(moment).toMatchObject({ kind: 'checkout', title: 'Ann · Checkout', info: { opponentScore: '241 left', leg: 'Leg 1 · 1–0' } });
    expect(moment.info.score).toMatch(/^121 checkout on /);
  });

  it('finds no highlight in an ordinary visit or a bust', () => {
    const s = run(start(), visit([20, 1], [5, 1], [1, 1]));
    expect(at(s)).toMatchObject({ kind: null, info: { score: 'Scored 26 · 275 left' } });
    const bust = run(start(), [...visit(t20, t20, t20), ...visit([1, 1], [1, 1], [1, 1]), ...visit(t20, t20)]);
    expect(at(bust)).toMatchObject({ kind: null, info: { score: 'Bust · 121 left' } });
    expect(at(start())).toBeNull();
  });

  it('gives the points of a finished visit, but not of a bust, a checkout or an open one', () => {
    expect(at(run(start(), visit(t20, [20, 1])))?.scored).toBe(0);
    expect(at(run(start(), visit(t20, [20, 1], [5, 1])))?.scored).toBe(85);
    const s = run(start(), [...visit(t20, t20, t20), ...visit([1, 1], [1, 1], [1, 1])]);
    expect(at(run(s, visit(t20, t20, [5, 1])))?.scored).toBe(0);
    expect(at(run(s, visit(t20, [11, 3], [14, 2])))?.scored).toBe(0);
  });

  it('shows a last-dart treble 17 to 20 only when no meme takes the stage', () => {
    const last = (...darts: [number, 1 | 2 | 3][]) => at(run(start(), visit(...darts)));
    expect(last([5, 1], [1, 1], [19, 3])).toMatchObject({ kind: 'treble', title: 'Ann · T19' });
    expect(last([5, 1], [1, 1], [17, 3])?.kind).toBe('treble');
    expect(last([5, 1], [1, 1], [16, 3])?.kind).toBeNull();
    expect(last([19, 3], [5, 1], [1, 1])?.kind).toBeNull(); // not the last dart
    expect(last([5, 1], [19, 3])?.kind).toBeNull(); // visit still open
    const ton = visit([10, 2], [20, 1], t20); // 100: a meme
    expect(at(run(start(), ton))).toMatchObject({ kind: null, treble: true, title: 'Ann · T20' }); // still worth saving
    expect(last([5, 1], [1, 1], [16, 3])?.treble).toBe(false);
    expect(at(run(start(), [{ type: 'UPDATE_MEME_SETTINGS', patch: { enabled: false } }, ...ton]))?.kind).toBe('treble');
    expect(at(run(start(), [{ type: 'UPDATE_MEME_SETTINGS', patch: { off: ['TON_PLUS'] } }, ...ton]))?.kind).toBe('treble');
  });

  it('works in a free-for-all, with the closest rival and undo', () => {
    const throwAll = (s: TournamentState, darts: [number, 1 | 2 | 3][]) => run(s, darts.map(([segment, multiplier]) => ({ type: 'FFA_THROW', segment, multiplier })));
    const s: TournamentState = { ...createEmptyState(), ffa: newFfa({ names: ['Ann', 'Bob', 'Eva'], startingScore: 301, mode: 'DOUBLE_OUT', legsToWin: 2 }) };
    const max = throwAll(s, [t20, t20, t20]);
    expect(replayMoment(max)).toMatchObject({ kind: 'max', title: 'Ann · 180', info: { score: 'Scored 180 · 121 left', opponent: 'Closest: Bob', opponentScore: '301 left' } });
    const won = throwAll(max, [[20, 1], [20, 1], [1, 1], [5, 1], [5, 1], [5, 1], t20, [11, 3], [14, 2]]);
    expect(replayMoment(won)).toMatchObject({ kind: 'checkout', info: { score: '121 checkout on D14', opponent: 'Closest: Bob', opponentScore: '260 left', leg: 'Leg 1' } });
    const id = lastDartId(max)!;
    expect(dartStands(won, id)).toBe(true);
    expect(dartStands(run(max, [{ type: 'FFA_UNDO' }]), id)).toBe(false);
  });
});
