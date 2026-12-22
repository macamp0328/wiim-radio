/**
 * Fetches the handwriting once the deck is up. The deck has none, so nothing asks for it until a
 * sheet opens, and the sheet would then unfold in a stand-in font and change under the reader.
 * (The two faces the deck does use are preloaded in index.html.)
 */
export function warmHandwriting(): void {
  const load = () => {
    for (const weight of [600, 700]) {
      // A font that will not come is drawn by its stand-in (fonts.css); there is nothing to do.
      document.fonts?.load(`${weight} 18px Caveat`).catch(() => {});
    }
  };
  if (document.readyState === 'complete') load();
  else window.addEventListener('load', load, { once: true });
}
