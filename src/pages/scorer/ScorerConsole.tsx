import { AlertTriangle, ArrowLeft, Crosshair, Dumbbell, PauseCircle, Wrench, FastForward, Keyboard, Lock, Megaphone, MegaphoneOff, Play, RotateCcw, ShieldAlert, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CoinTossOverlay } from '../../components/match/CoinToss.tsx';
import { handOf } from '../../engine/cardPool.ts';
import { ActiveEffects } from '../../components/cards/ActiveEffects.tsx';
import { CardHands } from '../../components/cards/CardHands.tsx';
import { CheckoutRoutes } from '../../components/match/CheckoutRoutes.tsx';
import { DartKeypad } from '../../components/match/DartKeypad.tsx';
import { AdminPinGate } from '../../components/AdminPinGate.tsx';
import { formatClock } from '../../engine/pace.ts';
import { BoardControls } from './BoardControls.tsx';
import { TableTools } from './TableTools.tsx';
import { END_MATCH_LABEL } from '../../components/admin/labels.ts';
import { DutyBanner } from '../../components/match/DutyBanner.tsx';
import { MatchSummary } from '../../components/match/MatchSummary.tsx';
import { Scoreboard, VisitSlots } from '../../components/match/Scoreboard.tsx';
import { Matchup } from '../../components/Matchup.tsx';
import { RouteHeader } from '../../components/RouteHeader.tsx';
import { ConnectionBadge, FullscreenButton, PingIndicator } from '../../components/StatusIndicators.tsx';
import { Button, Modal, Notice } from '../../components/ui.tsx';
import { restrictedPoints } from '../../engine/cardEffects.ts';
import { CARD_BY_ID } from '../../engine/cardCatalog.ts';
import { startableTeams } from '../../engine/matchReducer.ts';
import { isOneOff, isRemote } from '../../engine/oneOff.ts';
import { UndoResponder, useUndoAsk } from './RemoteUndo.tsx';
import { PhoneBar, PhoneFullscreen, PhoneScoreboard, useIsPhone } from './PhoneScorer.tsx';
import { ALL, allReady, ReadyPanel, remoteSides, SeatBadge, useMayScore, useSeat } from './RemoteSeat.tsx';
import { teamsToChoose } from '../../engine/hands.ts';
import { HandChooser } from './HandChooser.tsx';
import { MatchOver } from '../../components/match/MatchOver.tsx';
import { DeviceSound } from './DeviceSound.tsx';
import { RematchButton } from './RematchButton.tsx';
import { CloseStageCard } from './CloseStageCard.tsx';
import { dartLabel, dartPoints } from '../../engine/scoring.ts';
import type { MatchView } from '../../engine/match.ts';
import type { TournamentState } from '../../engine/state.ts';
import { playersOfTeam, teamName, upNextMatch } from '../../engine/selectors.ts';
import type { Multiplier } from '../../engine/scoring.ts';
import { useDispatch, useTournamentState, useTransportContext } from '../../hooks/TransportProvider.tsx';
import { useDuty, useMatchView } from '../../hooks/useMatch.ts';
import { runCoinToss, throwDart, undoDart } from '../../services/matchOps.ts';
import { botTeamId } from '../../engine/botMatch.ts';
import { BotThrower } from './BotThrower.tsx';
import { countActiveScorers } from '../../services/presence.ts';
import { useKeypadPrefs } from '../../hooks/useKeypadPrefs.ts';
import { KeypadSettings, type KeypadControl } from './KeypadSettings.tsx';
import { CardDrawPanel } from './CardDrawPanel.tsx';
import { LegStartPanel } from './LegStartPanel.tsx';
import { PracticePanel } from './PracticePanel.tsx';

