import { LayoutGrid, Radio, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { RouteHeader } from '../../components/RouteHeader.tsx';
import { ConnectionBadge } from '../../components/StatusIndicators.tsx';
import { Badge, Button, Notice } from '../../components/ui.tsx';
import type { TournamentState } from '../../engine/state.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { FfaControl } from '../scorer/FfaScorer.tsx';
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
              <ScreensSection state={state} isLive={isLive} />
            </section>
            <section className="surface space-y-3 p-4">
              <h2 className="font-display text-sm tracking-widest text-text-muted uppercase">Scorer PIN</h2>
              <PinRotation />
            </section>
          </div>
          <div className="min-w-0">
            <FfaControl />
          </div>
        </div>
      </main>
    </div>
  );
}
