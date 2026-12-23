import type { KeypadLayout } from '../../engine/types.ts';

/** Practice while playing fills the screen, so score and keypad fit without scrolling. A phone on its side gets them next to each other. */
export const PLAY_SCREEN = 'touch-route fixed inset-0 z-40 flex flex-col gap-2 overflow-y-auto overscroll-contain bg-bg-primary p-2 sm:gap-4 sm:p-4 short:flex-row short:gap-2 short:p-2';
export const PLAY_TOP = 'shrink-0 space-y-2 sm:space-y-4 short:w-1/2 short:space-y-2 short:overflow-y-auto';
export const PLAY_KEYPAD = 'flex min-h-0 flex-1 justify-center gap-4 pb-1';

/** Every key stays at least a fingertip high; below this the screen scrolls instead. */
export const keypadHeight = (layout: KeypadLayout) => ({ minHeight: layout === 'MODIFIER' ? '19.75rem' : layout === 'COLUMNS' ? '35.5rem' : '22.75rem' });