/** Unlocked scorer: 16:9 zero-scroll split grid that follows the 4-phase match state machine. */
export function ScorerConsole({ onLock }: { onLock: () => void }) {
  const { peers } = useTransportContext();
  const state = useTournamentState()!;
  const scorers = countActiveScorers(state.twoBoards ? peers.filter(p => p.label === 'Board ' + state.viewingBoard) : peers);
  const phase = state.live?.phase ?? 'UP_NEXT';
  const tournamentDefault = state.settings.table.defaultKeypad;
  const phone = useIsPhone();
  // Phones default to Double/Triple + 1-20 with 25 / 50 bulls; a layout picked on the phone still wins.
  const keypad = useKeypadPrefs(phone ? 'MODIFIER' : tournamentDefault, phone ? 'numbers' : state.settings.table.defaultBullLabels);
  const [practice, setPractice] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const dispatch = useDispatch();
  const crowdOn = state.settings.visibility.soundboardEnabled !== false;
  // Practice is only offered while no darts are being scored for real.
  const practiceAllowed = phase === 'UP_NEXT' || phase === 'PRE_MATCH';
  const inPractice = practice && practiceAllowed;
  const remote = isRemote(state);
  const mayScore = useMayScore();
  const toChoose = teamsToChoose(state);
  // Remote: each phone picks its own side's cards, in any order.
  const chooser = remote ? toChoose.find((t) => mayScore(t)) : toChoose[0];

  return (
    <div className="touch-route flex h-dvh flex-col overflow-hidden bg-bg-primary">
      {scorers > 1 && !isRemote(state) && (
        <div role="alert" className="animate-pulse bg-accent-danger px-4 py-2 text-center font-display text-lg font-bold tracking-wide text-text-primary uppercase">
          <ShieldAlert size={22} className="mr-2 inline align-[-4px]" aria-hidden />
          Warning: multiple scorer devices connected. Rotate PIN in admin
        </div>
      )}
      {(() => {
        const actions = (
          <>
            {!phone && <SeatBadge />}
            <CloseStageCard state={state} />
            <DeviceSound />
            <PingIndicator />
            <ConnectionBadge />
            {practiceAllowed && !inPractice && (
              <Button size="sm" icon={Dumbbell} onClick={() => setPractice(true)}>
                <span className="hidden lg:inline">Practice</span>
              </Button>
            )}
            {state.settings.visibility.soundboardFeature !== false && (
            <Button
              size="sm"
              icon={crowdOn ? Megaphone : MegaphoneOff}
              aria-label={crowdOn ? 'Mute crowd soundboard' : 'Unmute crowd soundboard'}
              title="Crowd soundboard on the stage"
              onClick={() => void dispatch({ type: 'UPDATE_VISIBILITY', patch: { soundboardEnabled: !crowdOn } }, { persist: 'immediate' })}
            >
              <span className="hidden lg:inline">{crowdOn ? 'Crowd on' : 'Crowd off'}</span>
            </Button>
            )}
            <Button size="sm" icon={state.helpRequest ? AlertTriangle : Wrench} onClick={() => setToolsOpen(true)} aria-label="Table tools" className={state.helpRequest ? 'animate-pulse border-accent-warning text-accent-warning' : ''}>
              <span className="hidden lg:inline">{state.helpRequest ? 'Admin called' : 'Tools'}</span>
            </Button>
            <Button size="sm" icon={Keyboard} onClick={() => setKeypadOpen(true)} aria-label="Keypad layout">
              <span className="hidden lg:inline">Keypad layout</span>
            </Button>
            <FullscreenButton />
            <Button size="sm" icon={Lock} onClick={onLock} aria-label="Lock scorer">
              <span className="hidden xl:inline">Lock</span>
            </Button>
          </>
        );
        return phone ? (
          <PhoneBar title={state.meta?.name ?? 'Scorer'} extra={<><SeatBadge /><PhoneFullscreen /></>}>{actions}</PhoneBar>
        ) : (
          <RouteHeader icon={Crosshair} title="Table Scorer" subtitle={`${state.meta?.name ?? ''} · ${phase.replace('_', ' ')}`} actions={actions} />
        );
      })()}
      {!remote && !inPractice && <BoardControls key={state.meta?.id} />}
      <main
        className={
          phone && phase === 'IN_PROGRESS' && !inPractice
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]'
            : 'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 md:grid md:grid-cols-2 md:overflow-hidden'
        }
      >
        {inPractice ? (
          <PracticePanel state={state} keypad={keypad} onExit={() => setPractice(false)} />
        ) : (
          <>
            {phase === 'UP_NEXT' &&
              (chooser ? (
                // Keyed: the next side starts from a fresh, covered screen.
                <HandChooser key={chooser} state={state} teamId={chooser} />
              ) : toChoose.length ? (
                <Panel className="col-span-2 items-center justify-center text-center">
                  <p className="font-display text-2xl uppercase">Waiting for {toChoose.map((t) => teamName(state, t)).join(' and ')} to choose cards</p>
                </Panel>
              ) : (
                <UpNextPhase onPractice={() => setPractice(true)} />
              ))}
            {phase === 'PRE_MATCH' && <PreMatchPhase />}
            {phase === 'IN_PROGRESS' && (
              <>
                <BotThrower />
                <InProgressPhase keypad={keypad} phone={phone} />
              </>
            )}
            {phase === 'POST_MATCH' && <PostMatchPhase />}
          </>
        )}
      </main>
      {remote && <RemoteDriver state={state} />}
      {remote && <RemoteCoin state={state} />}
      {toolsOpen && <TableTools state={state} onClose={() => setToolsOpen(false)} />}
      {keypadOpen && (
        <Modal title="Keypad layout" wide onClose={() => setKeypadOpen(false)}>
          <KeypadSettings
            keypad={keypad}
            tournamentDefault={tournamentDefault}
            phone={phone}
            onPractice={
              practiceAllowed
                ? () => {
                    setKeypadOpen(false);
                    setPractice(true);
                  }
                : undefined
            }
          />
        </Modal>
      )}
    </div>
  );
}

