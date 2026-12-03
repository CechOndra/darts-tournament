import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import { CARD_BY_ID, CARD_TYPES, type CardTypeId } from '../../engine/cardCatalog.ts';
import type { CardSettings } from '../../engine/types.ts';
import { playReveal } from '../../powercards/reveal.js';
import { cardFace } from './cardView.ts';
import { PowerCard } from './PowerCard.tsx';

/** A card that opens full screen (spin, holo tilt, puff) when tapped. */
export function ZoomCard({ id, settings, size = 'sm', short }: { id: CardTypeId; settings: CardSettings; size?: 'sm' | 'md'; short?: boolean }) {
  const running = useRef<{ kill: () => void } | null>(null);
  useEffect(() => () => running.current?.kill(), []);
  const open = () => {
    const { card, style } = cardFace(settings, id);
    const others = CARD_TYPES.filter((c) => settings.config?.[c.id]?.enabled !== false).map((c) => cardFace(settings, c.id));
    running.current = playReveal(card, {
      gsap,
      // Stays up for reading until tapped (a day, in effect "no timer").
      hold: 86_400,
      look: style.look,
      colors: style.colors,
      options: style.options,
      backColor: style.back,
      anim: settings.style?.anim,
      fx: settings.style?.fx ?? 'none',
      fxK: settings.style?.fxK,
      smoke: settings.style?.smoke,
      pool: others.map((o) => o.card),
      styleFor: (c) => others.find((o) => o.card.name === c.name)?.style ?? {},
    });
  };
  return (
    // touch-auto: the renderer's pan-x would stop the page from scrolling when a swipe starts on a card.
    <div
      role="button"
      tabIndex={0}
      aria-label={`Show ${CARD_BY_ID[id].name} full screen`}
      className="cursor-pointer rounded-lg focus-visible:ring-2 focus-visible:ring-accent-gold [&_.pc-card]:!touch-auto"
      onClick={open}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        open();
      }}
    >
      <PowerCard id={id} settings={settings} size={size} short={short} />
    </div>
  );
}
