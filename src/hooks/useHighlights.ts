import { useCallback, useEffect, useState } from 'react';
import type { SharedClip } from '../services/control/index.ts';
import { useControl } from './ControlProvider.tsx';
import { useTransportContext } from './TransportProvider.tsx';

const HIGHLIGHTS_EVENT = 'highlights';

/** The clips guests can watch. `clips` is null until loaded, and stays null without Supabase or its updated schema. */
export function useHighlights() {
  const { api } = useControl();
  const { transport } = useTransportContext();
  const id = transport.tournamentId;
  const [clips, setClips] = useState<SharedClip[] | null>(null);
  const load = useCallback(async () => {
    try { setClips((await api.highlights?.list(id)) ?? null); } catch { /* Offline: keep what is shown. */ }
  }, [api, id]);
  useEffect(() => {
    void load();
    // Phones miss events while locked.
    const back = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', back);
    const off = transport.onLiveEvent((e) => { if (e.type === HIGHLIGHTS_EVENT) void load(); });
    return () => {
      document.removeEventListener('visibilitychange', back);
      off();
    };
  }, [load, transport]);
  /** After a change: reload here and on every guest phone. */
  const changed = async () => {
    await load();
    void transport.emitLiveEvent(HIGHLIGHTS_EVENT, {});
  };
  return { clips, changed };
}
