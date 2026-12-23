// Pictures of the whole tray, one for each set of colours, for Miles to choose from by eye.
//
//   python3 dashboard.py --trial                        first, in another window: it prints its port
//   npm run shots:tray -- --port=<port> A "B: WFMU=244/0.67, WFMT=75/0.82"
//
// Each word after the options is one choice: its name and, after a colon, the stations whose colour is
// another than in onair/stations.py, as hue/lightness. The stations come from the running trial, so a new
// one needs no sample data. Pictures go to .shots/tray/ (not in git): a phone 427 px wide with every key in
// sight, and a wide window. Logos are stand-ins, since nothing here asks the internet.
//
// Needs Google Chrome (or CHROME=/path/to/chrome).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'vite';
import { startChrome } from './design-check/chrome.mjs';
import { serve } from './design-check/server.mjs';

const { values, positionals } = parseArgs({
  options: { port: { type: 'string' } },
  allowPositionals: true,
});
if (!values.port) throw new Error('Say where the trial is: --port=<the port it printed>');
const { stations } = await (await fetch(`http://127.0.0.1:${values.port}/api/now`)).json();

const choices = (positionals.length ? positionals : ['A']).map((text) => {
  const [name, changes = ''] = text.split(':');
  const looks = changes.split(',').flatMap((one) => {
    const m = one.trim().match(/^(.+)=(\d+)\/([\d.]+)$/);
    if (!m && one.trim()) throw new Error(`Not "station=hue/lightness": ${one}`);
    if (!m) return [];
    if (!stations.some((st) => st.name.startsWith(m[1]))) throw new Error(`No station ${m[1]}`);
    return [{ start: m[1], hue: Number(m[2]), lightness: Number(m[3]) }];
  });
  return { name: name.trim(), looks };
});

const web = fileURLToPath(new URL('..', import.meta.url));
const out = join(web, '.shots/tray');
mkdirSync(out, { recursive: true });
await build({ root: web, logLevel: 'warn' });
const server = await serve(join(web, 'dist'));
const chrome = await startChrome();
try {
  const tab = await chrome.tab();
  tab.pictures.resolve();
  const rows = Math.ceil(stations.length / 3);
  const sizes = [
    { name: 'phone', width: 427, height: 420 + rows * 135, deviceScaleFactor: 2, mobile: true },
    { name: 'wide', width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false },
  ];
  for (const [i, choice] of choices.entries()) {
    const host = `tray${i}--house`;
    const house = server.house(host);
    const answer = house.fetch.bind(house);
    house.fetch = async (path, init) => {
      const said = await answer(path, init);
      if (path !== '/api/now') return said;
      const now = await said.json();
      now.stations = stations.map((st) => {
        const look = choice.looks.find((l) => st.name.startsWith(l.start));
        const { hue, lightness } = look ?? {};
        return look ? { ...st, look: { ...st.look, hue, lightness } } : st;
      });
      return Response.json(now);
    };
    for (const { name, ...size } of sizes) {
      await tab.send('Emulation.setDeviceMetricsOverride', size);
      await tab.send('Page.navigate', { url: server.url(host, '#/') });
      await new Promise((r) => setTimeout(r, 2500)); // the strip has opened and the lights are on
      const { data } = await tab.send('Page.captureScreenshot', { format: 'png' });
      const file = join(out, `${choice.name}-${name}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(file);
    }
  }
} finally {
  await chrome.stop();
  server.stop();
}
