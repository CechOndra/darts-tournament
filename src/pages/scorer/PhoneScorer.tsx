import { Maximize, Menu } from 'lucide-react';
import { FullscreenButton } from '../../components/StatusIndicators.tsx';
import { useFullscreen } from '../../hooks/useTransport.ts';
import { useEffect, useState, type ReactNode } from 'react';
import { Button, Modal } from '../../components/ui.tsx';
import type { MatchView } from '../../engine/match.ts';
import { teamName } from '../../engine/selectors.ts';
import type { TournamentState } from '../../engine/state.ts';
import type { Side } from '../../engine/types.ts';

const PHONE = '(max-width: 767px)';

/** Phone-sized screen (narrower than a tablet): the scorer switches to its phone layout. */
export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(() => typeof matchMedia === 'function' && matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = matchMedia(PHONE);
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}

/** One-line top bar; every other control lives behind the menu button. */
export function PhoneBar({ title, children, extra }: { title: string; children: ReactNode; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-border-subtle px-2 pt-[env(safe-area-inset-top)]">
      <p className="min-w-0 flex-1 truncate font-display text-sm font-bold tracking-wide uppercase">{title}</p>
      {extra}
      <Button size="sm" icon={Menu} aria-label="Scorer controls" onClick={() => setOpen(true)} />
      {open && (
        <Modal title="Controls" onClose={() => setOpen(false)}>
          {/* Labels that hide on small screens are shown in here. */}
          <div className="flex flex-wrap gap-2 [&_.hidden]:inline" onClick={(e) => (e.target as HTMLElement).closest('button') && setOpen(false)}>
            {children}
          </div>
        </Modal>
      )}
    </header>
  );
}

/** Both sides in one short row: name, legs, the big remaining score, average. */
export function PhoneScoreboard({ state, view }: { state: TournamentState; view: MatchView }) {
  const side = (s: Side) => {
    const active = view.turn?.side === s;
    const remaining = active ? view.turn!.remaining : view.currentLeg.remaining[s];
    const last = [...view.currentLeg.visits].reverse().find((v) => v.side === s && v.complete);
    return (
      <div key={s} className={`min-w-0 flex-1 rounded-lg border px-3 py-2 ${active ? 'border-accent-gold bg-accent-gold/10 shadow-[0_0_0_1px_var(--accent-gold)]' : 'border-border-subtle bg-bg-elevated/40'}`}>
        <div className="flex items-baseline justify-between gap-2">
          <p className="min-w-0 truncate font-display text-sm font-bold uppercase">{teamName(state, view.teamIds[s])}</p>
          {view.legsToWin > 1 && <span className="shrink-0 font-display text-sm font-bold text-accent-gold">{view.legsWon[s]}</span>}
        </div>
        <p className={`font-display text-5xl leading-tight font-bold tabular-nums ${active ? 'text-text-primary' : 'text-text-muted'}`}>{remaining}</p>
        <p className="truncate text-[11px] text-text-muted">
          Avg {view.stats[s].average.toFixed(1)}
          {last ? ` · last ${last.bust ? 'BUST' : last.scored}` : ''}
        </p>
      </div>
    );
  };
  return <div className="flex shrink-0 gap-2">{(['home', 'away'] as const).map(side)}</div>;
}

/** Opened from the home-screen icon: already without the browser bar. */
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * Fullscreen where the browser allows it (Android). iPhone Safari has no fullscreen for web pages:
 * the button explains Add to Home Screen instead, which opens the app without the browser bar.
 */
export function PhoneFullscreen() {
  const { supported } = useFullscreen();
  const [tip, setTip] = useState(false);
  if (supported) return <FullscreenButton />;
  if (standalone()) return null;
  return (
    <>
      <Button size="sm" icon={Maximize} aria-label="Full screen" onClick={() => setTip(true)} />
      {tip && (
        <Modal title="Full screen on iPhone" onClose={() => setTip(false)}>
          <ol className="list-decimal space-y-2 pl-5">
            <li>Tap the Share button in Safari (the square with the arrow).</li>
            <li>Choose <strong>Add to Home Screen</strong>.</li>
            <li>Open Darts Live from the new icon: the scorer runs without the browser bar.</li>
          </ol>
        </Modal>
      )}
    </>
  );
}
