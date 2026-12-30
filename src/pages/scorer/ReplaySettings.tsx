import { useEffect, useState } from 'react';
import { layouts, replayTiles, type Layout, type Corner } from '../../services/replayLayout.ts';

type CompositionProps = {
  layout: Layout;
  corner: Corner;
  change: (layout: Layout, corner: Corner) => void;
};

export function Composition({ layout, corner, change }: CompositionProps) {
  return <div className="space-y-2">
    <div role="group" aria-label="Recording layout" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {(Object.keys(layouts) as Layout[]).map(item =>
        <button key={item} type="button" aria-pressed={layout === item} onClick={() => change(item, corner)}
          className={'flex flex-col items-center gap-1 rounded-lg border-2 px-1 py-2 text-xs font-bold ' +
            (layout === item ? 'border-border-strong bg-accent-primary text-on-primary' : 'border-border-subtle bg-bg-surface')}>
          <svg width="64" height="36" viewBox="0 0 1280 720" className="rounded" aria-hidden>
            <rect width="1280" height="720" fill="#19222f" />
            {replayTiles(item, corner, true, true).map(({ source, x, y, w, h }) =>
              <g key={source}>
                <rect x={x} y={y} width={w} height={h} fill={source === 'board' ? '#ffd465' : '#98d6f8'} stroke="#141414" strokeWidth="30" />
                <text x={x+w/2} y={y+h/2} dy=".35em" textAnchor="middle" fill="#141414" fontSize={Math.min(h * .74, 320)}>
                  {source === 'board' ? 'B' : 'P'}
                </text>
              </g>)}
          </svg>
          {layouts[item]}
        </button>)}
    </div>
    {(layout === 'boardMain' || layout === 'playerMain') &&
      <label className="flex items-center gap-2 font-semibold">Inset position
        <select className="min-w-0 rounded-md bg-bg-elevated p-2" value={corner} onChange={e => change(layout, e.target.value as Corner)}>
          <option value="BR">Bottom right</option><option value="BL">Bottom left</option>
          <option value="TR">Top right</option><option value="TL">Top left</option>
        </select>
      </label>}
  </div>;
}

/** Shows that the chosen microphone hears something. */
export function MicLevel({ level }: { level: () => number }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setNow(level()), 100);
    return () => clearInterval(timer);
  }, [level]);
  return <label className="flex items-center gap-2 text-xs">Microphone level
    <meter className="flex-1" min={0} max={1} value={now} />
  </label>;
}

interface FocusSettings { focusMode?: string; focusDistance?: number }
interface FocusCapabilities { focusMode?: string[]; focusDistance?: { min: number; max: number; step: number } }

export function PlayerFocus({ track }: { track: MediaStreamTrack }) {
  const caps = (track.getCapabilities?.() ?? {}) as FocusCapabilities;
  const [settings, setSettings] = useState<FocusSettings>(() => track.getSettings() as FocusSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const range = caps.focusDistance;
  const modes = caps.focusMode ?? [];
  if (!modes.includes('manual') || !modes.includes('continuous')) {
    return <p className="text-xs text-text-muted">This camera and browser do not expose an autofocus switch.</p>;
  }
  async function apply(request: FocusSettings) {
    setBusy(true);
    setError('');
    try {
      // Send focus alone. Some browsers ignore optional constraints alongside the capture format.
      const exact = {
        focusMode: { exact: request.focusMode },
        ...(request.focusDistance === undefined ? {} : { focusDistance: { exact: request.focusDistance } }),
      };
      for (const constraints of [exact as MediaTrackConstraints, { advanced: [request as MediaTrackConstraintSet] }]) {
        if (track.readyState !== 'live') return;
        try { await track.applyConstraints(constraints); }
        catch { continue; }
        // Some drivers report the old settings for the first few frames.
        for (let attempt = 0; attempt <= 6; attempt++) {
          if (attempt) await new Promise(resolve => setTimeout(resolve, 100));
          if (track.readyState !== 'live') return;
          const actual = track.getSettings() as FocusSettings;
          if (actual.focusMode === request.focusMode && (request.focusDistance === undefined ||
            (actual.focusDistance !== undefined && Math.abs(actual.focusDistance - request.focusDistance) <= (range?.step || 0.01) / 2))) {
            setSettings(actual);
            return;
          }
        }
      }
      const actual = track.getSettings() as FocusSettings;
      setSettings(actual);
      setError(actual.focusMode === 'continuous' ? 'Autofocus is still on. Try manual focus in the webcam settings.'
        : actual.focusMode === 'manual' ? 'Manual focus is on. The camera did not confirm the change.'
        : 'Focus status unavailable. Check the preview or webcam settings.');
    } catch { setError('Focus change unavailable. Check your webcam controls.'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-1">
    <label className="flex items-center gap-2 font-semibold">Player focus
      <select className="rounded-md bg-bg-elevated p-2" disabled={busy} value={settings.focusMode ?? ''}
        onChange={e => void apply({ focusMode: e.target.value })}>
        {!['manual', 'continuous'].includes(settings.focusMode ?? '') && <option value={settings.focusMode ?? ''} disabled>Camera default</option>}
        <option value="continuous">Autofocus</option>
        <option value="manual">Manual</option>
      </select>
    </label>
    {settings.focusMode === 'manual' && range && range.max > range.min &&
      <label className="flex items-center gap-3">Focus distance
        <input type="range" min={range.min} max={range.max} step={range.step || 'any'} disabled={busy}
          value={settings.focusDistance ?? range.min}
          onChange={e => void apply({ focusMode: 'manual', focusDistance: e.target.valueAsNumber })} />
      </label>}
    {busy && <p role="status" className="text-xs">Checking focus…</p>}
    {error && <p role="status">{error}</p>}
  </div>;
}
