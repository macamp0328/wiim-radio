// How many frames a second page.html draws at 427 px and full sharpness, the processor slowed 4 times: with the graphics
// chip, then in software. One after the other, so that they do not slow each other. About 20 s.
//   node docs/design/drawings/437-road-trip/source/pace.mjs
import { phone, sleep } from './drive.mjs';

for (const chip of [true, false]) {
  const p = await phone({ dpr: 3, slow: 4, chip });
  await p.run('window.gaps = null; { let was = 0; const tick = (t) => { if (window.gaps) gaps.push(t - was); was = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); } 0');
  const say = async (word) => {
    const g = (await p.run('(() => { const g = gaps; gaps = null; return g; })()')).sort((a, b) => a - b);
    console.log(`${chip ? 'chip    ' : 'software'} ${word}: ${((1000 * g.length) / g.reduce((a, b) => a + b, 0)).toFixed(0)} a second, slowest ${g.at(-1).toFixed(0)} ms, ${((100 * g.filter((x) => x <= 20.5).length) / g.length).toFixed(0)}% in time of ${g.length}`);
  };
  for (const way of ['dive', 'road']) {
    await p.way(way);
    await p.run("putCar(stations.find((s) => s.short === 'WXPN').x, stations.find((s) => s.short === 'WXPN').y)");
    await sleep(900);
    // On the car itself: a touch elsewhere would hop there.
    const c = await p.spot('car');
    await p.down(c.x, c.y);
    await sleep(700);
    await p.run('window.gaps = []');
    // North-east, back, and there again, over the most crowded roads there are.
    for (const k of [1, -1, 1]) { await p.move(c.x + 60 * k, c.y - 60 * k); await sleep(1000); }
    await say(`${way}, driving (${(await p.where()).york} miles from New York)`);
    await p.up();
    await sleep(300);
  }
  await p.way('dive');
  await sleep(1200);
  await p.run('window.gaps = []');
  for (let i = 0; i < 2; i++) { await p.down(330, 300); await sleep(450); await p.up(); await sleep(1700); }
  await say('dive, down and up');
  await p.stop();
}
