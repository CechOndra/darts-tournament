import { Toggle } from '../../../components/ui.tsx';
import { DART_SOUND_LABEL } from '../../../engine/dartSounds.ts';
import { memeSettings } from '../../../engine/memes.ts';
import type { TournamentState } from '../../../engine/state.ts';
import { DART_SOUND_KINDS, type VisibilitySettings } from '../../../engine/types.ts';
import { useDispatch } from '../../../hooks/TransportProvider.tsx';

/** Quick on/off switches for the night (apply instantly on every device). */
export function LiveSwitches({ state }: { state: TournamentState }) {
  const dispatch = useDispatch();
  const v = state.settings.visibility;
  const set = (patch: Partial<VisibilitySettings>) => void dispatch({ type: 'UPDATE_VISIBILITY', patch }, { persist: 'immediate' });
  const memes = memeSettings(state);
  return (
    <div className="divide-y divide-border-subtle">
      <Toggle label="Win song" description="Plays when a match or game is won." checked={v.winSong !== false} onChange={(winSong) => set({ winSong })} />
      <Toggle label="Game-on sound" description="Plays when the match starts." checked={v.gameOn !== false} onChange={(gameOn) => set({ gameOn })} />
      <Toggle label="Leg-win sound" description="A short sound when a leg is won but the match goes on." checked={v.legSong !== false} onChange={(legSong) => set({ legSong })} />
      <Toggle
        label="Score caller"
        description="The stage announces every visit like a TV caller (One hundred and eighty!). Uses the stage PC's built-in voice."
        checked={v.scoreCaller === true}
        onChange={(scoreCaller) => set({ scoreCaller })}
      />
      <Toggle
        label="Caller: you require..."
        description="Also calls the finish for the next thrower, e.g. Anna, you require 40. After a referee clip it only follows if this is switched on."
        checked={v.callRequire !== false}
        disabled={v.scoreCaller !== true}
        onChange={(callRequire) => set({ callRequire })}
      />
      <Toggle label="Caller: next player" description="Names who throws next after each visit (not when you require already does)." checked={v.callNext !== false} disabled={v.scoreCaller !== true} onChange={(callNext) => set({ callNext })} />
      {v.soundboardFeature !== false && (
        <Toggle
          label="Crowd buttons"
          description="Temporarily mute the guests' soundboard (the tab stays, buttons are locked)."
          checked={v.soundboardEnabled !== false}
          onChange={(soundboardEnabled) => set({ soundboardEnabled })}
        />
      )}
      <Toggle
        label="Memes on the stage"
        checked={memes.enabled}
        onChange={(enabled) => void dispatch({ type: 'UPDATE_MEME_SETTINGS', patch: { enabled } }, { persist: 'immediate' })}
      />
      <div className="space-y-1 py-2">
        <p className="text-sm font-semibold">Dart sounds</p>
        <p className="text-xs text-text-muted">A short, quiet sound for each dart. Plays on the stage, or on a tablet with its Sound switched on. A meme on the last dart of a visit goes first.</p>
        {DART_SOUND_KINDS.map((k) => (
          <Toggle
            key={k}
            label={DART_SOUND_LABEL[k].name}
            description={DART_SOUND_LABEL[k].description}
            checked={v.dartSounds?.includes(k) === true}
            onChange={(on) => set({ dartSounds: on ? [...(v.dartSounds ?? []), k] : (v.dartSounds ?? []).filter((x) => x !== k) })}
          />
        ))}
      </div>
      <Toggle label="Small join QR on the stage" checked={v.showJoinQr !== false} onChange={(showJoinQr) => set({ showJoinQr })} />
    </div>
  );
}
