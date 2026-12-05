import { describeSlot, teamName } from '../../engine/selectors.ts';
import type { ScorerDuty } from '../../engine/standings.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { Match } from '../../engine/types.ts';

const DUTY_WHY = { LOSER: 'lost the last game', WINNER: 'won the last game', ON_DECK: 'plays after this one', OVERRIDE: '' };

/** Who keeps score, plus the next game unless the screen already shows it. */
export function DutyBanner({ state, duty, match, size = 'md', showMatch = true }: { state: TournamentState; duty: ScorerDuty | null; match: Match | null; size?: 'md' | 'xl'; showMatch?: boolean }) {
  if (!duty || state.meta?.kind === 'MATCH') return null;
  const xl = size === 'xl';
  const who = duty.kind === 'ADMIN' ? 'Admin (Host)' : teamName(state, duty.teamId);
  const why = duty.kind === 'TEAM' && state.settings.table.showDutyReason ? DUTY_WHY[duty.reason] : '';
  return (
    <div className={`text-center ${xl ? 'space-y-2 text-3xl' : 'text-sm'}`}>
      {showMatch && match && (
        <p className={`font-display tracking-wide uppercase ${xl ? 'text-5xl' : 'text-base'}`}>
          Next game: {describeSlot(state, match.home)} vs {describeSlot(state, match.away)}
        </p>
      )}
      <p className="text-text-muted">
        Score keeper: <span className="font-semibold text-text-primary">{who}</span>
        {why && ` (${why})`}
      </p>
    </div>
  );
}
