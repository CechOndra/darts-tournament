import { use, useEffect, useRef, useState } from 'react';
import { calloutKey } from '../../engine/caller.ts';
import { hasCallout, playCalloutClip } from '../../services/audio/caller.ts';
import { ffaView } from '../../engine/ffa.ts';
import type { MatchView } from '../../engine/match.ts';
import { detectMeme, MEME_BY_ID, MEMES, memeSettings, type MemeId } from '../../engine/memes.ts';
import type { TournamentState } from '../../engine/state.ts';
import { useTransportContext } from '../../hooks/TransportProvider.tsx';
import { MEME_TEST_EVENT, memeImage, pickVariant, playMemeAudio, warmMemes } from '../../services/memeAssets.ts';
import { ReplayPlaying } from './StageReplay.tsx';

/** Shows the meme for the visit that just finished (bottom-right, score stays readable). */
export function MemeOverlay({ state, view }: { state: TournamentState; view: MatchView | null }) {
  const { transport } = useTransportContext();
  const replaying = use(ReplayPlaying);
  const settings = memeSettings(state);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  useEffect(() => void warmMemes(MEMES.map((m) => m.file)), []);
  const [shown, setShown] = useState<{ id: MemeId; url: string | null; key: number; left: number; checkout: boolean } | null>(null);

  const show = (id: MemeId, quiet = false, checkout = false) => {
    const def = MEME_BY_ID[id];
    const s = settingsRef.current;
    void pickVariant(def.file).then((name) => {
      void memeImage(name).then((url) => setShown({ id, url, key: Date.now(), left: Math.max(1, s.seconds) * 1000, checkout }));
      if (!quiet) void playMemeAudio(name, def.caption, s.speech);
    });
  };

  // New finished visit -> maybe a meme (never on first render / reconnect).
  const v = view?.lastCompletedVisit ?? null;
  const ffaDone = state.ffa ? ffaView(state.ffa).lastCompleted : null;
  const done = ffaDone ? { visit: ffaDone.visit, leg: { visits: ffaDone.leg } } : v && view ? { visit: v, leg: view.legs[v.legIndex] ?? view.currentLeg } : null;
  const key = done ? `${state.ffa ? 'ffa' : view?.match.id}-${done.visit.legIndex}-${done.visit.visitIndex}-${done.visit.darts.length}` : '';
  const prev = useRef<string | null>(null);
  useEffect(() => {
    const before = prev.current;
    prev.current = key;
    if (before === null || before === key || !done) return;
    const s = settingsRef.current;
    // Tennis, Killer and the monster game have their own (TennisOverlay, FxOverlay).
    if (!s.enabled || ffaDone?.visit.tennis || ffaDone?.visit.events) return;
    const id = detectMeme(done.leg, done.visit, s);
    if (id && !s.off.includes(id)) {
      // A referee clip for this score (when the caller is on) speaks for itself: the meme's own sound would talk over it.
      const key = calloutKey(done.visit, ffaDone ? !!ffaDone.visit.matchShot : !!view?.winner);
      // A checkout meme is always silent: the leg or win sound plays.
      if (done.visit.checkout) show(id, true, true);
      else void (state.settings.visibility.scoreCaller !== false ? (ffaDone?.visit.call ? Promise.resolve(true) : hasCallout(key)) : Promise.resolve(false)).then((quiet) => show(id, quiet));
      // The 180 meme has no sound of its own: it uses the 180 callout (the caller plays it when it is on, so never twice).
      if (id === 'MAXIMUM' && state.settings.visibility.scoreCaller === false) void playCalloutClip('180');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Admin "Test on stage".
  useEffect(
    () =>
      transport.onLiveEvent((e) => {
        if (e.type !== MEME_TEST_EVENT) return;
        const { id } = e.payload as { id: MemeId };
        if (MEME_BY_ID[id]) show(id);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transport],
  );

  useEffect(() => {
    if (!shown) return;
    // A checkout meme waits behind a replay and finishes its time afterwards; others would be about an old visit by then.
    if (replaying && shown.checkout) return;
    const from = Date.now();
    const t = setTimeout(() => setShown(null), shown.left);
    return () => {
      clearTimeout(t);
      shown.left -= Date.now() - from;
    };
  }, [shown, replaying]);

  if (!shown) return null;
  const def = MEME_BY_ID[shown.id];
  return (
    <div
      key={shown.key}
      className="pointer-events-none absolute right-6 bottom-24 z-30 w-[24rem] overflow-hidden border-[length:var(--line-width)] border-[color:var(--surface-border)] bg-bg-surface"
      style={{ borderRadius: 'var(--radius-lg)', boxShadow: 'var(--surface-shadow, 0 20px 40px rgb(0 0 0 / 0.35))' }}
    >
      {shown.url ? <img src={shown.url} alt={def.name} className="aspect-square w-full object-cover" /> : null}
      {settings.caption && <p className="px-4 py-3 text-center font-display text-3xl leading-tight tracking-wide text-text-primary uppercase">{def.caption}</p>}
    </div>
  );
}
