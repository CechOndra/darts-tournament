import { Copy, LayoutGrid, Lock, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { QrCode } from '../components/JoinQr.tsx';
import { RouteHeader } from '../components/RouteHeader.tsx';
import { ConnectionBadge } from '../components/StatusIndicators.tsx';
import { Button, Modal, Notice } from '../components/ui.tsx';
import { isRemote, rematchState } from '../engine/oneOff.ts';
import { recallPin } from '../services/pinMemory.ts';
import { migrateState, type TournamentState } from '../engine/state.ts';
import { useControl } from '../hooks/ControlProvider.tsx';
import { TournamentScope, useTournamentState } from '../hooks/TransportProvider.tsx';
import { AdminWorkspace } from './admin/AdminWorkspace.tsx';
import { CreateTournamentWizard } from './admin/CreateTournamentWizard.tsx';
import { HostGate } from './admin/HostGate.tsx';
import { HistoryView } from './admin/FfaHistory.tsx';
import { MatchSetup } from './admin/MatchSetup.tsx';
import { FfaPage } from './admin/FfaPage.tsx';
import { PracticePage } from './admin/PracticePage.tsx';
import { rememberBotMatch } from '../services/botMatches.ts';
import { appUrl, openAppWindow } from '../services/links.ts';
import { createId, getClientId } from '../services/transport/ids.ts';
import { createLiveMatch, randomPin } from '../services/tournamentOps.ts';
import { LibrarySection } from './admin/LibrarySection.tsx';
import { TournamentList } from './admin/TournamentList.tsx';

const SELECTED_KEY = 'darts.admin.selected';
const readSelected = () => {
  try {
    return globalThis.sessionStorage?.getItem(SELECTED_KEY) ?? null;
  } catch {
    return null;
  }
};

export function AdminPage() {
  const { hostToken } = useControl();
  return hostToken ? <AdminConsole /> : <HostGate />;
}

function CopyLink({ label, url }: { label: string; url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button size="sm" icon={Copy} onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true))}>
      {copied ? 'Copied' : label}
    </Button>
  );
}

type View = 'list' | 'create' | 'match' | 'history' | 'practice' | 'ffa' | 'manage';

