import { BaseTransport, type PersistResult } from './BaseTransport.ts';
import type { LiveEvent, PresenceMeta, StateEnvelope, TransportConfig } from './types.ts';

type LoopbackMessage<S> =
  | { kind: 'state'; envelope: StateEnvelope<S> }
  | { kind: 'live'; event: LiveEvent }
  | { kind: 'presence'; meta: PresenceMeta }
  | { kind: 'leave'; clientId: string };

const HEARTBEAT_MS = 2000;
const PEER_TTL_MS = 6000;

/**
 * Zero-backend fallback used when Supabase credentials are not configured:
 * syncs tabs of the same browser via BroadcastChannel and persists to localStorage.
 * Lets every route render and be developed before Milestone 2 credentials exist.
 */
export class LoopbackTransport<S, A> extends BaseTransport<S, A> {
  readonly mode = 'loopback' as const;

  private channel: BroadcastChannel | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private readonly remotePeers = new Map<string, { meta: PresenceMeta; seenAt: number }>();
  private readonly storageKey: string;

  constructor(config: TransportConfig<S, A>) {
    super(config);
    this.storageKey = `darts.loopback.${config.tournamentId}`;
  }

  protected async doConnect(): Promise<void> {
    this.acceptRemoteEnvelope(this.readStorage());
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(this.storageKey);
      this.channel.onmessage = (e: MessageEvent<LoopbackMessage<S>>) => this.handle(e.data);
    }
    this.setStatus('connected');
    this.post({ kind: 'presence', meta: this.presence });
    this.heartbeat = setInterval(() => {
      this.post({ kind: 'presence', meta: this.presence });
      this.refreshPeers();
    }, HEARTBEAT_MS);
    this.refreshPeers();
  }

  protected async doDisconnect(): Promise<void> {
    this.post({ kind: 'leave', clientId: this.clientId });
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    this.channel?.close();
    this.channel = null;
  }

  private handle(msg: LoopbackMessage<S>) {
    switch (msg.kind) {
      case 'state':
        this.acceptRemoteEnvelope(msg.envelope);
        break;
      case 'live':
        this.deliverLiveEvent(msg.event);
        break;
      case 'presence':
        // Introduce ourselves to newcomers immediately instead of waiting for the next heartbeat.
        if (!this.remotePeers.has(msg.meta.clientId)) this.post({ kind: 'presence', meta: this.presence });
        this.remotePeers.set(msg.meta.clientId, { meta: msg.meta, seenAt: Date.now() });
        this.refreshPeers();
        break;
      case 'leave':
        this.remotePeers.delete(msg.clientId);
        this.refreshPeers();
        break;
    }
  }

  private refreshPeers() {
    const now = Date.now();
    for (const [id, p] of this.remotePeers) if (now - p.seenAt > PEER_TTL_MS) this.remotePeers.delete(id);
    this.setPeers([this.presence, ...Array.from(this.remotePeers.values(), (p) => p.meta)]);
  }

  private post(msg: LoopbackMessage<S>) {
    this.channel?.postMessage(msg);
  }

  private readStorage(): StateEnvelope<S> | null {
    try {
      const raw = globalThis.localStorage?.getItem(this.storageKey);
      return raw ? (JSON.parse(raw) as StateEnvelope<S>) : null;
    } catch {
      return null;
    }
  }

  protected async publishState(envelope: StateEnvelope<S>, _delta: unknown): Promise<void> {
    this.post({ kind: 'state', envelope });
  }

  protected override async commitVersion(envelope: StateEnvelope<S>): Promise<PersistResult<S>> {
    // Chromium tabs can see stale localStorage even inside a Web Lock.
    // IndexedDB serializes read/write transactions across renderer processes.
    // Keep the legacy snapshot for startup, backups and the control API.
    return navigator.locks.request(this.storageKey, () => new Promise<PersistResult<S>>((resolve, reject) => {
      const db = indexedDB.open('darts-go-board-commits', 1);
      db.onupgradeneeded = () => db.result.createObjectStore('states');
      db.onerror = () => reject(db.error);
      db.onsuccess = () => {
        const tx = db.result.transaction('states', 'readwrite');
        const states = tx.objectStore('states');
        const get = states.get(this.storageKey);
        let result: PersistResult<S>;
        get.onsuccess = () => {
          const mirror = this.readStorage();
          const saved = get.result as StateEnvelope<S> | undefined;
          const latest = saved && mirror && saved.version >= mirror.version ? saved : mirror;
          if (latest?.version !== envelope.version - 1) {
            result = { ok: false, latest, reason: 'stale_version' };
            return;
          }
          states.put(envelope, this.storageKey);
          result = { ok: true };
        };
        tx.oncomplete = () => {
          if (result.ok) {
            try { localStorage.setItem(this.storageKey, JSON.stringify(envelope)); }
            catch (err) { reject(err); return; }
          }
          resolve(result);
        };
        tx.onabort = () => reject(tx.error);
        db.result.close();
      };
    }));
  }

  protected async persistState(envelope: StateEnvelope<S>): Promise<PersistResult<S>> {
    try {
      globalThis.localStorage?.setItem(this.storageKey, JSON.stringify(envelope));
    } catch (err) {
      console.warn('[loopback] localStorage write failed', err);
    }
    return { ok: true };
  }

  protected async doAppendThrowLog(): Promise<void> {
    // Throw logs live inside the snapshot in loopback mode.
  }

  protected async publishLiveEvent(event: LiveEvent): Promise<void> {
    this.post({ kind: 'live', event });
    this.deliverLiveEvent(event); // self-delivery, matching Supabase `self: true`
  }

  protected async publishPresence(meta: PresenceMeta): Promise<void> {
    this.post({ kind: 'presence', meta });
    this.refreshPeers();
  }

  protected async doMeasureLatency(): Promise<number> {
    return 0;
  }
}
