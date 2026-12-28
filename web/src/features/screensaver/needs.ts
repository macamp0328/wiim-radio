// What a browser must be able to do to draw the screensaver. A TV whose browser cannot (Chrome 90 on a
// second generation Chromecast, #482) gets the plain card instead (PlainCard.tsx).
//
// The browser is asked what it can do, never which one it is. This runs before that choice is made, so
// it may use nothing newer than Chrome 90 has.

/** Each thing the screensaver cannot be drawn without, and how to ask for it. */
const STYLES: Record<string, string> = {
  'oklch()': '(color: oklch(0.5 0.1 90))', // every station's colour
  'color-mix()': '(color: color-mix(in srgb, red, blue))', // the map's land and lines
  // Every outline, on whole pixels (tokens.css). On purpose: a TV with Chrome 111 to 124 has all the rest and gets the card too,
  // since the screensaver would lose its outlines there.
  'round()': '(width: round(3px, 1px))',
  'container queries': '(container-type: size)', // the whole layout
  ':has()': 'selector(:has(a))', // the lines under a song
  translate: '(translate: 1px)', // the faces on the map
};

export interface Asked {
  CSS?: { supports?: (query: string) => boolean };
}

/** What this browser lacks. Nothing: it can draw the screensaver. */
export function lacks(win: Asked = window): string[] {
  const styles = Object.entries(STYLES).flatMap(([name, query]) =>
    win.CSS?.supports?.(query) ? [] : [name],
  );
  return typeof Array.prototype.at === 'function' ? styles : ['Array.prototype.at', ...styles];
}
