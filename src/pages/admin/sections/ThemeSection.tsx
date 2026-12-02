import { Check, RotateCcw } from 'lucide-react';
import { Button } from '../../../components/ui.tsx';
import type { TournamentState } from '../../../engine/state.ts';
import { DEFAULT_THEME, THEMES, type DartSlotStyle, type ThemeSettings } from '../../../engine/themes.ts';
import { useDispatch } from '../../../hooks/TransportProvider.tsx';

const SWATCHES = ['#60c5f1', '#ffd60a', '#f59e0b', '#f97316', '#e11d48', '#ec4899', '#8b5cf6', '#3b82f6', '#22c55e'];
const BG_SWATCHES = ['#fffbef', '#ffffff', '#f3f5f9', '#e8f4fb', '#fde8ef', '#0b0f17', '#0d1c14'];

const DART_SLOT_OPTIONS: [DartSlotStyle, string][] = [
  ['remaining', 'Icon on darts left (default)'],
  ['icons', 'Icon on every slot'],
  ['plain', 'Numbers only'],
];

type ColorKey = 'accent' | 'secondary' | 'background';

/** Swatches + custom picker + "theme default" for one optional color. */
function ColorRow({ label, hint, value, swatches, onChange }: { label: string; hint: string; value: string | null | undefined; swatches: string[]; onChange: (c: string | null) => void }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium tracking-wide text-text-muted uppercase">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        {swatches.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`${label} ${c}`}
            onClick={() => onChange(c)}
            className={`h-9 w-9 rounded-full border-2 ${value === c ? 'border-text-primary ring-2 ring-accent-gold' : 'border-border-strong'}`}
            style={{ background: c }}
          />
        ))}
        <input type="color" value={value ?? swatches[0]} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded border border-border-strong bg-transparent" aria-label={`Custom ${label}`} />
        {value && (
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => onChange(null)}>
            Theme default
          </Button>
        )}
      </div>
      <p className="text-xs text-text-muted">{hint}</p>
    </div>
  );
}

/** Theme presets with live preview tiles + optional main / secondary / background colors. Applies to every device. */
export function ThemeSection({ state }: { state: TournamentState }) {
  const dispatch = useDispatch();
  const theme: ThemeSettings = state.settings.theme ?? DEFAULT_THEME;
  const set = (patch: Partial<ThemeSettings>) => void dispatch({ type: 'SET_THEME', theme: { ...theme, ...patch } }, { persist: 'immediate' });
  const color = (key: ColorKey) => (c: string | null) => set({ [key]: c });

  return (
    <div className="space-y-4">
      <p className="text-sm text-text-muted">Changes colors on every screen (stage, tablet, phones, admin). Layout and game logic stay the same. Pop with light blue is the default.</p>
      <ColorRow label="Primary color" hint="Highlights and the main button color. Text on it switches between black and white automatically." value={theme.accent} swatches={SWATCHES} onChange={color('accent')} />
      <ColorRow label="Secondary color" hint="Second highlight, e.g. the Double button and success-style badges." value={theme.secondary} swatches={['#1f9d55', '#10b981', '#06b6d4', '#8b5cf6', '#ec4899', '#f97316']} onChange={color('secondary')} />
      <ColorRow label="Background color" hint="Page background. Panels and text colors adjust to it (light or dark). Pick colors with decent contrast, nothing stops dark on dark." value={theme.background} swatches={BG_SWATCHES} onChange={color('background')} />

      <div className="space-y-2">
        <p className="text-xs font-medium tracking-wide text-text-muted uppercase">Dart slots (the boxes under the score)</p>
        <div role="radiogroup" aria-label="Dart slots" className="flex flex-wrap gap-2">
          {DART_SLOT_OPTIONS.map(([id, label]) => (
            <Button key={id} size="sm" variant={(theme.dartSlots ?? 'remaining') === id ? 'primary' : 'secondary'} onClick={() => set({ dartSlots: id })}>
              {label}
            </Button>
          ))}
        </div>
        <p className="text-xs text-text-muted">Darts left show a dart icon, thrown darts show their score, so you see at a glance how many darts remain.</p>
      </div>

      <div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-2">
        {THEMES.map((t) => {
          const [bg, surface, text, accent, primary] = t.preview;
          const selected = theme.preset === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => set({ preset: t.id })}
              className={`overflow-hidden rounded-lg border-2 text-left transition ${selected ? 'border-accent-gold' : 'border-border-subtle hover:border-border-strong'}`}
            >
              {/* Mini preview painted with the theme's own colors */}
              <div className="flex h-20 items-center gap-2 p-3" style={{ background: theme.background ?? bg }}>
                <div className="flex h-full flex-1 flex-col justify-center gap-1.5 rounded-md px-2" style={{ background: surface, border: t.id === 'pop' ? '2px solid #141414' : undefined }}>
                  <span className="block h-2 w-3/4 rounded" style={{ background: text }} />
                  <span className="block h-2 w-1/2 rounded" style={{ background: theme.accent ?? accent }} />
                </div>
                <span className="h-8 w-14 rounded-full" style={{ background: theme.accent ?? primary, border: t.id === 'pop' ? '2px solid #141414' : undefined }} />
              </div>
              <div className="flex items-start gap-2 bg-bg-surface p-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{t.name}</span>
                  <span className="block text-xs text-text-muted">{t.description}</span>
                </span>
                {selected && <Check size={18} className="shrink-0 text-accent-gold" aria-hidden />}
              </div>
            </button>
          );
        })}
      </div>

      <Button icon={RotateCcw} onClick={() => void dispatch({ type: 'SET_THEME', theme: DEFAULT_THEME }, { persist: 'immediate' })}>
        Back to default (Pop, light blue)
      </Button>
    </div>
  );
}
