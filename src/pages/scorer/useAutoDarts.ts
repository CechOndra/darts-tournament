import { useEffect, useRef, useState } from 'react';
import { dartLabel, type DartInput } from '../../engine/scoring.ts';
import type { BullDart } from '../../engine/bullOff.ts';
import { BoardVisit, dartPosition, listenBoard, setDetection } from '../../services/autodarts.ts';
import type { BoardTurn } from '../../services/boardTurn.ts';

export type BoardMode = 'Manual' | 'Test' | 'Auto';

interface Handlers {
  /** The visit a dart would count for right now. Must already include darts scored a moment ago. */
  turn: (clear: boolean) => BoardTurn;
  score: (dart: DartInput, at: BullDart | null) => unknown;
  /** A dart could not be saved: stop scoring automatically. */
  failed: () => void;
  /** Switch AutoDarts detection on if it is off (once per connection). */
  startDetection?: boolean;
}

/** Listens to the local AutoDarts board. Auto scores each dart, Test only shows it, Manual is off. */
export function useAutoDarts(mode: BoardMode, handlers: Handlers) {
  const [status, setStatus] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    if (mode === 'Manual') return;
    setStatus('Connecting…');
    setRecent([]);
    let active = true;
    let started = false;
    const tracker = new BoardVisit();
    const turnKey = (clear = false) => mode === 'Test' ? 'test' : latest.current.turn(clear);
    let disconnect: (() => void) | undefined;
    let pending = Promise.resolve();
    const start = () => {
      disconnect = listenBoard(board => {
        if (!active) return;
        if (!board) {
          tracker.reset();
          setStatus('Offline · use keypad');
          return;
        }
        if (!board.running && !started && latest.current.startDetection) {
          started = true;
          void setDetection('start').catch(() => undefined);
        }
        // Whoever stops it later means it.
        started ||= board.running;
        const key = turnKey(board.status === 'throw' && board.throws.length === 0);
        if (key === 'incomplete') {
          tracker.reset();
          setStatus('Finish visit on keypad');
          return;
        }
        const message = tracker.accept(board, key, (dart, raw) => {
          if (!key || key !== turnKey()) return;
          const at = dartPosition(raw);
          // A bull-off dart is only worth its position: without one it has to be tapped.
          if (key.startsWith('bull/') && !at) return false;
          setRecent(old => [...old.slice(-11), dartLabel(dart)]);
          // A frame can include multiple darts. Wait for each committed dart
          // so a bust or checkout cannot spill into another player's turn.
          if (mode === 'Auto') pending = pending.then(async () => {
            if (active && key === turnKey()) await latest.current.score(dart, at);
          }).catch(() => {
            if (!active) return;
            active = false;
            latest.current.failed();
          });
        });
        setStatus(message);
      });
    };
    const waiting = new AbortController();
    let release: (() => void) | undefined;
    let notice: number | undefined;
    if (mode === 'Auto' && navigator.locks) {
      // One tab scores the board. Another one queues, and takes over when the first closes.
      notice = window.setTimeout(() => setStatus('Another tab is scoring'), 700);
      navigator.locks.request('darts-go-autodarts', { signal: waiting.signal }, () => {
        window.clearTimeout(notice);
        if (!active) return;
        setStatus('Connecting…');
        start();
        return new Promise<void>(resolve => { release = resolve; });
      }).catch(() => undefined);
    } else start();
    return () => {
      active = false;
      window.clearTimeout(notice);
      waiting.abort();
      disconnect?.();
      release?.();
    };
  }, [mode]);

  return { status, recent };
}
