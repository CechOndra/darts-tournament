import { describe, expect, it } from 'vitest';
import type { EngineAction } from '../engine/actions.ts';
import { DEFAULT_RULES } from '../engine/defaults.ts';
import { oneOffSetup } from '../engine/oneOff.ts';
import { tournamentReducer } from '../engine/reducer.ts';
import { upNextMatch } from '../engine/selectors.ts';
import type { TournamentState } from '../engine/state.ts';
import { buildTournament } from '../engine/tournament.ts';
import { replayMoment } from './replayMoment.ts';

let seq = 0;
const visit = (...darts: [number, 1 | 2 | 3][]): EngineAction[] =>
  darts.map(([segment, multiplier]) => ({ type: 'THROW_DART', id: 'd' + ++seq, segment, multiplier, at: seq }));
const run = (s: TournamentState, actions: EngineAction[]) => actions.reduce(tournamentReducer, s);
const at = (s: TournamentState) => replayMoment(s, s.throws.at(-1)!);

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

  it('finds no highlight in an ordinary visit, a bust or another match', () => {
    const s = run(start(), visit([20, 1], [5, 1], [1, 1]));
    expect(at(s)).toMatchObject({ kind: null, info: { score: 'Scored 26 · 275 left' } });
    const bust = run(start(), [...visit(t20, t20, t20), ...visit([1, 1], [1, 1], [1, 1]), ...visit(t20, t20)]);
    expect(at(bust)).toMatchObject({ kind: null, info: { score: 'Bust · 121 left' } });
    expect(replayMoment(s, { ...s.throws[0]!, matchId: 'other' })).toBeNull();
  });
});
