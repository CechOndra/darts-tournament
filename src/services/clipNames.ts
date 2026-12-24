import { describeSlot, matchLabel } from '../engine/selectors.ts';
import type { TournamentState } from '../engine/state.ts';
import type { Clip } from './replay.ts';

/** Text that Windows accepts as part of a file or folder name. */
export const cleanName = (text: string): string =>
  // eslint-disable-next-line no-control-regex
  [...text.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ')].slice(0, 80).join('').replace(/^[ .]+|[ .]+$/g, '');

const two = (n: number) => String(n).padStart(2, '0');
/** The laptop's own date and time, so names sort in playing order. */
export const dayOf = (at: number) => { const d = new Date(at); return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-'); };
const timeOf = (at: number) => { const d = new Date(at); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join('-'); };

/** "20-46-52 Eva - Checkout 76", without the ending. */
export function clipName(clip: Pick<Clip, 'at' | 'title' | 'info'>): string {
  const cut = clip.title.lastIndexOf(' · ');
  const checkout = /^(\d+) checkout/.exec(clip.info?.score ?? '')?.[1];
  const what = clip.title.slice(cut + 3);
  const name = cut < 0 ? clip.title : clip.title.slice(0, cut) + ' - ' + (what === 'Checkout' && checkout ? 'Checkout ' + checkout : what);
  return cleanName(timeOf(clip.at) + ' ' + name);
}

/** "2026-12-24 Christmas Cup" */
export const eventFolder = (state: TournamentState, at: number): string => cleanName(dayOf(at) + ' ' + (state.meta?.name || 'Darts'));

/** "Semifinal - Tom vs Eva" for a tournament match. Single matches and free-for-all have no folder inside their own. */
export function matchFolder(state: TournamentState, matchId: string): string | null {
  const match = state.meta?.kind ? undefined : state.matches.find(m => m.id === matchId);
  return match ? cleanName(matchLabel(state, match).replaceAll(' · ', ' ') + ' - ' + describeSlot(state, match.home) + ' vs ' + describeSlot(state, match.away)) : null;
}
