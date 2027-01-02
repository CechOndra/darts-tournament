import { afterEach, describe, expect, it, vi } from 'vitest';
import { dartLabel, type DartInput } from '../engine/scoring.ts';
import { BoardVisit, dartPosition, parseDart, restartDetection } from './autodarts.ts';

const single = (segmentNumber: number) => ({ segmentNumber, multiplier: 1 });
const triple = { segmentNumber: 20, multiplier: 3 };
function board() {
  const visit = new BoardVisit();
  const scores: string[] = [];
  const submit = (dart: DartInput) => scores.push(dartLabel(dart));
  const send = (darts: unknown[], key: string | null = 'a', status = 'throw') =>
    visit.accept({ running: true, status, throws: darts }, key, submit);
  return { send, scores, visit };
}

describe('restarting detection', () => {
  afterEach(() => vi.unstubAllGlobals());
  /** An AutoDarts that needs a few questions until it has stopped. */
  const desktop = (slow: number) => {
    const calls: string[] = [];
    let asked = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      const what = url.split('/api/')[1]!;
      if (what !== 'state') calls.push(what);
      return { ok: true, json: async () => ({ running: ++asked <= slow }) };
    });
    return { calls, asked: () => asked };
  };
  it('stops, waits until it has stopped, and starts', async () => {
    const d = desktop(2);
    await restartDetection(0);
    expect([d.calls, d.asked()]).toEqual([['stop', 'start'], 3]);
  });
  it('starts again even when it never says that it has stopped', async () => {
    const d = desktop(99);
    await restartDetection(0);
    expect(d.calls).toEqual(['stop', 'start']);
  });
});

describe('AutoDarts local feed', () => {
  it('converts real outside misses, bulls, bouncers and rejects ambiguous detections', () => {
    expect(parseDart({ bed: 'outside', segmentNumber: 5, multiplier: 0, segmentName: 'M5', points: 0 })).toEqual({ segment: 0, multiplier: 0 });
    expect(parseDart({ ...triple, bouncer: true })).toEqual({ segment: 0, multiplier: 0 });
    expect(parseDart(single(25))).toEqual({ segment: 25, multiplier: 1 });
    expect(parseDart({ segmentNumber: 25, multiplier: 2 })).toEqual({ segment: 50, multiplier: 1 });
    for (const bad of [null, {}, 20, single(24), { ...triple, failed: true }, { ...triple, multiplier: 4 }]) expect(parseDart(bad)).toBeNull();
  });
  it('accepts cumulative visits once even with identical darts and duplicate events', () => {
    const { send, scores } = board();
    send([]);
    for (const n of [1, 1, 2, 3, 3]) send([5, 1, 5].slice(0, n).map(single));
    send([5, 1, 5].map(single), 'b', 'takeoutInProgress');
    send([], 'b');
    send([triple, triple, triple], 'b', 'takeout');
    expect(scores).toEqual(['S5', 'S1', 'S5', 'T20', 'T20', 'T20']);
  });
  it('never restores an undone dart or assigns extra darts after a change of turn', () => {
    const { send, scores } = board();
    send([]);
    send([triple]);
    scores.pop();
    send([triple]);
    send([triple, single(3)], 'b');
    expect(scores).toEqual([]);
  });
  it('waits for an empty board after attachment, reconnect and inactive play', () => {
    const { send, scores, visit } = board();
    send([triple]);
    send([]);
    send([triple], null);
    send([triple]);
    send([]);
    send([single(1)]);
    visit.reset();
    send([single(1), single(2)]);
    send([]);
    send([single(20)]);
    expect(scores).toEqual(['S1', 'S20']);
  });
  it('blocks changed or failed detections until the next clear', () => {
    const { send, scores } = board();
    send([]);
    send([single(1)]);
    send([single(3), triple]);
    send([single(1), triple]);
    send([]);
    send([{}, triple]);
    send([]);
    send([single(2)]);
    expect(scores).toEqual(['S1', 'S2']);
  });
});

describe('bull-off positions', () => {
  // A real frame from AutoDarts Desktop: S5 is up and to the left, so its y grows upwards.
  const real = { bed: 'singleOuter', bouncer: false, coordsX: -0.2004, coordsY: 0.6758, multiplier: 1, segmentName: 'S5', segmentNumber: 5 };
  it('flips y, keeps far misses in range and refuses darts without a real position', () => {
    expect(dartPosition(real)).toEqual({ x: -0.2004, y: -0.6758 });
    expect(Math.hypot(...Object.values(dartPosition({ ...real, bed: 'outside', multiplier: 0, coordsX: 3 })!))).toBeCloseTo(2);
    for (const bad of [null, single(5), { ...real, bouncer: true }, { ...real, bed: 'Miss', coordsX: 0, coordsY: 0 }]) expect(dartPosition(bad)).toBeNull();
  });
  it('stops until the board is cleared when a dart cannot be used', () => {
    const visit = new BoardVisit();
    const taken: unknown[] = [];
    const send = (...throws: unknown[]) => visit.accept({ running: true, status: 'throw', throws }, 'bull/ffa', (_, raw) => dartPosition(raw) ? taken.push(raw) : false);
    send();
    send(single(20));
    expect(send(single(20), real)).toContain('Check keypad');
    send();
    send(real);
    expect(taken).toEqual([real]);
  });
});
