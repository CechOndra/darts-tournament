import type { RenderCard, RenderOptions } from './power-card.js';
export function playReveal(
  card: RenderCard,
  opts?: RenderOptions & { hold?: number; gsap?: unknown; onDone?: () => void; backColor?: string;
    anim?: 'reveal' | 'case' | 'pack'; fx?: string; fxK?: number; smoke?: boolean; pool?: RenderCard[]; weights?: Record<string, number>; styleFor?: (card: RenderCard) => Pick<RenderOptions, 'colors' | 'options'> },
): { kill: () => void };