const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`surface flex min-h-0 flex-col gap-3 overflow-hidden p-4 max-md:shrink-0 ${className}`}>{children}</section>
);

function UpNextPhase({ onPractice }: { onPractice: () => void }) {
  const state = useTournamentState()!;
  const dispatch = useDispatch();
  const [restartGate, setRestartGate] = useState(false);
  const { next, duty } = useDuty(state);
  const match = upNextMatch(state);
  const teams = match ? startableTeams(state, match) : null;
  const canDefer = match ? state.queue.some((id) => id !== match.id && state.matches.find((m) => m.id === id)?.status === 'SCHEDULED') : false;

  if (!match && isOneOff(state)) {
    return (
      <Panel className="col-span-2 items-center justify-center text-center">
        <MatchOver state={state} />
        {state.meta?.bot ? (
          <p className="text-text-muted">Play again from Admin, Practice, vs Bot. The result is saved there.</p>
        ) : (
          <>
            <RematchButton />
            <p className="text-text-muted">Or start a new match in Admin.</p>
          </>
        )}
      </Panel>
    );
  }
  if (!match) {
    return (
      <Panel className="col-span-2 items-center justify-center text-center">
        <p className="font-display text-3xl uppercase">{state.twoBoards && (state.secondLive || state.queue.length) ? 'Waiting for an available match' : 'All matches complete'}</p>
        <p className="text-text-muted">The Admin can project awards to the stage.</p>
      </Panel>
    );
  }
  return (
    <>
      <Panel className="justify-center">
        <h2 className="font-display text-sm tracking-widest text-text-muted uppercase">{isOneOff(state) ? 'Match' : 'Next Match'}</h2>
        <Matchup state={state} match={match} />
        <DutyBanner state={state} duty={duty} match={next} showMatch={false} />
      </Panel>
      <Panel className="justify-center">
        {!teams && <Notice tone="info">Waiting for earlier results before this match can start.</Notice>}
        {isRemote(state) ? (
          <ReadyPanel state={state} />
        ) : match.suspended ? (
          <>
            <Notice tone="warning">
              <span className="flex items-center gap-2">
                <PauseCircle size={16} aria-hidden /> This match was paused at {formatClock(match.suspended.at)}.
              </span>
            </Notice>
            <Button
              size="lg"
              variant="primary"
              icon={Play}
              className="min-h-24 text-2xl"
              onClick={() => void dispatch({ type: 'START_MATCH', matchId: match.id, at: Date.now() }, { persist: 'immediate' })}
            >
              Resume where you left off
            </Button>
            <Button size="lg" icon={ArrowLeft} onClick={() => setRestartGate(true)}>
              Start over from zero (admin)
            </Button>
          </>
        ) : (
          <Button
            size="lg"
            variant="primary"
            icon={Play}
            className="min-h-28 text-2xl"
            disabled={!teams}
            onClick={() => void dispatch({ type: 'START_MATCH', matchId: match.id, at: Date.now() }, { persist: 'immediate' })}
          >
            Everyone Ready: Start Match
          </Button>
        )}
        {restartGate && (
          <AdminPinGate
            title="Start the paused match over"
            confirmLabel="Start over"
            onClose={() => setRestartGate(false)}
            onConfirm={() => dispatch({ type: 'START_MATCH', matchId: match.id, at: Date.now(), restart: true }, { persist: 'immediate' })}
          >
            The darts of the paused attempt are deleted and every Power Card played in it goes back to its team's hand.
          </AdminPinGate>
        )}
        {!isOneOff(state) && (
        <Button
          size="lg"
          icon={SkipForward}
          disabled={!canDefer}
          onClick={() => void dispatch({ type: 'DEFER_MATCH', matchId: match.id }, { persist: 'immediate' })}
        >
          Skip / Defer Match
        </Button>
        )}
        <Button size="lg" icon={Dumbbell} onClick={onPractice}>
          Practice the Keypad (not counted)
        </Button>
      </Panel>
    </>
  );
}

