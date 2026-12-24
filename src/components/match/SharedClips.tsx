import { useState } from 'react';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useTransportContext } from '../../hooks/TransportProvider.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { useHighlights } from '../../hooks/useHighlights.ts';
import { describeControlError } from '../../services/control/index.ts';
import { sessionStore } from '../../services/control/sessionStore.ts';
import { shareUrl } from '../../services/links.ts';
import { Button, Notice } from '../ui.tsx';

const KEEP = [[1, '1 day'], [3, '3 days'], [7, '7 days'], [14, '14 days'], [30, '30 days'], [90, '90 days'], [365, '1 year']] as const;

/** Session that may share this tournament's clips: the scorer's on the laptop, otherwise the host's. */
export const useShareToken = () => {
  const { hostToken } = useControl();
  const { transport } = useTransportContext();
  return sessionStore.getScorer(transport.tournamentId)?.token ?? hostToken;
};

function KeepSelect({ label, first, disabled, change }: { label: string; first: string; disabled: boolean; change: (days: number | null) => void }) {
  return (
    <select aria-label={label} className="rounded-md bg-bg-elevated p-2 text-sm" value="" disabled={disabled}
      onChange={(e) => change(e.target.value === 'keep' ? null : Number(e.target.value))}>
      <option value="">{first}</option>
      {KEEP.map(([days, text]) => <option key={days} value={days}>{text} from now</option>)}
      <option value="keep">Until I remove it</option>
    </select>
  );
}

/** Clips online for guests: how long each stays, and taking them down. */
export function SharedClips({ shared: { clips, changed } }: { shared: ReturnType<typeof useHighlights> }) {
  const { api } = useControl();
  const { transport } = useTransportContext();
  const token = useShareToken();
  const { busy, error, run } = useAsyncAction();
  const [copied, setCopied] = useState(false);
  const id = transport.tournamentId;
  if (!clips) return null;
  const keep = (path: string | null, days: number | null) =>
    void run(async () => {
      await api.highlights!.keep(token ?? '', id, path, days);
      await changed();
    }, describeControlError);
  return (
    <section className="space-y-2 rounded-lg border border-border-subtle p-3">
      <h3 className="font-display uppercase">Shared with guests · {clips.length}</h3>
      <p className="text-xs text-text-muted">
        Anyone with the guest page can watch these. A clip stays online for 14 days unless you change it here. The original stays on the laptop.
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
      {!!clips.length && (
        <div className="flex flex-wrap items-center gap-2">
          <KeepSelect label="Keep all clips" first="Keep all for..." disabled={busy} change={(days) => keep(null, days)} />
          {/* Pinned to this tournament, so it still works when another one is live. */}
          <Button size="sm" onClick={() => void navigator.clipboard?.writeText(shareUrl('', id)).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy link for guests'}</Button>
        </div>
      )}
      {clips.map((clip) => (
        <div key={clip.path} className="flex flex-wrap items-center gap-2 rounded-md bg-bg-elevated p-2">
          <a href={clip.url} target="_blank" rel="noopener" className="min-w-0 flex-1 basis-40 truncate text-sm font-semibold underline">{clip.title}</a>
          <KeepSelect label={`Keep ${clip.title}`} disabled={busy} change={(days) => keep(clip.path, days)}
            first={clip.expires ? 'Until ' + new Date(clip.expires).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : 'Until I remove it'} />
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => { if (window.confirm('Remove this clip from the guest page?')) keep(clip.path, 0); }}>Remove</Button>
        </div>
      ))}
    </section>
  );
}

/** The same list for Admin, on any device. */
export function SharedClipsAdmin() {
  return <SharedClips shared={useHighlights()} />;
}
