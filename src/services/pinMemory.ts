/**
 * The server keeps only a hash of each scorer PIN, so it cannot be shown again. The admin's own
 * browser remembers the ones it set, so "Show PIN" works on that computer only.
 * shortcut: plain text in localStorage of the host's browser, fine for a 4-digit door code; upgrade if PINs ever protect more.
 */
const key = (tournamentId: string) => `darts.pin.${tournamentId}`;

export function rememberPin(tournamentId: string, pin: string): void {
  try {
    localStorage.setItem(key(tournamentId), pin);
  } catch {
    // private mode: the admin simply has to rotate instead
  }
}

export function recallPin(tournamentId: string): string | null {
  try {
    return localStorage.getItem(key(tournamentId));
  } catch {
    return null;
  }
}
