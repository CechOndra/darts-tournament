import { AlertTriangle, Check, Hourglass, Smartphone, Users } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AdminPinGate } from '../../components/AdminPinGate.tsx';
import { Button, Modal } from '../../components/ui.tsx';
import { ffaLabels } from '../../engine/ffa.ts';
import { isRemote } from '../../engine/oneOff.ts';
import { useDispatch, useTournamentState, useTransportContext } from '../../hooks/TransportProvider.tsx';
import type { TournamentState } from '../../engine/state.ts';

/** Who this phone scores for: a team id (one-off), a player name (free-for-all) or ALL. */
export const ALL = '*';
interface Side {
  key: string;
  label: string;
}

/** One-off: the teams. Free-for-all: the players, keyed by name (indexes change when the order is shuffled). */
export function remoteSides(state: TournamentState): Side[] {
  if (state.ffa) {
    const labels = ffaLabels(state.ffa.config);
    return state.ffa.config.names.map((key, i) => ({ key, label: labels[i] ?? key }));
  }
  return state.teams.map((t) => ({ key: t.id, label: t.name }));
}

const SEAT_KEY = 'darts.remote.seat';
interface StoredSeat {
  tid: string;
  seat: string;
  /** The side's name (or every name for ALL), so a rematch with the same players keeps the seat. */
  label: string;
}
const labelOf = (sides: Side[], seat: string) => (seat === ALL ? sides.map((s) => s.label).join('|') : (sides.find((s) => s.key === seat)?.label ?? ''));

export function readSeat(state: TournamentState): string | null {
  try {
    const stored = JSON.parse(localStorage.getItem(SEAT_KEY) ?? 'null') as StoredSeat | null;
    if (!stored) return null;
    const sides = remoteSides(state);
    if (stored.seat !== ALL && !sides.some((s) => s.key === stored.seat)) return null;
    return stored.tid === state.meta?.id || stored.label === labelOf(sides, stored.seat) ? stored.seat : null;
  } catch {
    return null;
  }
}

export function writeSeat(state: TournamentState, seat: string | null) {
  try {
    if (seat === null) localStorage.removeItem(SEAT_KEY);
    else localStorage.setItem(SEAT_KEY, JSON.stringify({ tid: state.meta?.id ?? '', seat, label: labelOf(remoteSides(state), seat) } satisfies StoredSeat));
  } catch {
    // private mode: the phone just asks again next time
  }
}

interface SeatCtx {
  seat: string | null;
  choose: () => void;
}
const SeatContext = createContext<SeatCtx>({ seat: ALL, choose: () => undefined });

/** This phone's seat (ALL when not remote). */
export const useSeat = (): string | null => useContext(SeatContext).seat;

/** Every side pressed Ready. */
export const allReady = (state: TournamentState): boolean => remoteSides(state).every((s) => state.ready?.includes(s.key));

