import { type SyntheticEvent, useState } from 'react';

/**
 * A picture that takes the place of something drawn, such as a station's letters under its logo.
 * `ready` is true once it can be painted at once; `failed`, when it never will be.
 *
 * Loaded is not enough: the browser has the file then, but may still have to decode it, and a
 * square whose letters are gone already is blank for as long as that takes. So this waits for
 * `decode()`; and `decoding="sync"` has the browser paint the picture together with the change
 * that takes the letters away.
 */
export function usePicture(src: string | null) {
  // Kept with its address, so that an answer for the picture before this one counts for nothing.
  const [seen, setSeen] = useState<{ src: string; ok: boolean } | null>(null);
  const known = src !== null && seen?.src === src ? seen : null;
  return {
    ready: known?.ok === true,
    failed: known?.ok === false,
    /** For the <img> itself, which must be on the page (it may be hidden) before it is ready. */
    img: {
      decoding: 'sync' as const,
      onLoad: async ({ currentTarget }: SyntheticEvent<HTMLImageElement>) => {
        if (src === null) return;
        const ok = await currentTarget.decode().then(
          () => true,
          () => false,
        );
        setSeen({ src, ok });
      },
      onError: () => {
        if (src !== null) setSeen({ src, ok: false });
      },
    },
  };
}
