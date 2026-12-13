import { Archive, ArchiveRestore, BarChart3, Dumbbell, FolderOpen, Plus, Radio, RefreshCw, Repeat, RotateCcw, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Modal, Notice, Select, TextInput, Toggle } from '../../components/ui.tsx';
import { TRASH_DAYS, trashPlan } from '../../engine/history.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { isBotMatchId } from '../../engine/botMatch.ts';
import { syncBotMatches } from '../../services/botMatches.ts';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError, type TournamentSummary } from '../../services/control/index.ts';

const AUTO_KEY = 'darts.matches.autoTrashDays';

const fmt = (ms: number) =>
  Number.isFinite(ms) ? new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';

export function TournamentList({
  selectedId,
  onOpen,
  onCreate,
  onRematch,
  onHistory,
  onPractice,
  onFfa,
}: {
  selectedId: string | null;
  onOpen: (id: string) => void;
  onCreate: () => void;
  /** Given = the list of one-off matches instead of tournaments. */
  onRematch?: (id: string) => Promise<void>;
  onHistory?: () => void;
  onPractice?: () => void;
  onFfa?: () => void;
}) {
  const matches = !!onRematch;
  const noun = matches ? 'match' : 'tournament';
  const { api, hostToken, activeTournamentId, refreshActive } = useControl();
  const [items, setItems] = useState<TournamentSummary[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<TournamentSummary | null>(null);
  const [typed, setTyped] = useState('');
  const { busy, error, run } = useAsyncAction();
  const [showTrash, setShowTrash] = useState(false);
  const [autoDays, setAutoDays] = useState(() => Number(localStorage.getItem(AUTO_KEY)) || 0);

  const load = useCallback(() => {
    void run(async () => {
      if (matches && hostToken) await syncBotMatches(api, hostToken).catch(() => undefined); // finished bot matches -> practice stats
      let list = await api.listTournaments();
      if (matches && hostToken) {
        // Asked fresh: after "Set Live" the id on screen can still be the old one.
        const plan = trashPlan(list, Date.now(), autoDays, await api.getActiveTournamentId());
        for (const t of plan.toTrash) await api.setMatchMeta(hostToken, t.id, { trashedAt: Date.now() });
        for (const t of plan.toPurge) await api.deleteTournament(hostToken, t.id);
        if (plan.toTrash.length || plan.toPurge.length) list = await api.listTournaments();
      }
      setItems(list);
    }, describeControlError);
  }, [api, run, matches, hostToken, autoDays]);

  useEffect(load, [load]);

  const act = async (fn: () => Promise<unknown>) => {
    if (!hostToken) return;
    await run(fn, describeControlError);
    await refreshActive();
    load();
  };

  const ofKind = (items ?? []).filter((t) => !!t.isMatch === matches);
  const trashed = ofKind.filter((t) => matches && t.trashedAt);
  const visible = showTrash
    ? trashed
    : ofKind.filter((t) => (matches ? !t.trashedAt : showArchived || !t.archived || t.id === activeTournamentId));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg tracking-wide uppercase">{matches ? 'Matches' : 'Tournaments'}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" icon={RefreshCw} onClick={load} busy={busy} aria-label="Refresh list" />
          {onHistory && (
            <Button size="sm" icon={BarChart3} onClick={onHistory}>
              History &amp; stats
            </Button>
          )}
          {onPractice && (
            <Button size="sm" icon={Dumbbell} onClick={onPractice}>
              Practice
            </Button>
          )}
          {onFfa && (
            <Button size="sm" icon={Users} onClick={onFfa}>
              Free-for-all
            </Button>
          )}
          <Button size="sm" variant="primary" icon={Plus} onClick={onCreate}>
            {matches ? 'New match' : 'New Tournament'}
          </Button>
        </div>
      </div>

      {matches ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button size="sm" variant="ghost" icon={showTrash ? RotateCcw : Trash2} onClick={() => setShowTrash(!showTrash)}>
            {showTrash ? 'Back to matches' : `Trash (${trashed.length})`}
          </Button>
          <label className="flex items-center gap-2 text-sm text-text-muted">
            Auto-trash fun matches
            <Select
              className="w-auto!"
              value={autoDays}
              onChange={(e) => {
                localStorage.setItem(AUTO_KEY, e.target.value);
                setAutoDays(Number(e.target.value));
              }}
            >
              <option value={0}>never</option>
              {[30, 90, 180].map((d) => <option key={d} value={d}>after {d} days</option>)}
            </Select>
          </label>
        </div>
      ) : (
        <Toggle label="Show archived" checked={showArchived} onChange={setShowArchived} />
      )}
      {showTrash && <p className="text-sm text-text-muted">Matches here do not count in the stats and are removed for good after {TRASH_DAYS} days.</p>}
      {error && <Notice tone="danger">{error}</Notice>}
      {items && visible.length === 0 && (
        <div className="surface p-6 text-center text-sm text-text-muted">No {matches ? 'matches' : 'tournaments'} yet.</div>
      )}

      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((t) => {
          const live = t.id === activeTournamentId;
          return (
            <li key={t.id} className={`surface flex flex-col gap-3 p-4 ${t.id === selectedId ? 'border-accent-gold' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-display text-lg">{t.isFfa ? t.name.replace(/^Free-for-all: /, '') : t.name}</p>
                  {!matches && <p className="truncate font-mono text-xs text-text-muted">{t.id}</p>}
                  <p className="text-xs text-text-muted">{matches ? `Played ${fmt(t.createdAt)}` : `Updated ${fmt(t.updatedAt)}`}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {live && <Badge tone="success">LIVE</Badge>}
                  {t.isFfa && <Badge>Free-for-all</Badge>}
                  {t.isTest && <Badge tone="gold">TEST</Badge>}
                  {matches && isBotMatchId(t.id) && <Badge>vs Bot</Badge>}
                  {/* Finished bot matches are synced and deleted on load, so a non-live one left here was abandoned. */}
                  {matches && isBotMatchId(t.id) && !live && <Badge tone="warning">Unfinished</Badge>}
                  {matches && !isBotMatchId(t.id) && (
                    // Not while live: the scorer is saving the same match.
                    <button type="button" disabled={live || busy} title={live ? 'Stop Live first to change this' : 'Switch between ranked and fun'} onClick={() => act(() => api.setMatchMeta(hostToken!, t.id, { ranked: !t.ranked }))}>
                      <Badge tone={t.ranked ? 'gold' : undefined}>{t.ranked ? 'Ranked' : 'Fun'}</Badge>
                    </button>
                  )}
                  {t.archived && <Badge>Archived</Badge>}
                </div>
              </div>
              {showTrash ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" icon={RotateCcw} busy={busy} onClick={() => act(() => api.setMatchMeta(hostToken!, t.id, { trashedAt: null }))}>
                    Restore
                  </Button>
                  <Button size="sm" variant="danger" icon={Trash2} onClick={() => setConfirmDelete(t)}>
                    Delete forever
                  </Button>
                </div>
              ) : (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="gold" icon={FolderOpen} onClick={() => onOpen(t.id)}>
                  Manage
                </Button>
                {onRematch && (
                  <Button size="sm" icon={Repeat} busy={busy} onClick={() => act(() => onRematch(t.id))}>
                    Rematch
                  </Button>
                )}
                {live ? (
                  <Button size="sm" icon={Radio} onClick={() => act(() => api.setActiveTournament(hostToken!, null))}>
                    Stop Live
                  </Button>
                ) : (
                  <Button size="sm" icon={Radio} onClick={() => act(() => api.setActiveTournament(hostToken!, t.id))}>
                    Set Live
                  </Button>
                )}
                {!matches && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={t.archived ? ArchiveRestore : Archive}
                  onClick={() => act(() => api.updateTournamentMeta(hostToken!, t.id, { archived: !t.archived }))}
                >
                  {t.archived ? 'Unarchive' : 'Archive'}
                </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Trash2}
                  aria-label={matches ? `Move ${t.name} to trash` : `Delete ${t.name}`}
                  onClick={() =>
                    matches
                      ? void act(async () => {
                          if (live) await api.setActiveTournament(hostToken!, null);
                          await api.setMatchMeta(hostToken!, t.id, { trashedAt: Date.now() });
                        })
                      : setConfirmDelete(t)
                  }
                />
              </div>
              )}
            </li>
          );
        })}
      </ul>

      {confirmDelete && (
        <Modal
          title={`Delete ${noun}`}
          onClose={() => setConfirmDelete(null)}
          footer={
            <>
              <Button onClick={() => setConfirmDelete(null)}>Cancel</Button>
              <Button
                variant="danger"
                icon={Trash2}
                disabled={!matches && typed.trim() !== confirmDelete.name}
                busy={busy}
                onClick={async () => {
                  await act(() => api.deleteTournament(hostToken!, confirmDelete.id));
                  setConfirmDelete(null);
                  setTyped('');
                }}
              >
                Delete forever
              </Button>
            </>
          }
        >
          {matches ? (
            <p>This permanently deletes <strong>{confirmDelete.name}</strong> and its scores. It cannot be undone.</p>
          ) : (
          <>
          <p className="mb-3">
            This permanently deletes <strong>{confirmDelete.name}</strong> including all scores, rosters and photos. Archive it instead if
            you might want it back.
          </p>
          <TextInput aria-label="Type the tournament name to confirm" placeholder={confirmDelete.name} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </>
          )}
        </Modal>
      )}
    </div>
  );
}