function PreMatchPhase() {
  const state = useTournamentState()!;
  const dispatch = useDispatch();
  const { transport } = useTransportContext();
  const view = useMatchView(state);
  const { duty, next } = useDuty(state);
  // A bull-off entered on the board starts the game by itself, after a moment to see who won (remote phones do this in RemoteDriver).
  const boardBullOff = !isRemote(state) && !!view?.setup?.firstTeam && !!view.setup.bullOff && !holdsPreMatchCard(state, view);
  useEffect(() => {
    if (!boardBullOff) return;
    const t = setTimeout(() => void dispatch({ type: 'BEGIN_PLAY' }, { persist: 'immediate' }), 3000);
    return () => clearTimeout(t);
  }, [boardBullOff, dispatch]);
  if (!view) return null;
  const ready = !!view.setup?.firstTeam;
  return (
    <>
      <Panel className="justify-center">
        <Matchup state={state} match={view.match} />
        <DutyBanner state={state} duty={duty} match={next} showMatch={false} />
        <CardHands state={state} view={view} only="PRE_MATCH" />
        {view.plays.length > 0 && (
          <Button icon={RotateCcw} className="border-accent-warning/60 text-accent-warning" onClick={() => void undoDart(transport)}>
            Undo {view.plays.length > 1 ? 'Last Card' : 'First Throw Card'}
          </Button>
        )}
      </Panel>
      <Panel>
        <LegStartPanel state={state} view={view} />
        <div className="mt-auto grid grid-cols-[auto_1fr] gap-2">
          <Button size="lg" icon={ArrowLeft} onClick={() => void dispatch({ type: 'ABORT_MATCH' }, { persist: 'immediate' })}>
            Back
          </Button>
          <Button size="lg" variant="primary" icon={Play} disabled={!ready} onClick={() => void dispatch({ type: 'BEGIN_PLAY' }, { persist: 'immediate' })}>
            Begin: Game On
          </Button>
        </div>
      </Panel>
    </>
  );
}

