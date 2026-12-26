// The browser tab's icon (#254, Miles's pick A, "station key"): today's key in the colour of the
// station that is heard, its lamp lit. Nothing heard: a cream key like the page's own (#329),
// lamp dark. It is drawn here,
// from the hue the station sends, so it asks the server for nothing and names no station. A PNG,
// because every browser can show one in a tab. The installed app's icon is the manifest's and
// stays as it is.
import { useEffect } from 'react';
import type { StationRow } from '../../api';

/** The key's colours. Cream is the idle one, as in public/favicon.svg: colour is a station's. */
const INK = '#2a1a2e';
const CREAM = { face: '#fff8e6', side: '#b9a77f' };
const LAMP = { lit: '#ff3b1f', dark: '#6a5560' };
const WHITE = { face: '#ffffff', side: '#a9a29d' };

/** As many pixels as a 16 px tab has on a sharp screen. */
const SIZE = 32;

/** The hue of the station that is heard, or `white` for the local one (#38), which has none; null
 *  for one with no look, undefined for silence. */
export type Heard = number | 'white' | null | undefined;

export const heardHue = (st: StationRow | null): Heard => {
  if (!st) return undefined;
  return st.look?.white ? 'white' : (st.look?.hue ?? null);
};

export function keyColours(hue: Heard): { face: string; side: string; lamp: string } {
  const own =
    hue === 'white'
      ? WHITE
      : Number.isFinite(hue)
        ? { face: `oklch(0.83 0.14 ${hue})`, side: `oklch(0.56 0.15 ${hue})` }
        : CREAM;
  return { ...own, lamp: hue === undefined ? LAMP.dark : LAMP.lit };
}

/** The key as a PNG data address, or null where this browser cannot draw it. */
export function drawKey(hue: Heard): string | null {
  // asked first: a place with no canvas at all (the tests' DOM) complains when asked for one
  if (typeof CanvasRenderingContext2D === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const pen = canvas.getContext('2d');
    if (!pen) return null;
    const { face, side, lamp } = keyColours(hue);
    pen.strokeStyle = INK;
    pen.lineWidth = 2.6;
    const paint = (fill: string, shape: () => void) => {
      pen.beginPath();
      shape();
      pen.fillStyle = fill;
      pen.fill();
      pen.stroke();
    };
    paint(side, () => pen.roundRect(2.3, 8, 27.4, 22.2, 6.5));
    paint(face, () => pen.roundRect(2.3, 1.8, 27.4, 22.4, 6.5));
    paint(lamp, () => pen.arc(16, 13, 5.2, 0, 2 * Math.PI));
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** Puts this address on every tab icon the page names, and returns how to put them back. */
function wear(address: string): () => void {
  const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')];
  const undo = links.map((link) => {
    const was = ['href', 'type', 'sizes'].map((name) => [name, link.getAttribute(name)] as const);
    link.setAttribute('type', 'image/png');
    link.setAttribute('sizes', `${SIZE}x${SIZE}`);
    link.setAttribute('href', address);
    return () => {
      for (const [name, value] of was) {
        if (value === null) link.removeAttribute(name);
        else link.setAttribute(name, value);
      }
    };
  });
  return () => {
    for (const back of undo) back();
  };
}

/** Keeps the tab's icon at what is heard. Where it cannot be drawn, today's stays. */
export function useTabIcon(hue: Heard): void {
  useEffect(() => {
    const address = drawKey(hue);
    if (address) return wear(address);
  }, [hue]);
}
