// Three ways into the road trip, drawn on the real page at 427 px (Miles's phone): img/way-in-*.png.
//   cd web && node ../docs/design/drawings/437-road-trip/source/ways.mjs
// The README shows them as .webp, so turn each into one and delete the .png, or the old pictures stay:
//   cd ../docs/design/drawings/437-road-trip/img
//   for n in a b c; do cwebp -q 82 way-in-$n.png -o way-in-$n-427.webp && rm way-in-$n.png; done
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startLive, wait } from '../../../../../web/scripts/design-check/live.mjs';

const web = fileURLToPath(new URL('../../../../../web/', import.meta.url));
const img = fileURLToPath(new URL('../img/', import.meta.url));
// The rider and bike of features/road/paint.ts, standing still.
const bike = (size) => {
  const wheels = '<circle cx="-12.5" cy="9" r="8"/><circle cx="12.5" cy="9" r="8"/>';
  const frame = '<path d="M-12.5 9L-6 -2L7 -2L-1 9ZM-6 -2L-1 9M12.5 9L6.5 -4.5L10 -6.5M-9.5 -4.5L-3.5 -4.5"/>';
  const body = '<path d="M-6.5 -7.5L2.2 .4L3.2 9M-6.5 -7.5L-.6 0L-5.2 9M-6.5 -7.5L2 -17.5M1 -16L3.8 -9.6L9.5 -7"/>';
  const top = '<circle cx="5" cy="-23.5" r="5.6"/>';
  const helmet = '<path d="M-1.4 -24.5A6.4 6.4 0 0 1 11.4 -25.5Z"';
  return `<svg width="${size}" height="${size}" viewBox="-25 -34 50 54" style="display:block;overflow:visible" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <g stroke="#fff8e6" fill="#fff8e6"><g stroke-width="6.5">${wheels}</g><g fill="none" stroke-width="7">${frame}${body}</g><g stroke-width="6">${top}${helmet}/></g></g>
  <g stroke="#2a1a2e"><g stroke-width="2.5">${wheels}</g><g stroke-width="2">${frame}</g><g stroke-width="3">${body}</g><g stroke-width="2">${top}${helmet} fill="#2a1a2e"/></g></g></svg>`;
};
const WAYS = {
  // The bike stands on the map, at the edge of the land, with no word on it.
  a: ['#/map', `const box = document.querySelector('.map-saver').parentElement; const one = document.createElement('a'); one.innerHTML = ${JSON.stringify(bike(62))}; one.style.cssText = 'position:absolute;right:92px;bottom:-12px;z-index:4'; box.append(one);`],
  // A key beside the screensaver's.
  b: ['#/map', `const saver = document.querySelector('.map-saver'); const one = saver.cloneNode(true); one.innerHTML = ${JSON.stringify(bike(30))} + 'Road trip'; one.style.cssText = 'left:172px;bottom:0;display:flex'; saver.after(one);`],
  // A row of its own in More, under the map's.
  c: ['#/more', `const map = document.querySelector('.link-row[href="#/map"]'); const one = map.cloneNode(true); one.querySelector('svg').outerHTML = ${JSON.stringify(bike(30))}; const walk = document.createTreeWalker(one, NodeFilter.SHOW_TEXT); const words = ['Road trip', 'Ride from station to station']; while (walk.nextNode()) if (walk.currentNode.data.trim()) walk.currentNode.data = words.shift() ?? ''; map.after(one);`],
};
const live = await startLive({ web, prefix: 'ways', look: '() => ({})' });
try {
  for (const [name, [hash, draw]] of Object.entries(WAYS)) {
    const tab = await live.open({ w: 427, h: 817, dpr: 2 }, { set: 'hosted', hash, ready: 'true' });
    tab.pictures.resolve();
    await wait(1200);
    await tab.evaluate(`(() => { ${draw} })()`);
    await wait(400);
    const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${img}way-in-${name}.png`, Buffer.from(data, 'base64'));
  }
} finally {
  await live.stop();
}
process.exit(0);
