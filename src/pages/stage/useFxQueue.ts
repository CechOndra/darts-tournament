import { useEffect, useRef, useState } from 'react';
import { fxMs, fxStays, type FxEvent } from '../../engine/ffaFx.ts';

/** Killer and the monster game: the moment to show (and to hear) right now. The latest dart's moments come one after the other. */
export function useFxQueue(all: FxEvent[]): { key: number; event: FxEvent } | undefined {
  const [queue, setQueue] = useState<{ key: number; event: FxEvent }[]>([]);
  const seen = useRef(all.length);
  useEffect(() => {
    const first = seen.current;
    const fresh = all.slice(first);
    seen.current = all.length;
    // An undo clears everything.
    if (all.length < first) setQueue([]);
    // The next dart matters more than what is still waiting, except for a new item: that stays long enough to read.
    else if (fresh.length) setQueue((old) => [...old.filter((x) => fxStays(x.event.kind)).slice(0, 2), ...fresh.slice(-5).map((event, i) => ({ key: first + Math.max(0, fresh.length - 5) + i, event }))]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all.length]);
  const now = queue[0];
  useEffect(() => {
    if (!now) return;
    const timer = setTimeout(() => setQueue((q) => q.slice(1)), fxMs(now.event.kind));
    return () => clearTimeout(timer);
  }, [now]);
  return now;
}
