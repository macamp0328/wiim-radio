import { act } from '@testing-library/react';

/**
 * Does something that leads to a new address, and waits until the page has moved there.
 *
 * It waits for the address change itself, never for a length of time: jsdom follows a link in one
 * task and tells the page in another, so on a busy machine a timer can end between the two.
 */
export async function toNewAddress(go: () => void): Promise<void> {
  await act(async () => {
    const from = window.location.hash;
    await new Promise<void>((resolve) => {
      window.addEventListener('hashchange', function heard() {
        if (window.location.hash === from) return; // a late one, from the test before
        window.removeEventListener('hashchange', heard);
        resolve();
      });
      go();
    });
  });
}
