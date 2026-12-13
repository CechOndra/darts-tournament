import { useEffect } from 'react';
import { DEFAULT_THEME, readableOn, THEME_BY_ID, type ThemeSettings } from '../engine/themes.ts';

const ACCENT_VARS = ['--accent-gold', '--accent-primary', '--accent-primary-hover', '--accent-gold-text', '--text-inverse', '--on-primary', '--coin-face', '--fut-icon-accent', '--accent-secondary', '--bg-primary', '--bg-surface', '--bg-elevated', '--bg-overlay', '--text-primary', '--text-muted', '--border-subtle', '--surface-border', '--border-strong', 'color-scheme'];

/** Apply a theme to the whole document (html[data-theme] + optional main color). */
export function applyTheme(theme: ThemeSettings | undefined): void {
  const t = theme ?? DEFAULT_THEME;
  const root = document.documentElement;
  const def = THEME_BY_ID[t.preset] ?? THEME_BY_ID.classic;
  if (def.id === 'classic') delete root.dataset.theme;
  else root.dataset.theme = def.id;
  for (const v of ACCENT_VARS) root.style.removeProperty(v);
  if (t.accent) {
    const on = readableOn(t.accent);
    root.style.setProperty('--accent-gold', t.accent);
    root.style.setProperty('--accent-primary', t.accent);
    root.style.setProperty('--accent-primary-hover', `color-mix(in srgb, ${t.accent} 82%, white)`);
    // Light themes need a darker shade when the color is used as text.
    root.style.setProperty('--accent-gold-text', def.light ? `color-mix(in srgb, ${t.accent} 55%, black)` : t.accent);
    root.style.setProperty('--text-inverse', on);
    root.style.setProperty('--on-primary', on);
    root.style.setProperty('--coin-face', t.accent);
    root.style.setProperty('--fut-icon-accent', t.accent);
  }
  if (t.secondary) {
    root.style.setProperty('--accent-secondary', t.secondary);
  }
  if (t.background) {
    const bg = t.background;
    const text = readableOn(bg) === '#141414' ? '#141414' : '#f8fafc';
    const dark = text !== '#141414';
    root.style.setProperty('--bg-primary', bg);
    root.style.setProperty('--bg-surface', dark ? `color-mix(in srgb, ${bg} 88%, white)` : `color-mix(in srgb, ${bg} 30%, white)`);
    root.style.setProperty('--bg-elevated', dark ? `color-mix(in srgb, ${bg} 80%, white)` : `color-mix(in srgb, ${bg} 90%, black)`);
    root.style.setProperty('--bg-overlay', `color-mix(in srgb, ${bg} 94%, transparent)`);
    root.style.setProperty('--text-primary', text);
    root.style.setProperty('--text-muted', `color-mix(in srgb, ${text} 70%, ${bg})`);
    root.style.setProperty('--border-subtle', `color-mix(in srgb, ${text} 18%, ${bg})`);
    root.style.setProperty('--surface-border', def.id === 'pop' ? text : `color-mix(in srgb, ${text} 18%, ${bg})`);
    root.style.setProperty('--border-strong', def.id === 'pop' ? text : `color-mix(in srgb, ${text} 35%, ${bg})`);
    root.style.setProperty('color-scheme', dark ? 'dark' : 'light');
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg-primary').trim() || '#0b0f17');
}

/** Keep the document theme in sync with the tournament's theme setting. */
export function useThemeSync(theme: ThemeSettings | undefined): void {
  const preset = theme?.preset;
  const accent = theme?.accent;
  const secondary = theme?.secondary;
  const background = theme?.background;
  useEffect(() => {
    applyTheme(preset ? { preset, accent: accent ?? null, secondary: secondary ?? null, background: background ?? null } : undefined);
    // Leaving the tournament goes back to the default theme instead of keeping this one.
    return () => applyTheme(undefined);
  }, [preset, accent, secondary, background]);
}
