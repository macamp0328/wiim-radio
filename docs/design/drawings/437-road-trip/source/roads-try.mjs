// Leans the car along the roads from place to place without a browser: does it get there, and how long does it think?
//   node docs/design/drawings/437-road-trip/source/roads-try.mjs        (reads the roads out of ../page.html)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const here = dirname(new URL(import.meta.url).pathname);
const page = readFileSync(join(here, '..', 'page.html'), 'utf8');
const pick = (name) => page.match(new RegExp(`^const ${name} = (.*);$`, 'm'))[1];
globalThis.Path2D = class { moveTo() {} lineTo() {} closePath() {} };
const [makeLand, makeRoads] = new Function(`${readFileSync(join(here, 'land.js'), 'utf8')}\n${readFileSync(join(here, 'roads.js'), 'utf8')}\nreturn [makeLand, makeRoads];`)();
let t = performance.now();
const land = makeLand(JSON.parse(pick('PACK')));
const unpacked = performance.now() - t;
t = performance.now();
const net = makeRoads(land.raw);
console.log(`unpacked in ${unpacked.toFixed(0)} ms, joined up in ${(performance.now() - t).toFixed(0)} ms; ${(net.share * 100).toFixed(1)}% of the roads in one piece`);
const at = Object.fromEntries(JSON.parse(pick('STATIONS')).map((s) => [s.name.replace(/ \d+\.\d$/, ''), s.at]));
const MILE = 1.609344;
let bad = 0;
for (const [a, b] of [['WXYC', 'WXPN'], ['WXPN', 'WKCR'], ['WXYC', 'WYEP'], ['WYEP', 'WXPN'], ['WXYC', 'WNXP'], ['WNXP', 'WWOZ'], ['WWOZ', 'KUTX'], ['WFMT', 'WMSE'], ['WMSE', 'The Current'], ['WFMT', 'The Drop'], ['The Drop', '104.5 Dave FM'], ['104.5 Dave FM', 'KEXP'], ['KEXP', 'KALX'], ['KALX', 'KXLU'], ['WXYC', 'KXLU']]) {
  const car = net.nearest(...at[a]);
  let miles = 0;
  let worst = 0;
  const thought = [];
  let p = net.at(car.e, car.s);
  const left = () => Math.hypot(at[b][0] - p.x, at[b][1] - p.y);
  const far = left() / MILE;
  // 60 steps a second at 95 miles a second, the finger always leaning straight at the place.
  while (left() > 12 && miles < far * 3) {
    const t0 = performance.now();
    const moved = net.go(car, (at[b][0] - p.x) / left(), (at[b][1] - p.y) / left(), 1.6 * MILE);
    thought.push(performance.now() - t0);
    if (!moved) break;
    miles += 1.6;
    p = net.at(car.e, car.s);
  }
  worst = Math.max(...thought);
  const ok = left() <= 12;
  bad += !ok;
  console.log(`${ok ? 'there ' : 'STUCK '} ${a} to ${b}: ${Math.round(far)} miles straight, ${Math.round(miles)} driven, ${ok ? '' : `${Math.round(left() / MILE)} left, `}longest thought ${worst.toFixed(0)} ms, over 4 ms ${thought.filter((x) => x > 4).length} of ${thought.length}`);
}
process.exit(bad ? 1 : 0);