function InProgressPhase({ keypad, phone }: { keypad: KeypadControl; phone: boolean }) {
  const state = useTournamentState()!;
  const { transport } = useTransportContext();
  const view = useMatchView(state);
  const [busy, setBusy] = useState(false);
  const mayScore = useMayScore();
  const seat = useSeat();
  const undoAsk = useUndoAsk();
  if (!view) return null;
  const turn = view.turn;
  const matchThrows = state.throws.filter((t) => t.matchId === view.match.id).length;
  // Practice against the bot: the bot's darts come from BotThrower, never from the keypad.
  const bot = botTeamId(state);
  const human = bot ? state.teams.find((t) => t.id !== bot)?.id : undefined;
  const myTurn = mayScore(turn?.teamId) && turn?.teamId !== bot;
  // Remote play: undo only takes back your own side's darts.
  const lastTeam = lastThrowTeam(state, view.match.id);
  const canUndo = bot
    ? state.throws.some((t) => t.matchId === view.match.id && t.teamId === human)
    : (matchThrows > 0 || view.plays.length > 0) && mayScore(lastTeam ?? turn?.teamId);
  // Someone threw after you: ask their phone instead (it does the undo, so only one phone writes).
  const mySide = isRemote(state) && seat && seat !== ALL ? seat : null;
  const canAsk = !canUndo && !!mySide && !!lastTeam && state.throws.some((t) => t.matchId === view.match.id && t.teamId === mySide);
  const undoUntil = async (side: string) => {
    for (let i = 0; i < 40; i++) {
      const s = transport.getSnapshot()?.state;
      const last = s?.live ? s.throws.findLast((t) => t.matchId === s.live!.matchId) : undefined;
      if (!last) return;
      await undoDart(transport);
      const gone = !transport.getSnapshot()?.state.throws.some((t) => t.id === last.id);
      if (gone && last.teamId === side) return;
    }
  };
  // Undo is strictly last-in-first-out: say when the next undo takes back a card.
  const lastPlay = view.plays[view.plays.length - 1];
  const undoLabel = lastPlay && lastPlay.afterThrowCount >= matchThrows ? `Undo Card: ${CARD_BY_ID[lastPlay.cardTypeId].name}` : undefined;
  // Bottom Half / Parity Lock: dim darts that would score 0 (still tappable so the real hit is logged).
  const dartNo = (turn?.darts.length ?? 0) + 1;
  const isDimmed = turn ? (segment: number, multiplier: Multiplier) => dartPoints({ segment, multiplier }) > 0 && restrictedPoints({ segment, multiplier }, dartNo, turn.mods) === 0 : undefined;
  const thrower = turn ? playersOfTeam(state, turn.teamId).find((p) => p.id === turn.playerId) : null;

  const onDart = async (segment: number, multiplier: Multiplier) => {
    if (busy) return;
    setBusy(true);
    try {
      await throwDart(transport, segment, multiplier);
    } finally {
      setBusy(false);
    }
  };

  const notes = (
    <>
      {turn && !myTurn && view.live.awaitingNextLeg == null && (
        <p role="status" className="rounded-md bg-accent-info/15 px-3 py-2 text-center font-semibold">Waiting for {teamName(state, turn.teamId)} to throw</p>
      )}
      {undoAsk.pending && <p role="status" className="rounded-md bg-accent-warning/15 px-3 py-2 text-center text-sm font-semibold">Asked {teamName(state, lastTeam!)} to allow the undo…</p>}
      {undoAsk.declined && <p role="status" className="rounded-md bg-accent-danger/15 px-3 py-2 text-center text-sm font-semibold">The undo was declined</p>}
      {isRemote(state) && lastTeam && <UndoResponder ownerLabel={teamName(state, lastTeam)} undoUntil={undoUntil} />}
    </>
  );
  const pad =
    view.live.awaitingNextLeg != null && !view.winner ? (
      <LegDone state={state} view={view} canUndo={canUndo} onUndo={() => void undoDart(transport)} />
    ) : (
      <DartKeypad
        layout={keypad.layout}
        stickyModifier={keypad.prefs.stickyModifier}
        bullLabels={keypad.bullLabels}
        onDart={onDart}
        onUndo={() => (bot && human ? void undoUntil(human) : canUndo ? void undoDart(transport) : mySide && lastTeam && undoAsk.ask(mySide, teamName(state, mySide), lastTeam))}
        disabled={busy || !turn || !myTurn}
        canUndo={!busy && (canUndo || (canAsk && !undoAsk.pending))}
        isDimmed={isDimmed}
        undoLabel={canUndo ? undoLabel : canAsk ? 'Ask to undo' : undoLabel}
      />
    );

  if (phone) {
    const legStart = view.dartsThrownInLeg === 0;
    // A first-throw decision (coin, bull-up) must be made before anyone can score.
    const deciding = legStart && !!view.setup && !view.setup.firstTeam;
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <PhoneScoreboard state={state} view={view} />
        {turn && (
          <div className="flex shrink-0 items-center justify-between gap-2">
            <p className="min-w-0 truncate text-xs text-text-muted">
              <span className="font-semibold text-text-primary">{thrower?.name}</span> · Leg {view.currentLegIndex + 1}
            </p>
            <VisitSlots view={view} size="md" style={state.settings.theme?.dartSlots} total={state.settings.visibility.visitTotal} />
          </div>
        )}
        {!legStart && <CheckoutRoutes state={state} view={view} limit={1} />}
        <ActiveEffects state={state} view={view} />
        <PhoneExtras state={state} view={view} legStart={legStart && !deciding} />
        {notes}
        <div className="min-h-0 flex-1">{deciding ? <LegStartPanel state={state} view={view} compact /> : pad}</div>
      </div>
    );
  }

  return (
    <>
      <Panel>
        <Scoreboard state={state} view={view} />
        {view.dartsThrownInLeg === 0 ? (
          <LegStartPanel state={state} view={view} compact />
        ) : (
          <CheckoutRoutes state={state} view={view} />
        )}
        <ActiveEffects state={state} view={view} />
        <CardHands state={state} view={view} />
        {turn && (
          <div className="mt-auto flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-sm text-text-muted">
              Throwing: <span className="font-semibold text-text-primary">{thrower?.name}</span> ({teamName(state, turn.teamId)}) · Leg {view.currentLegIndex + 1}
            </p>
            <VisitSlots view={view} size="md" style={state.settings.theme?.dartSlots} total={state.settings.visibility.visitTotal} />
          </div>
        )}
      </Panel>
      <Panel className="p-3">
        {notes}
        {pad}
      </Panel>
    </>
  );
}

