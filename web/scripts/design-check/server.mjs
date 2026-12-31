// Serves the built page, and answers its /api calls from the page's own sample sets, so what is
// checked is the real build and nothing reaches a speaker, a playlist or the internet.
//
// The host name says what to answer: http://<anything>--<set>.localhost:<port>/. Each host has a
// pretend dashboard of its own, so a key pressed in one tab changes nothing in another. A name that
// starts with "answers" or "fonts" is made to wait for those until release(), and one that starts
// with "slow" waits a second and a half for every answer, and one with "away" is told nothing but 502
// until release(), as the public site is while its server is off.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { registerHooks } from 'node:module';
import { extname, join, normalize } from 'node:path';

// The page's sources import each other without ".ts", which a bundler finds and Node does not.
const API = new URL('../../src/api/', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    const ours = context.parentURL?.startsWith(API);
    if (ours && /^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier)) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
const { createSampleServer } = await import('../../src/api/sample.ts');
export const { SAMPLE_SET_NAMES } = await import('../../src/api/fixtures/sets.ts');

// It is always the same evening here, so a run gives the same answer at any hour. (10:48 PM: times
// at their widest, and a schedule that crosses midnight.) The page's own clock is set to match.
export const CLOCK_OFFSET_MS = Date.parse('2026-12-22T22:48:00-05:00') - Date.now();
export const TIME_ZONE = 'America/New_York';
const clock = () => (Date.now() + CLOCK_OFFSET_MS) / 1000;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

export async function serve(dist, port = 0) {
  const gates = new Map(); // host name -> what its slow answers wait for
  const gateFor = (name) => {
    if (!gates.has(name)) {
      const { promise, resolve } = Promise.withResolvers();
      gates.set(name, { open: resolve, turn: promise });
    }
    return gates.get(name);
  };
  /** After release() one at a time, 60 ms apart, so that each is drawn before the next one comes. */
  const held = (name) => {
    const gate = gateFor(name);
    gate.turn = gate.turn.then(() => new Promise((r) => setTimeout(r, 60)));
    return gate.turn;
  };
  const houses = new Map();
  const back = new Set(); // the "away" names that answer again
  const houseFor = (name) => {
    let house = houses.get(name);
    if (!house) {
      house = createSampleServer({
        set: name.split('--')[1] ?? 'house',
        clock,
      });
      houses.set(name, house);
    }
    return house;
  };

  const server = createServer(async (req, res) => {
    const name = (req.headers.host ?? '').split('.')[0];
    const path = new URL(req.url, 'http://x').pathname;
    if (path.startsWith('/api/') || path === '/build.json') {
      let body = '';
      for await (const chunk of req) body += chunk;
      if (name.startsWith('away') && !back.has(name)) {
        res.writeHead(502, { 'Content-Type': 'text/plain' });
        res.end('error code: 502');
        return;
      }
      if (name.startsWith('answers')) await held(name);
      if (name.startsWith('slow')) await new Promise((r) => setTimeout(r, 1500));
      const answer = await houseFor(name).fetch(path, {
        method: req.method,
        ...(body ? { body } : {}),
      });
      res.writeHead(answer.status, { 'Content-Type': 'application/json' });
      res.end(await answer.text());
      return;
    }
    if (name.startsWith('fonts') && extname(path) === '.woff2') await held(name);
    try {
      const file = join(dist, normalize(path === '/' ? '/index.html' : path));
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const at = server.address().port;
  return {
    url: (name, hash) => `http://${name}.localhost:${at}/${hash}`,
    house: houseFor,
    release: (name) => {
      back.add(name);
      gateFor(name).open();
    },
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
