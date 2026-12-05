import { Trophy } from 'lucide-react';
import { teamName } from '../../engine/selectors.ts';
import type { TournamentState } from '../../engine/state.ts';

/** What a finished one-off match leaves on the screen. */
export function MatchOver({ state, size = 'md' }: { state: TournamentState; size?: 'md' | 'xl' }) {
  const match = state.matches[0];
  if (!match?.winnerTeamId) return null;
  const xl = size === 'xl';
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <Trophy size={xl ? 96 : 40} className="text-accent-gold" aria-hidden />
      <p className={`font-display font-bold text-accent-gold uppercase ${xl ? 'text-7xl' : 'text-3xl'}`}>{teamName(state, match.winnerTeamId)} wins</p>
      <p className={`font-display font-bold tabular-nums ${xl ? 'text-8xl' : 'text-5xl'}`}>
        {match.legsWon.home} – {match.legsWon.away}
      </p>
    </div>
  );
}
