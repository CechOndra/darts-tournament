import { IdCard, ImagePlus, Trash2, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, Button, Notice, TeamLogo } from '../../components/ui.tsx';
import { uniqueName, type LibraryItem } from '../../engine/library.ts';
import { useControl } from '../../hooks/ControlProvider.tsx';
import { useAsyncAction } from '../../hooks/useTransport.ts';
import { describeControlError } from '../../services/control/index.ts';
import { compressAvatarFromBust, compressFutPhoto, compressLogo } from '../../services/media/photoCompressor.ts';
import { createId } from '../../services/transport/ids.ts';
import { PhotoHelp } from './PhotoHelp.tsx';
import { CommitInput } from './sections/RosterSection.tsx';

export const describeLibraryError = (err: unknown) => {
  const message = describeControlError(err);
  return /library_(list|put|delete)/.test(message) ? 'The database has no library yet: run supabase/schema.sql again in Supabase > SQL Editor.' : message;
};

function ItemRow({ item, onSave, onDelete, onError }: { item: LibraryItem; onSave: (i: LibraryItem) => void; onDelete: () => void; onError: (m: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const isTeam = item.kind === 'TEAM';

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      onSave(
        isTeam
          ? { ...item, logoDataUrl: await compressLogo(file) }
          : { ...item, futPhotoDataUrl: await compressFutPhoto(file), avatarDataUrl: await compressAvatarFromBust(file) },
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <li className="surface-elevated flex items-center gap-2 p-2">
      {isTeam ? <TeamLogo name={item.name} src={item.logoDataUrl ?? null} size={44} /> : <Avatar name={item.name} src={item.avatarDataUrl ?? null} size={44} />}
      <div className="min-w-0 flex-1 space-y-1">
        <CommitInput aria-label={`Name of ${item.name}`} value={item.name} maxLength={40} className="min-h-9!" onCommit={(name) => name.trim() && onSave({ ...item, name: name.trim() })} />
        {!isTeam && (
          <CommitInput aria-label={`Nickname of ${item.name}`} value={item.nickname ?? ''} placeholder="Nickname" maxLength={16} className="min-h-9! text-sm" onCommit={(nickname) => onSave({ ...item, nickname: nickname.trim() })} />
        )}
      </div>
      <Button size="sm" icon={isTeam ? ImagePlus : IdCard} aria-label={`Upload ${isTeam ? 'logo' : 'player photo'} for ${item.name}`} title={isTeam ? 'Upload logo' : 'Upload player photo (head and shoulders)'} onClick={() => fileRef.current?.click()}>
        {isTeam ? 'Logo' : 'Photo'}
      </Button>
      <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${item.name} from the library`} onClick={() => window.confirm(`Delete ${item.name} from the library? Tournaments keep their copy.`) && onDelete()} />
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
    </li>
  );
}

/** Players and teams to reuse in new tournaments. */
export function LibrarySection() {
  const { api, hostToken } = useControl();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const { error, run } = useAsyncAction();
  const [fileError, setFileError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (hostToken) void run(async () => setItems(await api.listLibrary(hostToken)), describeLibraryError);
  }, [api, hostToken, run]);
  useEffect(load, [load]);

  const act = (fn: (token: string) => Promise<void>) => {
    if (!hostToken) return;
    setFileError(null);
    void run(async () => {
      await fn(hostToken);
      setItems(await api.listLibrary(hostToken));
    }, describeLibraryError);
  };
  const save = (item: LibraryItem) => {
    const taken = items.filter((i) => i.kind === item.kind && i.id !== item.id).map((i) => i.name);
    act((t) => api.saveLibrary(t, [{ ...item, name: uniqueName(item.name, taken) }]));
  };
  const byName = [...items].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <details className="surface p-4">
      <summary className="cursor-pointer font-display text-lg tracking-wide uppercase">Player and team library ({items.length})</summary>
      <div className="mt-3 space-y-4">
        <PhotoHelp />
        {(error || fileError) && <Notice tone="danger">{error || fileError}</Notice>}
        {(['PLAYER', 'TEAM'] as const).map((kind) => (
          <div key={kind} className="space-y-2">
            <Button size="sm" icon={kind === 'PLAYER' ? UserPlus : Users} onClick={() => save({ id: createId('lib'), kind, name: kind === 'PLAYER' ? 'New player' : 'New team' })}>
              {kind === 'PLAYER' ? 'Add player' : 'Add team'}
            </Button>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {byName.filter((i) => i.kind === kind).map((i) => (
                <ItemRow key={i.id} item={i} onSave={save} onDelete={() => act((t) => api.deleteLibraryItem(t, i.id))} onError={setFileError} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}
