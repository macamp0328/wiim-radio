// A page that loads itself again (`useFreshPage`) is nobody coming back, so it starts no sound
// (#297). It says so in the tab's own storage, and the next page reads it once.
export const RELOAD_KEY = 'fresh-reload';

export function markReload(): void {
  try {
    window.sessionStorage.setItem(RELOAD_KEY, '1');
  } catch {
    // useFreshPage does not reload without storage
  }
}

/** Was this load the page's own doing? Forgets the note, so the next load is the person's. */
export function takeReload(): boolean {
  try {
    const noted = window.sessionStorage.getItem(RELOAD_KEY) !== null;
    window.sessionStorage.removeItem(RELOAD_KEY);
    return noted;
  } catch {
    return false;
  }
}
