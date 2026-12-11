import { useEffect, useState } from 'react';
import { Button, Modal } from '../../components/ui.tsx';
import { createId } from '../../services/transport/ids.ts';
import { useTransportContext } from '../../hooks/TransportProvider.tsx';
import { useSeat } from './RemoteSeat.tsx';

/**
 * Remote play, undo across turns: undo always takes back the latest dart, so when someone else threw after you,
 * your phone asks theirs. Only the phone that threw the latest dart writes (no two phones saving at once):
 * on Allow it undoes its own darts and then yours.
 */
const REQUEST = 'remote_undo_request';
const REPLY = 'remote_undo_reply';
interface UndoRequest {
  id: string;
  from: string;
  /** Requesting side (team id or free-for-all player name) and its name on screen. */
  side: string;
  label: string;
  /** Side that threw the latest dart: its phone answers. */
  owner: string;
}
interface UndoReply {
  id: string;
  from: string;
  ok: boolean;
}

/** The asking phone: send a request, then show "waiting" until the answer comes. */
export function useUndoAsk() {
  const { transport } = useTransportContext();
  const [pending, setPending] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  useEffect(
    () =>
      transport.onLiveEvent((e) => {
        if (e.type !== REPLY) return;
        const r = e.payload as UndoReply;
        setPending((id) => {
          if (id !== r.id) return id;
          setDeclined(!r.ok);
          return null;
        });
      }),
    [transport],
  );
  useEffect(() => {
    if (!declined) return;
    const t = setTimeout(() => setDeclined(false), 5000);
    return () => clearTimeout(t);
  }, [declined]);
  // A phone that never answers (closed, missed the message): allow asking again.
  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setPending(null), 30_000);
    return () => clearTimeout(t);
  }, [pending]);
  const ask = (side: string, label: string, owner: string) => {
    const id = createId('undo');
    setPending(id);
    setDeclined(false);
    void transport.emitLiveEvent(REQUEST, { id, from: transport.clientId, side, label, owner } satisfies UndoRequest);
  };
  return { ask, pending: pending !== null, declined };
}

/** The phone of the latest dart's side: Allow / Decline. `undoUntil` removes darts up to and including the asker's latest. */
export function UndoResponder({ undoUntil, ownerLabel }: { undoUntil: (side: string) => Promise<void>; ownerLabel: string }) {
  const { transport } = useTransportContext();
  const seat = useSeat();
  const [req, setReq] = useState<UndoRequest | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(
    () =>
      transport.onLiveEvent((e) => {
        if (e.type !== REQUEST) return;
        const r = e.payload as UndoRequest;
        if (r.from !== transport.clientId && r.owner === seat) setReq(r);
      }),
    [transport, seat],
  );
  if (!req) return null;
  const answer = async (ok: boolean) => {
    setBusy(true);
    try {
      if (ok) await undoUntil(req.side);
    } finally {
      void transport.emitLiveEvent(REPLY, { id: req.id, from: transport.clientId, ok } satisfies UndoReply);
      setBusy(false);
      setReq(null);
    }
  };
  return (
    <Modal
      title={`${req.label} wants to undo`}
      onClose={() => void answer(false)}
      footer={
        <>
          <Button onClick={() => void answer(false)} disabled={busy}>Decline</Button>
          <Button variant="primary" busy={busy} onClick={() => void answer(true)}>Allow</Button>
        </>
      }
    >
      <p>
        {req.label} wants to take back their last dart. Every dart thrown after it ({ownerLabel} included) is taken back too, and {req.label} throws again.
      </p>
    </Modal>
  );
}