/** BO3+: a leg just ended. The stage keeps showing it until the scorer starts the next leg. */
function LegDone({ state, view, canUndo, onUndo }: { state: TournamentState; view: MatchView; canUndo: boolean; onUndo: () => void }) {
  const dispatch = useDispatch();
  const leg = view.currentLeg;
  const winner = leg.winner ? teamName(state, view.teamIds[leg.winner]) : '';
  const out = leg.checkoutDart;
  const finishing = leg.visits.find((v) => v.checkout);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 text-center">
      <p className="font-display text-sm tracking-[0.3em] text-text-muted uppercase">Leg {view.currentLegIndex + 1} complete</p>
      <p className="font-display text-4xl font-bold uppercase">{winner} wins the leg</p>
      {out && finishing && (
        <p className="text-lg text-text-muted">
          Checkout {finishing.scoreBefore} on <span className="font-mono font-bold text-accent-gold">{dartLabel(out)}</span> · legs {view.legsWon.home} - {view.legsWon.away}
        </p>
      )}
      <Button size="lg" variant="primary" icon={Play} className="min-h-28 w-full max-w-md text-2xl" onClick={() => void dispatch({ type: 'NEXT_LEG' }, { persist: 'immediate' })}>
        Start Leg {view.currentLegIndex + 2}
      </Button>
      <Button icon={RotateCcw} className="border-accent-warning/60 text-accent-warning" disabled={!canUndo} onClick={onUndo}>
        Undo Last Dart (reopen leg)
      </Button>
    </div>
  );
}

function PostMatchPhase() {
  const state = useTournamentState()!;
  const dispatch = useDispatch();
  const { transport } = useTransportContext();
  const view = useMatchView(state);
  const { duty, next } = useDuty(state);
  const mayScore = useMayScore();
  if (!view) return null;
  return (
    <>
      <Panel className="justify-center">
        <MatchSummary state={state} view={view} />
        <DutyBanner state={state} duty={duty} match={next} />
      </Panel>
      <Panel className="justify-center">
        <CardDrawPanel state={state} />
        <Button size="lg" variant="primary" icon={FastForward} className="min-h-24 text-2xl" disabled={!!state.cards.pendingDiscard} onClick={() => void dispatch({ type: 'CONTINUE_TO_NEXT' }, { persist: 'immediate' })}>
          {isOneOff(state) ? 'Finish Match' : END_MATCH_LABEL[state.settings.table.endMatchLabel ?? 'END_SCOREKEEPING_PASS']}
        </Button>
        {isOneOff(state) && !state.meta?.bot && <RematchButton className="min-h-16" />}
        <Button size="lg" icon={RotateCcw} className="min-h-16 border-accent-warning/60 text-accent-warning" disabled={!mayScore(lastThrowTeam(state, view.match.id))} onClick={() => void undoDart(transport)}>
          Undo Last Dart (Reopen Match)
        </Button>
        <p className="text-center text-xs text-text-muted">Entered the wrong finishing dart? One tap removes it and resumes the leg.</p>
      </Panel>
    </>
  );
}

