import { readTransportEnv } from './transport/index.ts';
import type { TransportMode } from './transport/types.ts';

/** The published site. Phones can open it; they cannot open the laptop's own localhost. */
const LIVE_SITE = 'https://cechondra.github.io/darts-tournament/';

/** Where links for other devices start: here, unless this is a laptop's localhost sharing its tournament through Supabase. */
export const shareBase = (here: { hostname: string; origin: string; pathname: string }, mode: TransportMode): string =>
  mode === 'supabase' && ['localhost', '127.0.0.1', '[::1]'].includes(here.hostname) ? LIVE_SITE : here.origin + here.pathname;

/** Absolute links to the app's routes on this deployment (optionally pinned to one tournament). To open here: use shareUrl for other devices. */
export type AppRoute = '' | 'stage' | 'scorer' | 'admin' | 'print-cards' | 'board-map';

export function appUrl(route: AppRoute, tournamentId?: string | null): string {
  if (typeof window === 'undefined') return '';
  return link(window.location.origin + window.location.pathname, route, tournamentId);
}

/** The same link for a phone, a tablet or another laptop: QR codes and copied links. */
export function shareUrl(route: AppRoute, tournamentId?: string | null): string {
  if (typeof window === 'undefined') return '';
  return link(shareBase(window.location, readTransportEnv().mode), route, tournamentId);
}

const link = (base: string, route: AppRoute, tournamentId?: string | null) =>
  `${base}#/${route}${tournamentId ? `?t=${encodeURIComponent(tournamentId)}` : ''}`;

/** Open a route in its own window (stage on the projector, scorer on a second screen...). */
export function openAppWindow(route: AppRoute, tournamentId?: string | null): void {
  window.open(appUrl(route, tournamentId), `darts-${route || 'guest'}`, 'noopener');
}
