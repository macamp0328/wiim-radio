// Three ways into the road trip, drawn on the real page at 427 px (Miles's phone): img/way-in-*.png.
//   cd web && node ../docs/design/drawings/437-road-trip/source/ways.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startLive, wait } from '../../../../../web/scripts/design-check/live.mjs';

const web = fileURLToPath(new URL('../../../../../web/', import.meta.url));
const img = fileURLToPath(new URL('../img/', import.meta.url));
const car = (size, turn, shadow = true) => `<svg width="${size}" height="${size}" viewBox="-26 -26 52 52" style="display:block;overflow:visible">
  ${shadow ? `<rect x="-19" y="-11" width="38" height="22" rx="8" fill="#2a1a2e" opacity=".28" transform="translate(3 4) rotate(${turn})"/>` : ''}
  <g transform="rotate(${turn})"><g fill="#2a1a2e"><rect x="-12" y="-13" width="8" height="5"/><rect x="6" y="-13" width="8" height="5"/><rect x="-12" y="8" width="8" height="5"/><rect x="6" y="8" width="8" height="5"/></g>
  <rect x="-19" y="-10.5" width="38" height="21" rx="7" fill="#fff8e6" stroke="#2a1a2e" stroke-width="2.6"/>
  <rect x="3" y="-7.5" width="6" height="15" rx="2.5" fill="#2a1a2e"/><rect x="-13" y="-6.5" width="4" height="13" rx="2" fill="#2a1a2e"/></g></svg>`;
const WAYS = {
  // The car stands on the map, at the edge of the land, with no word on it.
  a: ['#/map', `const box = document.querySelector('.map-saver').parentElement; const one = document.createElement('a'); one.innerHTML = ${JSON.stringify(car(46, -38))}; one.style.cssText = 'position:absolute;right:92px;bottom:14px;z-index:4'; box.append(one);`],
  // A key beside the screensaver's.
  b: ['#/map', `const saver = document.querySelector('.map-saver'); const one = saver.cloneNode(true); one.innerHTML = ${JSON.stringify(car(26, -38, false))} + 'Road trip'; one.style.cssText = 'left:172px;bottom:0;display:flex'; saver.after(one);`],
  // A row of its own in More, under the map's.
  c: ['#/more', `const map = document.querySelector('.link-row[href="#/map"]'); const one = map.cloneNode(true); one.querySelector('svg').outerHTML = ${JSON.stringify(car(26, -38, false))}; const walk = document.createTreeWalker(one, NodeFilter.SHOW_TEXT); const words = ['Road trip', 'Drive from station to station']; while (walk.nextNode()) if (walk.currentNode.data.trim()) walk.currentNode.data = words.shift() ?? ''; map.after(one);`],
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
