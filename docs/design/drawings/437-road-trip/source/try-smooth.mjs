// Drags the smoothness page about in headless Chrome at 427 by 900 with the processor slowed 4 times, and prints what it says.
//   node docs/design/drawings/437-road-trip/source/try-smooth.mjs <page> <folder for pictures> [chip]
// `chip` draws with the graphics chip, as a phone does; without it Chrome draws in software, the harder case. Runs are timed,
// so they go one after another: about 25 seconds.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { joinChrome, startChrome, tempProfile } from '../../../../../web/scripts/design-check/chrome.mjs';

const [page, shots, chip] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function withChip() {
  const profile = tempProfile('onair-chip-');
  const exe = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const flags = ['--headless=new', '--use-angle=metal', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];
  spawn(exe, [...flags, '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', `--user-data-dir=${profile.path}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
  const file = join(profile.path, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(file); i++) await sleep(100);
  await sleep(200);
  const joined = await joinChrome(readFileSync(file, 'utf8').split('\n')[0]);
  return { tab: joined.tab, stop: async () => { await joined.stop(); await profile.remove(); } };
}
const chrome = chip ? await withChip() : await startChrome();
const tab = await chrome.tab();
const asked = [];
await tab.send('Network.enable');
tab.listen((method, p) => {
  if (method === 'Network.requestWillBeSent' && !/^(data|file|about):/.test(p.request.url)) asked.push(p.request.url);
  if (method === 'Runtime.consoleAPICalled' && p.type === 'error') tab.errors.push(p.args[0]?.value);
});
const touch = (type, x, y) => tab.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
async function drag(x0, y0, x1, y1, steps) {
  await touch('touchStart', x0, y0);
  for (let i = 1; i <= steps; i++) {
    await touch('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
    await sleep(8);
  }
  await touch('touchEnd');
}
const shot = async (name) => writeFileSync(join(shots, `${name}.png`), Buffer.from((await tab.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));

for (const [slow, dpr] of [[4, 3], [4, 2]]) {
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 427, height: 900, deviceScaleFactor: dpr, mobile: true });
  await tab.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await tab.send('Emulation.setCPUThrottlingRate', { rate: slow });
  for (const less of [false, true]) {
    await tab.send('Page.navigate', { url: pathToFileURL(resolve(page)).href });
    for (let i = 0; i < 60 && !(await tab.evaluate('!!window.ready').catch(() => false)); i++) await sleep(50);
    await sleep(300);
    const ready = await tab.evaluate('Math.round(window.ready)');
    if (less) await tab.evaluate("document.getElementById('less').click()");
    // Philadelphia to New York is the most crowded stretch there is. There and back the same way, so that it stays there.
    await tab.evaluate('Object.assign(view, { x: 4080, y: 1010 }), dirty = true, 0');
    await sleep(150);
    if (slow === 4 && dpr === 3 && !less) await shot('smooth-crowded');
    for (let i = 0; i < 3; i++) {
      await drag(120, 330, 340, 700, 26);
      await sleep(150);
      await drag(340, 700, 120, 330, 26);
      await sleep(150);
    }
    await sleep(700);
    const close = await tab.evaluate('window.result');
    if (slow === 4 && dpr === 3 && !less) await shot('smooth-close');
    const where = await tab.evaluate('[Math.round(view.x), Math.round(view.y)]');
    await tab.evaluate("document.getElementById('again').click()");
    for (let i = 0; i < 4; i++) { await tab.evaluate("document.getElementById('far').click()"); await sleep(700); }
    const dive = await tab.evaluate('window.result');
    const say = (r) => r && `${r.fps.toFixed(0)}/s, slowest ${r.slowest.toFixed(0)} ms, ${(r.inTime * 100).toFixed(0)}% in time of ${r.frames}, drawing ${r.draw.toFixed(1)} ms (worst ${r.drawWorst.toFixed(1)}), ${r.good ? 'smooth' : 'NOT smooth'}`;
    console.log(`slowed ${slow}x, ${dpr} pixels to one, ${less ? 'fewer roads' : 'all roads'}: unpacked in ${ready} ms\n   drag (ended at ${where}): ${say(close)}\n   dive: ${say(dive)}`);
    if (slow === 4 && dpr === 3 && !less) { await tab.evaluate("document.getElementById('far').click()"); await sleep(1500); await shot('smooth-far'); }
  }
}
console.log('outside requests:', asked.length ? asked : 'none', ' errors:', tab.errors.length ? tab.errors : 'none');
await chrome.stop();
