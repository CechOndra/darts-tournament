import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { canRebase, forBoard, projectEnvelope } from '../services/boardTransport.ts';
import type { EngineAction } from '../engine/actions.ts';
import { tournamentReducer } from '../engine/reducer.ts';
import { useThemeSync } from './useTheme.ts';
import { createEmptyState, migrateState, type TournamentState } from '../engine/state.ts';
import {
  createTransport,
  type ConnectionStatus,
  type DispatchOptions,
  type PresenceMeta,
  type StateEnvelope,
  type TournamentTransport,
} from '../services/transport/index.ts';
import { appEnv } from './ControlProvider.tsx';

export type AppTransport = TournamentTransport<TournamentState, EngineAction>;

interface TransportContextValue {
  transport: AppTransport;
  envelope: StateEnvelope<TournamentState> | null;
  /** True once the first hydrate attempt finished (envelope may still be null = not found). */
  hydrated: boolean;
  status: ConnectionStatus;
  peers: PresenceMeta[];
  connectError: string | null;
}

const TransportContext = createContext<TransportContextValue | null>(null);

// ---------------------------------------------------------------- shared transport cache
// One transport per tournament, ref-counted, disconnected shortly after the last
// consumer unmounts (survives StrictMode double-mounting and quick route changes).
interface CacheEntry {
  transport: Promise<AppTransport>;
  connected: Promise<void>;
  refs: number;
  timer: ReturnType<typeof setTimeout> | null;
}
const cache = new Map<string, CacheEntry>();

function acquire(tournamentId: string): CacheEntry {
  let entry = cache.get(tournamentId);
  if (!entry) {
    const transport = createTransport<TournamentState, EngineAction>(
      {
        tournamentId, reducer: tournamentReducer, createInitialState: createEmptyState,
        serializeWrites: (s, a) => !!s.twoBoards || a.type === 'SET_TWO_BOARDS',
        canRebase,
      },
      appEnv,
    );
    entry = { transport, connected: transport.then((t) => t.connect()), refs: 0, timer: null };
    entry.connected.catch(() => undefined);
    cache.set(tournamentId, entry);
  }
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
  entry.refs++;
  return entry;
}

function release(tournamentId: string) {
  const entry = cache.get(tournamentId);
  if (!entry) return;
  entry.refs--;
  if (entry.refs > 0) return;
  entry.timer = setTimeout(() => {
    cache.delete(tournamentId);
    void entry.transport.then((t) => t.disconnect()).catch(() => undefined);
  }, 2000);
}

/** Provides the realtime transport + live snapshot of one tournament to its subtree. */
export function TournamentScope({ tournamentId, children }: { tournamentId: string; children: ReactNode }) {
  return (
    <ScopeInner key={tournamentId} tournamentId={tournamentId}>
      {children}
    </ScopeInner>
  );
}

function ScopeInner({ tournamentId, children }: { tournamentId: string; children: ReactNode }) {
  const [transport, setTransport] = useState<AppTransport | null>(null);
  const [envelope, setEnvelope] = useState<StateEnvelope<TournamentState> | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [peers, setPeers] = useState<PresenceMeta[]>([]);
  const [connectError, setConnectError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let offs: (() => void)[] = [];
    const entry = acquire(tournamentId);
    const flush = () => void entry.transport.then((t) => t.flush());
    window.addEventListener('pagehide', flush);

    entry.transport
      .then((t) => {
        if (cancelled) return;
        setTransport(t);
        offs = [t.onStateSync(setEnvelope), t.onStatusChange(setStatus), t.onPresenceChange(setPeers)];
        return entry.connected.then(
          () => !cancelled && setHydrated(true),
          (err: unknown) => {
            if (cancelled) return;
            setHydrated(true);
            setConnectError(err instanceof Error ? err.message : String(err));
          },
        );
      })
      .catch((err: unknown) => !cancelled && setConnectError(err instanceof Error ? err.message : String(err)));

    return () => {
      cancelled = true;
      offs.forEach((off) => off());
      window.removeEventListener('pagehide', flush);
      release(tournamentId);
    };
  }, [tournamentId]);

  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const [warning, setWarning] = useState('');
  const board = params.get('board') === '2' ? 2 : 1;
  const boardRoute = ['/', '/stage', '/scorer', '/board-map'].includes(pathname);
  const scoped = boardRoute && !!envelope?.state.twoBoards;
  const exposed = useMemo(() => scoped && transport ? forBoard(transport, board, setWarning) : transport, [transport, board, scoped]);
  const visible = useMemo(() => scoped && envelope ? projectEnvelope(envelope, board) : envelope, [envelope, board, scoped]);
  if (hydrated && boardRoute && board === 2 && !scoped) {
    return <p className="p-6">Board 2 is off. Enable two boards in Admin → Live → Screens &amp; Guest Link.</p>;
  }
  if (!exposed) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-bg-primary text-sm text-text-muted">
        {connectError ? `Failed to start: ${connectError}` : 'Connecting...'}
      </div>
    );
  }

  return (
    <TransportContext.Provider key={scoped ? board : 0} value={{ transport: exposed, envelope: visible, hydrated, status, peers, connectError }}>
      {warning && <button className="fixed top-0 inset-x-0 z-[120] bg-accent-danger p-3" onClick={() => setWarning('')}>{warning} · Dismiss</button>}
      <ThemeSync />
      {children}
    </TransportContext.Provider>
  );
}

export function useTransportContext(): TransportContextValue {
  const ctx = useContext(TransportContext);
  if (!ctx) throw new Error('useTransportContext must be used inside <TournamentScope>');
  return ctx;
}

/** Optional variant for components that render both inside and outside a scope. */
export function useOptionalTransportContext(): TransportContextValue | null {
  return useContext(TransportContext);
}

export function useTournamentState(): TournamentState | null {
  const { envelope } = useTransportContext();
  return useMemo(() => (envelope?.state.meta ? migrateState(envelope.state) : null), [envelope]);
}

/** Applies the tournament's theme to the document (every route inside a tournament). */
function ThemeSync() {
  const state = useOptionalTournamentState();
  useThemeSync(state?.settings.theme);
  return null;
}

/** Like useTournamentState, but returns null outside a <TournamentScope> instead of throwing. */
export function useOptionalTournamentState(): TournamentState | null {
  const ctx = useContext(TransportContext);
  const envelope = ctx?.envelope ?? null;
  return useMemo(() => (envelope?.state.meta ? migrateState(envelope.state) : null), [envelope]);
}

export function useDispatch() {
  const { transport } = useTransportContext();
  return useCallback(
    (action: EngineAction, options?: DispatchOptions) =>
      transport.dispatch(action, options).catch((err: unknown) => {
        console.error('[dispatch] failed', action.type, err);
        throw err;
      }),
    [transport],
  );
}