function AdminConsole() {
  const { api, hostToken, setHostToken, activeTournamentId, refreshActive, env } = useControl();
  const [selectedId, setSelectedIdState] = useState<string | null>(readSelected);
  const [view, setView] = useState<View>(() => (readSelected() ? 'manage' : 'list'));

  const setSelectedId = useCallback((id: string | null) => {
    try {
      if (id) globalThis.sessionStorage?.setItem(SELECTED_KEY, id);
      else globalThis.sessionStorage?.removeItem(SELECTED_KEY);
    } catch {
      /* ignore */
    }
    setSelectedIdState(id);
  }, []);

  // Default to the live tournament when nothing is selected yet.
  useEffect(() => {
    if (!selectedId && activeTournamentId && view === 'list') {
      setSelectedId(activeTournamentId);
      setView('manage');
    }
  }, [activeTournamentId, selectedId, view, setSelectedId]);

  // Drop expired / revoked host sessions.
  useEffect(() => {
    if (!hostToken) return;
    api.validateSession(hostToken, null).then(
      (s) => !s.valid && setHostToken(null),
      () => undefined,
    );
  }, [api, hostToken, setHostToken]);

  // Scorer PIN of the match just started (the server only keeps its hash, so it is shown once).
  const [started, setStarted] = useState<string | null>(null);
  const openMatch = (id: string, pin: string) => {
    void refreshActive();
    setStarted(pin);
    setSelectedId(id);
    setView('manage');
  };
  const rematch = async (id: string) => {
    if (!hostToken) return;
    const previous = await api.getTournamentState(id);
    if (!previous) return;
    const next = rematchState(migrateState(previous as TournamentState), `match-${createId().slice(0, 8).toLowerCase()}`, Date.now());
    const pin = (isRemote(next) && recallPin(id)) || randomPin();
    await createLiveMatch(api, hostToken, next, pin, getClientId());
    if (next.meta?.bot) rememberBotMatch(next.meta.id); // its result goes to the practice stats too
    openMatch(next.meta!.id, pin);
  };

  const lock = async () => {
    if (hostToken) await api.logout(hostToken).catch(() => undefined);
    setHostToken(null);
  };

  const lockButton = (
    <Button size="sm" variant="danger" icon={Lock} onClick={lock}>
      Lock Session
    </Button>
  );

  if (view === 'manage' && selectedId) {
    return (
      <TournamentScope tournamentId={selectedId}>
        {started && (
          <Modal title="Match is live" onClose={() => setStarted(null)} footer={<Button variant="primary" onClick={() => setStarted(null)}>Done</Button>}>
            <div className="flex flex-col items-center gap-3 text-center">
              <p>
                Scorer PIN: <strong className="font-mono text-3xl tracking-[0.3em] text-accent-gold">{started}</strong>
              </p>
              <QrCode url={appUrl('scorer')} size={180} label="QR code of the scorer screen" />
              <p className="text-sm text-text-muted">Scan on the tablet or phone that will keep score, then enter the PIN.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => openAppWindow('scorer')}>Open scorer here</Button>
                <Button onClick={() => openAppWindow('stage')}>Open stage</Button>
              </div>
              {/* Pinned to this match, so a link sent to someone keeps showing it after you switch screens. */}
              <div className="flex flex-wrap justify-center gap-2">
                <ScorerLink id={selectedId} />
                <CopyLink label="Copy watch link" url={appUrl('', selectedId)} />
              </div>
              <p className="text-sm text-text-muted">To send online: the scorer link needs the PIN and lets them enter darts. The watch link only shows the match.</p>
            </div>
          </Modal>
        )}
        <AdminWorkspace
          tournamentId={selectedId}
          onShowList={() => setView('list')}
          onDeleted={() => {
            setSelectedId(null);
            setView('list');
          }}
          lockButton={lockButton}
        />
      </TournamentScope>
    );
  }

  return (
    <div className="min-h-dvh bg-bg-primary">
      <RouteHeader
        icon={ShieldCheck}
        title="Admin Control"
        subtitle={view === 'create' ? 'New tournament' : view === 'match' ? 'New match' : view === 'history' ? 'Match history' : view === 'practice' ? 'Practice' : view === 'ffa' ? 'Free-for-all' : 'Tournaments and matches'}
        actions={
          <>
            <ConnectionBadge />
            {selectedId && view !== 'manage' && (
              <Button size="sm" icon={LayoutGrid} onClick={() => setView('manage')}>
                Back to tournament
              </Button>
            )}
            {lockButton}
          </>
        }
      />
      <main className="mx-auto max-w-6xl space-y-4 p-4">
        {env.fallbackReason && <Notice tone="info">{env.fallbackReason}</Notice>}
        {view === 'create' ? (
          <div className="surface p-4 sm:p-6">
            <h2 className="mb-4 font-display text-lg tracking-wide uppercase">New Tournament</h2>
            <CreateTournamentWizard
              hasLive={!!activeTournamentId}
              onCancel={() => setView('list')}
              onCreated={(id) => {
                setSelectedId(id);
                setView('manage');
              }}
            />
          </div>
        ) : view === 'history' ? (
          <div className="space-y-4">
            <Button size="sm" icon={LayoutGrid} onClick={() => setView('list')}>
              Back
            </Button>
            <HistoryView />
          </div>
        ) : view === 'practice' ? (
          <div className="space-y-4">
            <Button size="sm" icon={LayoutGrid} onClick={() => setView('list')}>
              Back
            </Button>
            <PracticePage onStarted={openMatch} />
          </div>
        ) : view === 'ffa' ? (
          <div className="space-y-4">
            <Button size="sm" icon={LayoutGrid} onClick={() => setView('list')}>
              Back
            </Button>
            <FfaPage onStarted={openMatch} />
          </div>
        ) : view === 'match' ? (
          <div className="surface p-4 sm:p-6">
            <h2 className="mb-4 font-display text-lg tracking-wide uppercase">New match</h2>
            <MatchSetup onCancel={() => setView('list')} onStarted={openMatch} />
          </div>
        ) : (
          <>
            <TournamentList
              selectedId={selectedId}
              onCreate={() => setView('create')}
              onOpen={(id) => {
                setSelectedId(id);
                setView('manage');
              }}
            />
            <TournamentList
              selectedId={selectedId}
              onCreate={() => setView('match')}
              onRematch={rematch}
              onHistory={() => setView('history')}
              onPractice={() => setView('practice')}
              onFfa={() => setView('ffa')}
              onOpen={(id) => {
                setSelectedId(id);
                setView('manage');
              }}
            />
            <LibrarySection />
          </>
        )}
      </main>
    </div>
  );
}

/** Remote players' phones must follow the live match (a rematch is a new match), so their link is not pinned. */
function ScorerLink({ id }: { id: string }) {
  const remote = isRemote(useTournamentState());
  return <CopyLink label={remote ? 'Copy invite link' : 'Copy scorer link'} url={appUrl('scorer', remote ? null : id)} />;
}
