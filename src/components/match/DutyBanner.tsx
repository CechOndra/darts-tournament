import { ClipboardList } from 'lucide-react';
import { describeSlot, teamName } from '../../engine/selectors.ts';
import type { ScorerDuty } from '../../engine/standings.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { Match } from '../../engine/types.ts';

/** Banner content: a title (who has the duty) plus one plain line per job. */
export function dutyLines(state: TournamentState, duty: ScorerDuty, match: Match | null): { title: string; lines: string[] } {
  const who = duty.kind === 'ADMIN' ? 'Admin (Host)' : teamName(state, duty.teamId);
  const title = `Table duty: ${who}`;
  if (!match) return { title, lines: [] };
  const fetch = `Fetch ${describeSlot(state, match.home)} and ${describeSlot(state, match.away)}`;
  if (duty.kind === 'ADMIN') return { title, lines: [fetch] };
  const size = state.teams.find((t) => t.id === duty.teamId)?.playerIds.length ?? 1;
  if (size === 1) return { title, lines: ['Score on the tablet', fetch] };
  return { title, lines: ['Score on the tablet: 1 player', `${fetch}: ${size - 1} player${size > 2 ? 's' : ''}`] };
}

export function DutyBanner({ state, duty, match, size = 'md' }: { state: TournamentState; duty: ScorerDuty | null; match: Match | null; size?: 'md' | 'xl' }) {
  if (!duty) return null;
  const xl = size === 'xl';
  const { title, lines } = dutyLines(state, duty, match);
  return (
    <div className="flex items-center gap-3 rounded-md border border-accent-gold/50 bg-accent-gold/10 px-4 py-2 text-accent-gold">
      <ClipboardList size={xl ? 36 : 22} aria-hidden className="shrink-0" />
      <div className="min-w-0">
        <p className={`font-display tracking-wide uppercase ${xl ? 'text-3xl' : 'text-sm'}`}>{title}</p>
        {lines.map((l) => (
          <p key={l} className={xl ? 'text-2xl' : 'text-sm'}>
            {l}
          </p>
        ))}
      </div>
    </div>
  );
}
