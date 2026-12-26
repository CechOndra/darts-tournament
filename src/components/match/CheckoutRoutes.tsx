import { useMemo } from 'react';
import { checkoutLines, type CheckoutLine } from '../../engine/checkout.ts';
import { rulesFor, type MatchView } from '../../engine/match.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { FinishType } from '../../engine/types.ts';

export const TITLE: Record<FinishType, string> = { SINGLE: 'Single out', DOUBLE: 'Double out', TRIPLE: 'Treble out' };
/** Colour of each finish on the drawn dartboard and of its first dart in the list below it. */
export const ROUTE_COLOR: Record<FinishType, string> = { SINGLE: '#38bdf8', DOUBLE: '#facc15', TRIPLE: '#e879f9' };

export function Route({ labels, title, tone, xl }: { labels: string[]; title: string; tone: 'gold' | 'white'; xl: boolean }) {
  const gold = tone === 'gold';
  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 ${gold ? 'border-accent-gold/60 bg-accent-gold/10' : 'border-border-strong bg-bg-elevated'}`}>
      <span className={`font-display tracking-widest uppercase ${gold ? 'text-accent-gold' : 'text-text-primary'} ${xl ? 'text-xl' : 'text-xs'}`}>{title}</span>
      <span className="flex gap-2">
        {labels.map((l, i) => (
          <span key={i} className={`rounded px-2 py-0.5 font-mono font-bold ${gold ? 'bg-accent-gold text-text-inverse' : 'bg-text-primary text-bg-primary'} ${xl ? 'text-3xl' : 'text-sm'}`}>
            {l}
          </span>
        ))}
      </span>
    </div>
  );
}

/** The current thrower's finishes, or a note why there are none. Null above 180 and when the admin hides them. */
export function useCheckout(state: TournamentState, view: MatchView): { lines: CheckoutLine[]; note?: string } | null {
  const turn = view.turn;
  const rules = rulesFor(state, view.match);
  const shown = state.settings.visibility.checkoutRoutes;
  const m = turn?.mods;
  // Cards that change what a dart is worth make the normal routes misleading.
  const cardAltersScoring = !!m && (m.bottomHalf || !!m.parity || m.doubleAll || m.doubleDart1 || !!m.allOrNothing);
  const lines = useMemo(() => {
    if (!turn || turn.remaining > 180) return [];
    return checkoutLines(turn.remaining, turn.maxDarts - turn.darts.length, rules.checkoutMode, rules.specialRules, shown);
  }, [turn, rules, shown]);
  if (!turn || turn.remaining > 180 || shown?.length === 0) return null;
  if (cardAltersScoring) return { lines: [], note: 'Power Card active: normal checkout routes do not apply this visit.' };
  if (!lines.length) return { lines, note: shown && shown.length < 3 ? 'None of the shown finishes is possible this visit.' : 'No checkout this visit. Set up a finish.' };
  return { lines };
}

/** Live checkout suggestions for the current thrower (score <= 180), one line per kind of finish. */
/** `limit`: show only the first few lines (the phone scorer has room for one). */
export function CheckoutRoutes({ state, view, size = 'md', limit }: { state: TournamentState; view: MatchView; size?: 'md' | 'xl'; limit?: number }) {
  const checkout = useCheckout(state, view);
  if (!checkout) return null;
  const xl = size === 'xl';
  if (checkout.note) return <p className={`text-text-muted ${xl ? 'text-xl' : 'text-xs'}`}>{checkout.note}</p>;
  return (
    <div className="flex flex-col gap-2">
      {checkout.lines.slice(0, limit).map((l) => (
        <Route key={l.type} labels={l.route.labels} title={l.bonus ? `${TITLE[l.type]} +${l.bonus} PT` : TITLE[l.type]} tone={l.bonus ? 'gold' : 'white'} xl={xl} />
      ))}
    </div>
  );
}
