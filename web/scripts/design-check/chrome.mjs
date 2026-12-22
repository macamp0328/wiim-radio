// Headless Chrome with several tabs, over the DevTools protocol and Node's own WebSocket.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function startChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'onair-design-'));
  const flags = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    // Tabs side by side: none may be treated as a hidden one, or its frames and timers slow down.
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    // Nothing leaves this machine: every other host does not exist (logos are answered in tab()).
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE *.localhost , EXCLUDE 127.0.0.1',
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    'about:blank',
  ];
  // `nice`: this Mac also runs a live dashboard, which goes first.
  const proc = spawn('nice', ['-n', '10', CHROME, ...flags], {
    stdio: ['ignore', 'ignore', 'pipe'],
  });

  const address = await new Promise((resolve, reject) => {
    let text = '';
    const timer = setTimeout(() => reject(new Error(`Chrome did not start: ${text}`)), 15000);
    proc.stderr.on('data', (chunk) => {
      text += chunk;
      const m = text.match(/DevTools listening on (ws:\S+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on('error', reject);
    proc.on('exit', () => reject(new Error(`Chrome stopped: ${text}`)));
  });

  const ws = new WebSocket(address);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const listeners = new Map(); // sessionId -> (method, params) => void
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id) {
      const wait = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) wait?.reject(new Error(`${wait.method}: ${msg.error.message}`));
      else wait?.resolve(msg.result);
    } else listeners.get(msg.sessionId)?.(msg.method, msg.params);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject, method });
      ws.send(JSON.stringify({ id: n, method, params, sessionId }));
    });

  /** A new tab. `logos`: 'load' (pictures of awkward shapes), 'late' (after 0.9 s) or 'fail'. */
  async function tab() {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const self = {
      logos: 'load',
      errors: [],
      send: call,
      async evaluate(expression) {
        const r = await call('Runtime.evaluate', {
          expression,
          returnByValue: true,
          awaitPromise: true,
        });
        if (r.exceptionDetails) {
          throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        }
        return r.result.value;
      },
    };
    listeners.set(sessionId, async (method, params) => {
      if (method === 'Runtime.exceptionThrown') {
        self.errors.push(params.exceptionDetails.exception?.description ?? 'page error');
      }
      if (method !== 'Fetch.requestPaused') return;
      const { requestId, request } = params;
      const reply =
        self.logos === 'fail'
          ? call('Fetch.failRequest', { requestId, errorReason: 'NameNotResolved' })
          : new Promise((r) => setTimeout(r, self.logos === 'late' ? 900 : 0)).then(() =>
              call('Fetch.fulfillRequest', {
                requestId,
                responseCode: 200,
                responseHeaders: [{ name: 'Content-Type', value: 'image/svg+xml' }],
                body: Buffer.from(logo(request.url)).toString('base64'),
              }),
            );
      await reply.catch(() => {}); // the page moved on
    });
    await call('Page.enable');
    await call('Runtime.enable');
    await call('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
    await call('Emulation.setFocusEmulationEnabled', { enabled: true });
    return self;
  }

  async function stop() {
    ws.close();
    if (proc.exitCode === null) {
      const gone = new Promise((resolve) => proc.once('exit', resolve));
      proc.kill();
      await gone;
    }
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return { tab, stop };
}

/** A stand-in for a station's own logo. Real ones come square, wide and tall, so these do too. */
function logo(url) {
  const n = [...url].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 997, 7);
  const [w, h] = [
    [150, 150],
    [300, 120],
    [120, 200],
  ][n % 3];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="hsl(${n % 360} 70% 45%)"/><rect x="8" y="8" width="${w - 16}" height="${h - 16}" fill="none" stroke="#fff" stroke-width="8"/></svg>`;
}
