// What is being changed right now: a request that changes something (a save, a switch, a preset write,
// the password) or the phone's share sheet. The page is never loaded afresh in the middle of one
// (shell/useFreshPage.ts). The `client` and `share` count themselves here; the keys' own busy look is
// not enough, since a deck key stops looking busy when the song changes under it.
let open = 0;

/** Count one change as under way. Call what it returns when it has ended. */
export function beginChange(): () => void {
  open++;
  return () => {
    open--;
  };
}

export const changing = (): boolean => open > 0;
