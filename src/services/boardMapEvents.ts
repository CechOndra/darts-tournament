import type { DrillSession, DrillView } from '../engine/drills.ts';
import type { DartInput } from '../engine/scoring.ts';

/** Practice drills are not tournament state: they reach the projector page as a tiny, non-persisted live event. */
export const PRACTICE_EVENT = 'PRACTICE_STATE';
export interface PracticeEvent {
  active: boolean;
  /** Segment to light (1-20, 25 = bull), or null when the drill has no single target. */
  target: number | null;
  /** The dart just thrown, with a counter so the same bed twice in a row still pulses. */
  dart: DartInput | null;
  n: number;
}

/** The one segment a drill is asking for right now. Checkout/leg drills show a score, not a segment, so no target. */
export function drillTarget(s: DrillSession, v: DrillView): number | null {
  if (v.done) return null;
  const c = s.config;
  if (c.kind === 'SCORING') return typeof c.target === 'number' ? c.target : null;
  if (c.kind !== 'CLOCK' && c.kind !== 'RANDOM') return null;
  if (/bull/i.test(v.prompt)) return 25;
  const m = /(\d{1,2})$/.exec(v.prompt);
  return m ? Number(m[1]) : null;
}
