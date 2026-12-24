// The picture on the lock screen: the song's cover, else the station's logo, else On Air's own icon,
// so that it is never empty. A picture is only handed to the browser once it has been seen to load
// and to be big enough: Chrome shows nothing at all for one that fails.
import { useEffect, useState } from 'react';
import { safeHref } from '../../api';

export interface Picture {
  src: string;
  sizes: string;
}

/** Smaller than this and the lock screen would blow it up into a smear. */
export const SMALLEST = 128;

/** The app's own icon, which comes with the page (`public/icon-512.png`). */
export function appPicture(): Picture {
  return { src: new URL('icon-512.png', document.baseURI).href, sizes: '512x512' };
}

/** What each address turned out to hold: a picture, or nothing usable. */
const seen = new Map<string, Picture | null>();

/** Load a picture to see that it can be had, and how big it is. */
export function look(src: string): Promise<Picture | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      const picture = w >= SMALLEST && h >= SMALLEST ? { src, sizes: `${w}x${h}` } : null;
      seen.set(src, picture);
      resolve(picture);
    };
    // Not remembered: it may only be the signal that is gone.
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** The first of the larger cover, the cover and the logo that can be drawn; else the app's icon. */
export function useLockPicture(
  art: string | undefined,
  logo: string | undefined,
  artLarge?: string,
): Picture {
  const big = safeHref(artLarge);
  const cover = safeHref(art);
  const mark = safeHref(logo);
  const [, loaded] = useState(0);
  useEffect(() => {
    let live = true;
    void (async () => {
      for (const src of [big, cover, mark]) {
        if (!src) continue;
        const picture = seen.has(src) ? seen.get(src) : await look(src);
        if (!live) return;
        if (picture) break;
      }
      loaded((n) => n + 1);
    })();
    return () => {
      live = false;
    };
  }, [big, cover, mark]);
  return (
    (big && seen.get(big)) || (cover && seen.get(cover)) || (mark && seen.get(mark)) || appPicture()
  );
}
