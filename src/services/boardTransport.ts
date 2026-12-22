import type { EngineAction } from '../engine/actions.ts';
import { swapBoards, type Board } from '../engine/boards.ts';
import { isMatchAction } from '../engine/matchReducer.ts';
import type { TournamentState } from '../engine/state.ts';
import type { AppTransport } from '../hooks/TransportProvider.tsx';
import type { StateEnvelope } from './transport/types.ts';

function boardAction(action: EngineAction) {
  return isMatchAction(action) || action.type === 'PLAY_CARD' || action.type === 'DRAW_CARD';
}

export function canRebase(from: TournamentState, to: TournamentState, action: EngineAction) {
  if (from === to) return true;
  if (from.twoBoards !== to.twoBoards || action.type === 'REPLACE_STATE' || action.type === 'RESET_STATE') return false;
  if (!boardAction(action)) return true;
  const fingerprint = (s: TournamentState) => {
    const live = action.board === 2 ? s.secondLive : s.live;
    if (!live) return null;
    const id = live.matchId;
    // JSONB may reorder object keys on read. Compare ordered primitives only.
    const leg = live.legSetups.at(-1);
    return JSON.stringify([id, live.phase, live.startedAt, live.awaitingNextLeg, live.legSetups.length,
      leg?.firstTeam, leg?.firstPlayer.home, leg?.firstPlayer.away, s.throws.findLast(d => d.matchId === id)?.id, s.cards.plays.findLast(p => p.matchId === id)?.id]);
  };
  return fingerprint(from) === fingerprint(to);
}

type Envelope = StateEnvelope<TournamentState>;
export function projectEnvelope(envelope: Envelope, board: Board): Envelope {
  const state = board === 2 ? swapBoards(envelope.state) : envelope.state;
  return { ...envelope, state: { ...state, viewingBoard: board } };
}

// Imperative reads (undo, keypad, AutoDarts) and React must see the same
// board. The durable state always retains both matches.
export function forBoard(base: AppTransport, board: Board, warn: (message: string) => void): AppTransport {
  const snapshot = () => {
    const env = base.getSnapshot();
    return env && projectEnvelope(env, board);
  };
  const prefix = 'board' + board + '/';
  return {
    mode: base.mode, clientId: base.clientId, tournamentId: base.tournamentId,
    connect: opts => base.connect(opts), disconnect: () => base.disconnect(),
    getSnapshot: snapshot,
    onStateSync: cb => base.onStateSync(e => cb(projectEnvelope(e, board))),
    async dispatch(action, options) {
      const match = snapshot()?.state.live?.matchId ?? null;
      const scoped = boardAction(action) ? { ...action, board, expectedMatch: match } : action;
      try {
        const env = await base.dispatch(scoped, options);
        return projectEnvelope(env, board);
      } catch (error) {
        warn('Update failed. Check this board’s score and connection before continuing.');
        throw error;
      }
    },
    emitLiveEvent: (type, payload) => base.emitLiveEvent(prefix + type, payload),
    onLiveEvent: cb => base.onLiveEvent(event => {
      if (event.type.startsWith(prefix)) cb({ ...event, type: event.type.slice(prefix.length) });
      else if (!/^board[12]\//.test(event.type)) cb(event);
    }),
    appendThrowLog: rows => base.appendThrowLog(rows),
    onPresenceChange: cb => base.onPresenceChange(cb),
    onStatusChange: cb => base.onStatusChange(cb),
    updatePresence: meta => base.updatePresence({ ...meta, label: 'Board ' + board }),
    measureLatency: () => base.measureLatency(), getStatus: () => base.getStatus(),
    getPresence: () => base.getPresence(), setAuthToken: token => base.setAuthToken(token), flush: () => base.flush(),
  };
}
