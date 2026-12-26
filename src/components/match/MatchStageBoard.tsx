import type { CSSProperties } from 'react';
import type { MatchView } from '../../engine/match.ts';
import { playersOfTeam, teamName } from '../../engine/selectors.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { Side } from '../../engine/types.ts';
import { usePlayerLabel } from '../../hooks/PlayerNames.tsx';
import { ActiveEffects } from '../cards/ActiveEffects.tsx';
import { useCheckout } from './CheckoutRoutes.tsx';
import { VisitDarts } from './Scoreboard.tsx';
import { FinishPanel, LegDots, Photo, px, StageDartboard, Stat, useHeld, VisitWindow } from './StageBoardParts.tsx';

/** The thrower's panel is light in every theme, so whatever is shown in it needs dark text. */
const ON_LIGHT = { '--text-primary': '#0f172a', '--text-muted': '#475569', '--accent-gold-text': '#92400e', '--accent-warning': '#b45309' } as CSSProperties;

/** Match stage around a drawn dartboard: a team at each side with its last visits, the darts and the checkout in the middle. */
export function MatchStageBoard({ state, view }: { state: TournamentState; view: MatchView }) {
  const label = usePlayerLabel(state);
  const { turn, currentLeg: leg } = view;
  const checkout = useCheckout(state, view);
  const holding = useHeld(view.dartsThrownInLeg, !!turn?.darts.length);
  const held = holding || leg.winner ? view.lastCompletedVisit : null;
  const now = held ?? turn;
  const { stageVisitHistory: history, checkoutRoutes: routes } = state.settings.visibility;
  const next = turn && state.players[turn.playerId];

  const panel = (side: Side) => {
    const teamId = view.teamIds[side];
    const name = teamName(state, teamId);
    const players = playersOfTeam(state, teamId);
    // A player alone who gives the side its name is not listed again.
    const alone = players.length === 1 && label(players[0]!) === name ? players[0]! : null;
    const logo = state.teams.find((t) => t.id === teamId)?.logoDataUrl;
    const active = now?.side === side;
    const visits = leg.visits.filter((v) => v.side === side && v.complete);
    const last = visits.at(-1);
    const stats = view.stats[side];
    return (
      <div aria-current={active} className={`surface flex min-h-0 min-w-0 flex-col overflow-hidden ${history ? '' : 'justify-center'} ${active ? 'bg-sky-100! text-slate-900 ring-4 ring-sky-500' : ''}`} style={{ padding: px(24), gap: px(18), ...(active && ON_LIGHT) }}>
        <div className="flex shrink-0 items-center" style={{ gap: px(16), height: px(84) }}>
          {alone ? <Photo name={name} src={alone.avatarDataUrl} size={84} /> : logo && <Photo name={name} src={logo} size={84} />}
          <p className="line-clamp-2 min-w-0 flex-1 font-display leading-tight font-bold break-words uppercase" style={{ fontSize: px(name.length > 11 ? 33 : 48) }}>{name}</p>
          <LegDots won={view.legsWon[side]} need={view.legsToWin} size={24} />
        </div>
        <p className="shrink-0 text-center font-display leading-none font-bold tabular-nums" style={{ fontSize: px(history ? 200 : 250) }}>{leg.remaining[side]}</p>
        {!alone && (
          <div className="grid shrink-0 grid-cols-2 justify-items-start" style={{ gap: px(10) }}>
            {players.map((p) => (
              <span key={p.id} className={`flex max-w-full min-w-0 items-center rounded-full ${active && now.playerId === p.id ? 'bg-sky-600 font-bold text-white' : ''}`} style={{ gap: px(10), paddingRight: px(18) }}>
                <Photo name={p.name} src={p.avatarDataUrl} size={56} />
                <span className="truncate" style={{ fontSize: px(30) }}>{label(p)}</span>
              </span>
            ))}
          </div>
        )}
        <div className="flex shrink-0 justify-between">
          <Stat label="Avg" value={stats.average.toFixed(1)} size={36} />
          <Stat label="High" value={stats.highestVisit} size={36} />
          <Stat label="Last" value={last ? (last.bust ? 'BUST' : last.scored) : '–'} size={36} />
          <Stat label="Darts" value={leg.dartsBySide[side]} size={36} />
        </div>
        {/* The effect text stays next to the card, also on a small projector. */}
        {turn?.side === side && <div className="shrink-0 empty:hidden [&_.basis-56]:basis-32"><ActiveEffects state={state} view={view} size="xl" sound /></div>}
        {history && (
          // Wrapping instead of clipping: a row that does not fit whole is not shown at all.
          <ol className="flex min-h-0 flex-1 flex-col flex-wrap content-start overflow-hidden" style={{ gap: px(6) }} aria-label="Visit history">
            {visits.map((v, i) => ({ v, n: i + 1 })).reverse().map(({ v, n }) => (
              <li key={v.visitIndex} className="grid w-full items-center rounded-md bg-current/10" style={{ gridTemplateColumns: `minmax(0, 1fr) auto ${px(70)} ${px(56)}`, gap: px(12), padding: `${px(5)} ${px(14)}`, fontSize: px(25) }}>
                <span className="truncate opacity-70">{n}{!alone && state.players[v.playerId] && ` ${label(state.players[v.playerId]!)}`}</span>
                <VisitDarts visit={v} />
                <span className={`rounded-md text-center font-display font-bold tabular-nums ${v.bust ? 'bg-red-600 text-white' : v.scored >= 100 || v.checkout ? 'bg-yellow-400 text-slate-900' : ''}`}>{v.bust ? 'BUST' : v.scored}</span>
                <span className="text-right tabular-nums opacity-70">{v.bust ? v.scoreBefore : v.scoreBefore - v.scored}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  };

  const lines = held ? [] : (checkout?.lines ?? []);
  const legNumber = `Leg ${view.currentLegIndex + 1}`;
  return (
    <div className="min-h-0 flex-1" style={{ containerType: 'size' }}>
      <div className="grid h-full" style={{ gridTemplateColumns: `minmax(0, 1fr) ${px(720)} minmax(0, 1fr)`, gridTemplateRows: 'minmax(0, 1fr)', gap: px(28) }}>
        {panel('home')}
        <div className="flex min-h-0 flex-col justify-between">
          <div className="grid place-items-center"><div style={{ height: px(664) }}><StageDartboard lines={lines} darts={now?.darts ?? []} /></div></div>
          <VisitWindow darts={now?.darts ?? []} slots={now?.maxDarts} total={held ? (held.bust ? 'BUST' : held.scored) : turn ? turn.scoreBefore - turn.remaining : 0} />
          <FinishPanel lines={lines}>
            {view.winner
              ? `${teamName(state, view.teamIds[view.winner])} wins the match ${view.legsWon.home} - ${view.legsWon.away}`
              : leg.winner
                ? `${legNumber} to ${teamName(state, view.teamIds[leg.winner])}`
                : !turn
                  ? 'Next leg starting'
                  : held
                    ? `Next: ${next ? label(next) : ''}`
                    : (checkout?.note ?? (routes?.length === 0 ? legNumber : 'No checkout yet'))}
          </FinishPanel>
        </div>
        {panel('away')}
      </div>
    </div>
  );
}
