import type { BullDart } from '../engine/bullOff.ts';
import { isValidDart, type DartInput, type Multiplier } from '../engine/scoring.ts';

export const BOARD = 'http://127.0.0.1:3180';
export interface BoardState {
  running: boolean;
  status: string;
  throws: unknown[];
}

export async function setDetection(command: 'start' | 'stop') {
  const r = await fetch(BOARD + '/api/' + command, { method: 'PUT', signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw Error('AutoDarts refused.');
}

/** Stop and start again: the way out when the board still waits for darts that are gone. */
export async function restartDetection(wait = 500) {
  await setDetection('stop');
  // It needs a moment to stop. Start in any case: a board that stays off is worse.
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    const state = await fetch(BOARD + '/api/state', { cache: 'no-store', signal: AbortSignal.timeout(2000) }).then((r) => r.json()).catch(() => null);
    if (state?.running === false) break;
  }
  await setDetection('start');
}

export function parseDart(value: unknown): DartInput | null {
  if (!value || typeof value !== 'object') return null;
  const d = value as Record<string, unknown>;
  if (d.bouncer === true || d.bed === 'Miss' || d.segmentName === 'Miss') return { segment: 0, multiplier: 0 };
  if (d.failed) return null;
  const segment = d.segmentNumber as number;
  const multiplier = d.multiplier as Multiplier;
  if (multiplier === 0 && (d.bed === 'outside' || d.points === 0)) return { segment: 0, multiplier: 0 };
  if (segment === 25 && multiplier === 2) return { segment: 50, multiplier: 1 };
  if (segment === 0 && multiplier === 1) return { segment: 0, multiplier: 0 };
  return isValidDart({ segment, multiplier }) ? { segment, multiplier } : null;
}

/** Where a dart landed, in bullOff.ts units (AutoDarts uses the same scale, but its y grows upwards). Null when it did not stay in or was not located. */
export function dartPosition(value: unknown): BullDart | null {
  const dart = parseDart(value);
  const { coordsX: x, coordsY: y, bouncer } = (value ?? {}) as { coordsX: number; coordsY: number; bouncer?: boolean };
  if (!dart || bouncer || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const r = Math.hypot(x, y);
  if (dart.segment === 0 && r < 1) return null; // a miss "inside" the board has no real position
  const k = r > 2 ? 2 / r : 1;
  return { x: x * k, y: -y * k };
}

// A state is the entire physical visit. Never deduplicate by score (three T20s
// are three different darts), or use the match log as a cursor after Undo.
export class BoardVisit {
  private seen: DartInput[] = [];
  private armed = false;
  private visit: string | null = null;
  private blocked = false;

  reset() {
    this.armed = false;
    this.seen = [];
    this.visit = null;
    this.blocked = false;
  }

  accept(state: BoardState, visit: string | null, submit: (dart: DartInput, raw: unknown) => unknown): string {
    if (!state.running || !['throw', 'takeout', 'takeoutInProgress'].includes(state.status) || !Array.isArray(state.throws)) {
      this.reset();
      return 'Board ' + state.status;
    }
    const darts = state.throws;
    if (!darts.length && state.status === 'throw') {
      this.reset();
      this.armed = true;
      return visit ? 'Ready' : 'Waiting for play';
    }
    if (!this.armed) return 'Clear board first';
    if (this.blocked) return 'Check keypad · clear board';
    if (!visit || (this.visit && this.visit !== visit)) {
      this.armed = false;
      return 'Clear board';
    }
    this.visit = visit;
    const parsed = darts.map(parseDart);
    if (darts.length > 3 || darts.length < this.seen.length || this.seen.some((d, i) =>
      parsed[i]?.segment !== d.segment || parsed[i]?.multiplier !== d.multiplier)) {
      this.blocked = true;
      return 'Check keypad · clear board';
    }
    for (const [i, dart] of parsed.entries()) {
      if (i < this.seen.length) continue;
      // `submit` answers false for a dart it cannot use.
      if (!dart || submit(dart, darts[i]) === false) {
        this.blocked = true;
        return 'Unknown dart · enter manually';
      }
      this.seen.push(dart);
    }
    return state.status === 'throw' ? 'Ready' : 'Clear board';
  }
}

// Subscribe before taking the initial snapshot. Stale HTTP responses must not
// rewind a newer WebSocket frame, especially across a takeout.
export function listenBoard(onState: (state: BoardState | null) => void) {
  let closed = false;
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout>;
  let revision = 0;
  const connect = () => {
    if (closed) return;
    let ws: WebSocket;
    try {
      ws = new WebSocket(BOARD.replace('http:', 'ws:') + '/api/events');
    } catch {
      onState(null);
      return;
    }
    socket = ws;
    const receive = (state: BoardState) => {
      if (closed || socket !== ws) return;
      revision++;
      if (typeof state?.status !== 'string' || typeof state.running !== 'boolean' || !Array.isArray(state.throws)) {
        onState(null);
      } else onState(state);
    };
    ws.onmessage = ({ data }) => {
      try {
        const msg = JSON.parse(data);
        if (msg.type === 'state') receive(msg.data);
      } catch { onState(null); }
    };
    const sync = async () => {
      const before = revision;
      try {
        const response = await fetch(BOARD + '/api/state', { cache: 'no-store', signal: AbortSignal.timeout(2000) });
        if (!response.ok) throw Error();
        const state = await response.json();
        if (before === revision) receive(state);
      } catch { ws.close(); return; }
      if (!closed && socket === ws) timer = setTimeout(sync, 1500);
    };
    ws.onopen = sync;
    ws.onclose = () => {
      if (closed) return;
      socket = undefined;
      clearTimeout(timer);
      onState(null);
      timer = setTimeout(connect, 2500);
    };
  };
  connect();
  return () => {
    closed = true;
    clearTimeout(timer);
    socket?.close();
  };
}
