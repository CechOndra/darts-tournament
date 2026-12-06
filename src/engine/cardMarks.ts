import type { VisitView } from './match.ts';
import { dartPoints } from './scoring.ts';

/** Per dart: did a Power Card change what it was worth (doubled, zeroed by a lock...)? For marking it on the history. */
export const dartsAffectedByCards = (v: Pick<VisitView, 'darts' | 'points'>): boolean[] =>
  v.darts.map((d, i) => v.points[i] !== undefined && v.points[i] !== dartPoints(d));

/** Did any card play touch this visit (also extra darts, bonuses and voided darts that change no single dart's value)? */
export const visitTouchedByCards = (v: Pick<VisitView, 'darts' | 'points' | 'mods' | 'bonus' | 'voided'>): boolean =>
  v.mods.plays.length > 0 || v.bonus !== 0 || v.voided.length > 0 || dartsAffectedByCards(v).some(Boolean);