/** The side that threw the match's latest dart. */
const lastThrowTeam = (state: TournamentState, matchId: string): string | undefined => state.throws.findLast((t) => t.matchId === matchId)?.teamId;

function RemoteCoin({ state }: { state: TournamentState }) {
  return <CoinTossOverlay state={state} view={useMatchView(state)} phone />;
}

/**
 * Remote play runs the start itself, from one phone only (the first side's, or one scoring for everyone):
 * all Ready -> start the match -> coin toss if the rule says so -> game on once the starter is known.
 * A bull-up or manual choice is tapped on any phone. Pre-match power cards keep the Begin button manual.
 */
function RemoteDriver({ state }: { state: TournamentState }) {
  const seat = useSeat();
  const dispatch = useDispatch();
  const { transport } = useTransportContext();
  const view = useMatchView(state);
  const done = useRef('');
  const driver = seat === ALL || seat === remoteSides(state)[0]?.key;
  const phase = state.live?.phase ?? 'UP_NEXT';
  const match = upNextMatch(state);
  const setup = view?.setup;
  const once = (key: string, run: () => void) => {
    if (done.current === key) return;
    done.current = key;
    run();
  };
  const startKey = phase === 'UP_NEXT' && match && allReady(state) && !teamsToChoose(state).length ? match.id : null;
  const tossKey = phase === 'PRE_MATCH' && setup && !setup.firstTeam && setup.decision === 'VIRTUAL_COIN_TOSS' ? `toss-${view!.match.id}` : null;
  const preCards = !!view && holdsPreMatchCard(state, view);
  const beginKey = phase === 'PRE_MATCH' && setup?.firstTeam && !preCards ? `begin-${view!.match.id}` : null;
  useEffect(() => {
    if (!driver) return;
    if (startKey) once(`start-${startKey}`, () => void dispatch({ type: 'START_MATCH', matchId: startKey, at: Date.now() }, { persist: 'immediate' }));
    if (tossKey) once(tossKey, () => void runCoinToss(transport, view!.currentLegIndex));
  });
  // Game on after the coin has landed on every phone (or straight away for a tapped choice).
  useEffect(() => {
    if (!driver || !beginKey) return;
    const t = setTimeout(() => void dispatch({ type: 'BEGIN_PLAY' }, { persist: 'immediate' }), setup?.resolvedBy === 'COIN_TOSS' ? 5600 : setup?.bullOff ? 3000 : 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driver, beginKey]);
  return null;
}

/** Phone: power cards and the leg's starting order open in a sheet instead of taking screen space. */
function PhoneExtras({ state, view, legStart }: { state: TournamentState; view: MatchView; legStart: boolean }) {
  const [open, setOpen] = useState<'cards' | 'order' | null>(null);
  const cards = (['home', 'away'] as const).reduce((n, s) => n + handOf(state.cards, view.teamIds[s]).length, 0);
  if (!cards && !legStart) return null;
  return (
    <div className="flex shrink-0 gap-2">
      {cards > 0 && <Button size="sm" onClick={() => setOpen('cards')}>Power cards ({cards})</Button>}
      {legStart && <Button size="sm" onClick={() => setOpen('order')}>Starting order</Button>}
      {open && (
        <Modal title={open === 'cards' ? 'Power cards' : 'Starting order'} onClose={() => setOpen(null)}>
          {open === 'cards' ? <CardHands state={state} view={view} /> : <LegStartPanel state={state} view={view} />}
        </Modal>
      )}
    </div>
  );
}

/** Someone holds a card played before the first dart: the Begin button then stays manual. */
const holdsPreMatchCard = (state: TournamentState, view: MatchView): boolean =>
  (['home', 'away'] as const).some((s) => handOf(state.cards, view.teamIds[s]).some((i) => CARD_BY_ID[i.cardTypeId].timing === 'PRE_MATCH'));
