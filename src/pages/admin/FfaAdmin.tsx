import { LayoutGrid, Radio, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { RouteHeader } from '../../components/RouteHeader.tsx';
import { ConnectionBadge } from '../../components/StatusIndicators.tsx';
import { FFA_STAGE_OPTIONS } from '../../components/admin/labels.ts';
import { Badge, Button, Field, Notice, SegmentedControl, Toggle } from '../../components/ui.tsx';
import { wheelSeconds } from '../../engine/ffa.ts';
import { memeSettings } from '../../engine/memes.ts';
import { DEFAULT_DART_SOUNDS, FINISH_TYPES } from '../../engine/types.ts';
import { useDispatch } from '../../hooks/TransportProvider.tsx';
import type { TournamentState } from '../../engine/state.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { FfaScreen } from '../../components/match/FfaBoard.tsx';
import { SharedClipsAdmin } from '../../components/match/SharedClips.tsx';
import { AutoScoring } from './AutoScoring.tsx';
import { PinRotation } from './sections/LiveOpsSection.tsx';
import { ScreensSection } from './sections/ScreensSection.tsx';

/** Admin view of a live free-for-all: the links, a new PIN, and the same board and keypad as the scorer. */
export function FfaAdmin({ state, isLive, onShowList, lockButton }: { state: TournamentState; isLive: boolean; onShowList: () => void; lockButton: ReactNode }) {
  const { api, hostToken, activeTournamentId, refreshActive } = useControl();
  const { busy, error, run } = useAsyncAction();
  return (
    <div className="min-h-dvh bg-bg-primary pb-8">
      <RouteHeader
        icon={ShieldCheck}
        title="Free-for-all"
        subtitle={state.meta?.name}
        actions={
          <>
            {isLive ? (
              <Badge tone="success">LIVE</Badge>
            ) : (
              <Button
                size="sm"
                icon={Radio}
                busy={busy}
                onClick={() =>
                  hostToken &&
                  run(async () => {
                    await api.setActiveTournament(hostToken, state.meta!.id);
                    await refreshActive();
                  }, describeControlError)
                }
              >
                Set Live
              </Button>
            )}
            <ConnectionBadge />
            <Button size="sm" icon={LayoutGrid} onClick={onShowList}>
              <span className="hidden sm:inline">All matches</span>
            </Button>
            {lockButton}
          </>
        }
      />
      <main className="mx-auto max-w-7xl space-y-4 p-4">
        {!isLive && <Notice tone="info">Not live: stage, scorer and guest devices are showing {activeTournamentId ? 'another game' : 'nothing'}.</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <div className="min-w-0 space-y-4">
            <section className="surface space-y-3 p-4">
              <h2 className="font-display text-sm tracking-widest text-text-muted uppercase">Screens</h2>
              <AutoScoring state={state} />
              <ScreensSection state={state} isLive={isLive} />
              <StageLook state={state} />
              <SharedClipsAdmin />
            </section>
            <FfaExtras state={state} />
            <section className="surface space-y-3 p-4">
              <h2 className="font-display text-sm tracking-widest text-text-muted uppercase">Scorer PIN</h2>
              <PinRotation />
            </section>
          </div>
          <div className="min-w-0">
            {state.ffa && <div className="space-y-4"><FfaScreen game={state.ffa} routes={[]} /></div>}
          </div>
        </div>
      </main>
    </div>
  );
}

/** Stage switches at once, also in the middle of a visit. */
function StageLook({ state }: { state: TournamentState }) {
  const dispatch = useDispatch();
  // The monster game has a stage of its own.
  if (state.ffa?.config.game === 'BOSS') return null;
  return (
    <Field label="Stage layout">{() => <SegmentedControl ariaLabel="Stage layout" value={state.settings.visibility.ffaStage ?? 'BOARD'} options={FFA_STAGE_OPTIONS} onChange={(ffaStage) => void dispatch({ type: 'UPDATE_VISIBILITY', patch: { ffaStage } }, { persist: 'immediate' })} />}</Field>
  );
}

/** The fun extras, switchable while the game runs. */
function FfaExtras({ state }: { state: TournamentState }) {
  const dispatch = useDispatch();
  const vis = state.settings.visibility;
  const send = (action: Parameters<typeof dispatch>[0]) => void dispatch(action, { persist: 'immediate' });
  return (
    <section className="surface space-y-1 p-4">
      <h2 className="font-display text-sm tracking-widest text-text-muted uppercase">Extras</h2>
      {state.ffa?.config.wheel && (
        <label className="flex items-center justify-between gap-3 py-2 text-sm font-medium">
          Seconds per wheel spin
          <input type="number" min={2} max={30} aria-label="Seconds per wheel spin" className="min-h-11 w-24 rounded-md border border-border-subtle bg-bg-primary px-2" defaultValue={wheelSeconds(state.ffa.config)} onBlur={(e) => send({ type: 'FFA_SET_WHEEL_SECONDS', seconds: Number(e.target.value) })} />
        </label>
      )}
      <Toggle label="Player pictures" checked={!!state.ffa?.config.photos} onChange={(value) => send({ type: 'FFA_SET_PHOTOS', value })} />
      {!state.ffa?.config.game && <Toggle label="Checkout routes" checked={vis.checkoutRoutes?.length !== 0} onChange={(on) => send({ type: 'UPDATE_VISIBILITY', patch: { checkoutRoutes: on ? [...FINISH_TYPES] : [] } })} />}
      <Toggle label={state.ffa?.config.game === 'KILLER' || state.ffa?.config.game === 'BOSS' ? 'Animations and memes' : 'Memes'} checked={memeSettings(state).enabled} onChange={(enabled) => send({ type: 'UPDATE_MEME_SETTINGS', patch: { enabled } })} />
      <Toggle label={state.ffa?.config.game === 'TENNIS' ? 'Ball sounds' : 'Dart sounds'} checked={!!vis.dartSounds?.length} onChange={(on) => send({ type: 'UPDATE_VISIBILITY', patch: { dartSounds: on ? [...DEFAULT_DART_SOUNDS] : [] } })} />
      <Toggle label="Win song" checked={vis.winSong !== false} onChange={(winSong) => send({ type: 'UPDATE_VISIBILITY', patch: { winSong } })} />
      <Toggle label="Game-on sound" checked={vis.gameOn !== false} onChange={(gameOn) => send({ type: 'UPDATE_VISIBILITY', patch: { gameOn } })} />
      <Toggle label="Leg-win sound" checked={vis.legSong !== false} onChange={(legSong) => send({ type: 'UPDATE_VISIBILITY', patch: { legSong } })} />
      <Toggle label="Score caller" checked={vis.scoreCaller !== false} onChange={(scoreCaller) => send({ type: 'UPDATE_VISIBILITY', patch: { scoreCaller } })} />
      <Toggle label="Caller: next player" checked={vis.callNext !== false} disabled={vis.scoreCaller === false} onChange={(callNext) => send({ type: 'UPDATE_VISIBILITY', patch: { callNext } })} />
    </section>
  );
}
