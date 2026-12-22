// What the side panel shows when the address names no screen: the map or the guide. The choice is
// remembered on the device, the way the data layer remembers House or This phone (localStorage,
// and a browser that refuses it is the same as one with nothing stored).
export type View = 'map' | 'guide';

export const VIEW_KEY = 'wide-side';

export const isView = (name: unknown): name is View => name === 'map' || name === 'guide';

/** The remembered view. Map first: it is what an unset or unreadable device shows. */
export function readView(): View {
  try {
    const kept = globalThis.localStorage?.getItem(VIEW_KEY);
    return isView(kept) ? kept : 'map';
  } catch {
    return 'map';
  }
}

export function writeView(view: View): void {
  try {
    globalThis.localStorage?.setItem(VIEW_KEY, view);
  } catch {
    // storage that will not answer is the same as none: the choice lasts as long as the page
  }
}
