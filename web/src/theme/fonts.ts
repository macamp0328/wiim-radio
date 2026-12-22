/**
 * Settles once the two faces the deck is set in can be drawn, or cannot. They are inside the style
 * sheet (fonts.css), so this waits a few milliseconds for the browser to read them and never for a
 * network. Without it the first words are measured in a stand-in font, and change size.
 */
export function deckFonts(): Promise<unknown> {
  return Promise.allSettled(
    ['Bagel Fat One', 'VT323'].map((face) => document.fonts?.load(`16px "${face}"`)),
  );
}

/**
 * Fetches the handwriting once the deck is up. The deck has none, so nothing asks for it until a
 * sheet opens, and the sheet would then unfold in a stand-in font and change under the reader.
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
