import { ArrowLeftRight, PencilLine, Trophy } from 'lucide-react';
import { useState } from 'react';
import { PlayerOrderTool } from '../../../components/match/PlayerOrderTool.tsx';
import { Button, Modal, Notice } from '../../../components/ui.tsx';
import { qualifiersPerGroup, StandingsTable } from '../../../components/match/StandingsTable.tsx';
import { replayStoredMatch } from '../../../engine/match.ts';
import { isOneOff } from '../../../engine/oneOff.ts';
import { matchLabel, matchNumber, teamName } from '../../../engine/selectors.ts';
import { allGroupStandings, matchTeams } from '../../../engine/standings.ts';
import type { TournamentState } from '../../../engine/state.ts';
import type { Match, Side } from '../../../engine/types.ts';
import { useDispatch } from '../../../hooks/TransportProvider.tsx';

function ResultRow({ state, match }: { state: TournamentState; match: Match }) {
  const [fixing, setFixing] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const dispatch = useDispatch();
  const ids = matchTeams(state, match);
  if (!ids.home || !ids.away) return null;
  const teamIds = { home: ids.home, away: ids.away };
  const replay = replayStoredMatch(state, match, teamIds);
  const side = (s: Side) => {
    const won = match.winnerTeamId === teamIds[s];
    const st = replay.stats[s];
    return (
      <div className={`flex min-w-0 flex-1 flex-col ${s === 'home' ? 'items-end text-right' : 'items-start text-left'}`}>
        <span className={`max-w-full truncate ${won ? 'font-semibold text-text-primary' : 'text-text-muted'}`}>
          {won && s === 'away' && <Trophy size={13} className="mr-1 inline align-[-1px] text-accent-gold" aria-hidden />}
          {teamName(state, teamIds[s])}
          {won && s === 'home' && <Trophy size={13} className="ml-1 inline align-[-1px] text-accent-gold" aria-hidden />}
        </span>
        <span className="text-xs text-text-muted">
          Avg {st.average.toFixed(1)} · High {st.highestVisit}
          {st.bonusPoints > 0 && ` · +${st.bonusPoints} bonus`}
        </span>
      </div>
    );
  };
  return (
    <li className="surface-elevated p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-xs text-text-muted">
          M{matchNumber(state, match.id)} · {matchLabel(state, match)} · {match.format}
        </p>
        <span className="flex gap-1">
          <Button size="sm" variant="ghost" icon={PencilLine} onClick={() => setCorrecting(true)} title="A dart or the result was entered wrong?">
            Correct score
          </Button>
          <Button size="sm" variant="ghost" icon={ArrowLeftRight} onClick={() => setFixing(true)} title="Players threw in the wrong order?">
            Fix order
          </Button>
        </span>
      </div>
      {correcting && (
        <Modal
          title={`Correct score · M${matchNumber(state, match.id)}`}
          onClose={() => setCorrecting(false)}
          footer={
            <>
              <Button onClick={() => setCorrecting(false)}>Cancel</Button>
              <Button
                variant="primary"
                disabled={!!state.live}
                onClick={() => {
                  void dispatch({ type: 'REOPEN_MATCH', matchId: match.id, at: Date.now() }, { persist: 'immediate' });
                  setCorrecting(false);
                }}
              >
                Reopen on the scorer
              </Button>
            </>
          }
        >
          {state.live ? (
            <Notice tone="info">Another match is open on the scorer. Finish it and press Continue there first.</Notice>
          ) : (
            <div className="space-y-2 text-sm">
              <p>The match goes back to the "match over" screen on the scorer. There, press Undo until the wrong dart is gone, enter the right darts, and press Continue when it is finished again.</p>
              <p className="text-text-muted">Darts are removed from the end, so a mistake early on means undoing everything after it. Make sure this match is the live one (Set Live) so the scorer shows it.{!isOneOff(state) && ' A changed group result can change who plays in the playoffs.'}</p>
            </div>
          )}
        </Modal>
      )}
      {fixing && (
        <Modal title={`Fix player order · M${matchNumber(state, match.id)}`} onClose={() => setFixing(false)}>
          <PlayerOrderTool state={state} matchId={match.id} />
        </Modal>
      )}
      <div className="flex items-center gap-3">
        {side('home')}
        <span className="shrink-0 rounded bg-bg-primary px-3 py-1 font-display text-xl font-bold tabular-nums">
          {match.legsWon.home} - {match.legsWon.away}
        </span>
        {side('away')}
      </div>
    </li>
  );
}

/** Admin: group tables plus every completed match, newest first. */
export function ResultsSection({ state }: { state: TournamentState }) {
  const tables = allGroupStandings(state);
  const completed = [...state.completedOrder]
    .reverse()
    .map((id) => state.matches.find((m) => m.id === id))
    .filter((m): m is Match => !!m && m.status === 'COMPLETED');

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      {!isOneOff(state) && (
      <div className="space-y-3">
        <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">Standings</h3>
        {tables.length ? (
          tables.map((rows, g) => <StandingsTable key={g} state={state} rows={rows} groupIndex={g} qualify={qualifiersPerGroup(state)} />)
        ) : (
          <p className="text-sm text-text-muted">No group stage in this format. The playoff bracket view arrives in Milestone 5.</p>
        )}
      </div>
      )}
      <div className="space-y-3">
        <h3 className="font-display text-sm tracking-widest text-text-muted uppercase">Results ({completed.length})</h3>
        {completed.length ? (
          <ol className="space-y-2">
            {completed.map((m) => (
              <ResultRow key={m.id} state={state} match={m} />
            ))}
          </ol>
        ) : (
          <p className="text-sm text-text-muted">No matches finished yet.</p>
        )}
      </div>
    </div>
  );
}