/** Remote play: every side presses Ready on its own phone; the game starts once all have. */
export function ReadyPanel({ state }: { state: TournamentState }) {
  const seat = useSeat();
  const dispatch = useDispatch();
  const sides = remoteSides(state);
  const ready = state.ready ?? [];
  const mine = seat === ALL ? sides.map((s) => s.key) : seat ? [seat] : [];
  const [want, setWant] = useState<boolean | null>(null);
  const isReady = mine.length > 0 && mine.every((k) => ready.includes(k));
  // Two phones pressing at once: the losing write is thrown away, so keep sending until the state shows it.
  useEffect(() => {
    if (want === null) return;
    for (const side of mine.filter((k) => ready.includes(k) !== want)) void dispatch({ type: 'SET_READY', side, ready: want }, { persist: 'immediate' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, ready.join('|')]);
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <ul className="grid w-full gap-2">
        {sides.map((s) => (
          <li key={s.key} className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 font-semibold ${ready.includes(s.key) ? 'border-accent-success bg-accent-success/10' : 'border-border-subtle'}`}>
            <span className="truncate">{s.label}</span>
            {ready.includes(s.key) ? <Check size={20} className="text-accent-success" aria-label="ready" /> : <Hourglass size={18} className="text-text-muted" aria-label="not ready" />}
          </li>
        ))}
      </ul>
      <Button size="lg" variant={isReady ? 'secondary' : 'primary'} icon={Check} className="min-h-20 w-full text-2xl" onClick={() => setWant(!isReady)}>
        {isReady ? 'Not ready after all' : "I'm ready"}
      </Button>
      <p className="text-sm text-text-muted">The game starts when everyone is ready.</p>
    </div>
  );
}

/** May this device enter darts for `side` (team id or player name)? Always yes when not remote. */
export function useMayScore(): (side: string | undefined) => boolean {
  const { seat } = useContext(SeatContext);
  return (side) => seat === ALL || (!!side && side === seat);
}

/** Remote matches: asks "who are you?" once per phone, then lets the scorer render. */
export function RemoteSeatGate({ state, children }: { state: TournamentState; children: ReactNode }) {
  const [seat, setSeat] = useState<string | null>(() => readSeat(state));
  const { transport, status } = useTransportContext();
  // Tell the other phones which side this one took, so the picker can warn about a double claim.
  useEffect(() => {
    if (status === 'connected') void transport.updatePresence({ seat: isRemote(state) ? seat : null });
  }, [transport, status, seat, state]);
  // Locked out (PIN changed, Lock pressed): this phone no longer holds its side.
  useEffect(() => () => void transport.updatePresence({ seat: null }), [transport]);
  if (!isRemote(state)) return <>{children}</>;
  const pick = (s: string | null) => {
    writeSeat(state, s);
    setSeat(s);
  };
  if (seat === null) return <SeatPicker state={state} onPick={pick} />;
  return <SeatContext.Provider value={{ seat, choose: () => pick(null) }}>{children}</SeatContext.Provider>;
}

/** Header button on a remote phone: shows who it scores for, tap to change. */
export function SeatBadge() {
  const { seat, choose } = useContext(SeatContext);
  const state = useTournamentState();
  const { transport, peers } = useTransportContext();
  if (!state || !isRemote(state) || seat === null) return null;
  const label = seat === ALL ? 'Everyone' : (remoteSides(state).find((s) => s.key === seat)?.label ?? seat);
  const twice = seat !== ALL && peers.some((p) => p.clientId !== transport.clientId && p.role === 'scorer' && p.unlocked && p.seat === seat);
  return (
    <Button size="sm" icon={twice ? AlertTriangle : Smartphone} onClick={choose} title={twice ? `Another phone is also ${label}: tap to change` : 'Change who this phone scores for'} className={twice ? 'animate-pulse border-accent-warning text-accent-warning' : ''}>
      <span className="max-w-32 truncate">{twice ? `${label} (2 phones)` : label}</span>
    </Button>
  );
}

function SeatPicker({ state, onPick }: { state: TournamentState; onPick: (seat: string) => void }) {
  const [askAll, setAskAll] = useState(false);
  const [confirm, setConfirm] = useState<Side | null>(null);
  const { transport, peers } = useTransportContext();
  const taken = new Set(peers.filter((p) => p.clientId !== transport.clientId && p.role === 'scorer' && p.unlocked && p.seat).map((p) => p.seat!));
  const choose = (s: Side) => (taken.has(s.key) || taken.has(ALL) ? setConfirm(s) : onPick(s.key));
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg-primary p-4 text-center">
      <Users size={40} className="text-accent-gold" aria-hidden />
      <h1 className="font-display text-3xl uppercase">Who are you?</h1>
      <p className="max-w-md text-text-muted">Remote play: this phone enters the darts of the side you pick. The others score on their own phones.</p>
      <div className="grid w-full max-w-md gap-3">
        {remoteSides(state).map((s) => (
          <Button key={s.key} size="lg" variant={taken.has(s.key) ? 'secondary' : 'primary'} className="min-h-16 text-xl" onClick={() => choose(s)}>
            <span className="flex flex-col">
              I am {s.label}
              {taken.has(s.key) && <span className="text-xs font-normal text-accent-warning">Already on another phone</span>}
            </span>
          </Button>
        ))}
        <Button size="lg" onClick={() => setAskAll(true)}>
          Score for everyone (admin)
        </Button>
      </div>
      {confirm && (
        <Modal title={`${confirm.label} is already taken`} onClose={() => setConfirm(null)} footer={<><Button onClick={() => setConfirm(null)}>Pick again</Button><Button variant="danger" onClick={() => onPick(confirm.key)}>Use this phone too</Button></>}>
          <p>{taken.has(confirm.key) ? `Another phone is already scoring for ${confirm.label}.` : 'Another phone is scoring for everyone.'} Two phones on one side can both enter darts. Are you sure this is you?</p>
        </Modal>
      )}
      {askAll && (
        <AdminPinGate title="Score for everyone" confirmLabel="Score for everyone" onClose={() => setAskAll(false)} onConfirm={async () => onPick(ALL)}>
          This phone can then enter every player's darts, for example when someone's phone died.
        </AdminPinGate>
      )}
    </div>
  );
}
