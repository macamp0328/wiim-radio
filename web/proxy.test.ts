import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiOrigin,
  CHECK,
  type Context,
  type Env,
  GATE,
  MAX_BODY,
  onRequest,
  READ_WAIT,
  WRITE_WAIT,
} from './functions/api/[[path]]';
import { address as DOMAIN } from './site.json';

const SECRET = 'throwaway-secret-of-the-tests-0123456789';
const API = 'https://abc123.lambda-url.us-east-1.on.aws';
const ENV: Env = { ONAIR_API_URL: `${API}/`, ONAIR_PROXY_SECRET: SECRET };
const SITE = 'https://radio.example';

const upstream = vi.fn<typeof fetch>();
const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => [k] as const);

/** An answer as hosted/api.py gives one. */
function fromApi(body: unknown, status = 200, cookies: string[] = []): Response {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-amzn-requestid': 'theirs',
  });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

function ask(path: string, init: RequestInit = {}, cf?: object, env: Env = ENV) {
  const request = new Request(SITE + path, { duplex: 'half', ...init } as RequestInit);
  if (cf) Object.defineProperty(request, 'cf', { value: cf });
  return onRequest({ request, env } as Context);
}

const post = (path: string, body: BodyInit, headers: Record<string, string> = {}) =>
  ask(path, {
    method: 'POST',
    body,
    headers: { 'content-type': 'application/json', ...headers },
  });

function sent(): { url: string; init: RequestInit; headers: Headers } {
  const [url, init] = upstream.mock.calls.at(-1) ?? [];
  return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) };
}

beforeEach(() => {
  upstream.mockReset().mockImplementation(async () => fromApi({ ok: true }));
  vi.stubGlobal('fetch', upstream);
  for (const [kind] of logs) vi.spyOn(console, kind).mockImplementation(() => {});
});

afterEach(() => {
  for (const [kind] of logs) expect(console[kind]).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('what it asks AWS', () => {
  it('sends the secret, the address and the rounded place, and no other header of the visitor', async () => {
    const headers = {
      'cf-connecting-ip': '203.0.113.9',
      cookie: '__Host-onair=1.x; other=2',
      'user-agent': 'a phone',
      referer: `${SITE}/#/map`,
    };
    await ask(
      '/api/now',
      { headers },
      { country: 'BR', city: 'São Paulo', latitude: '-23.5475', longitude: '-46.6361' },
    );
    expect(sent().url).toBe(`${API}/api/now`);
    expect(Object.fromEntries(sent().headers)).toEqual({
      accept: 'application/json',
      cookie: '__Host-onair=1.x; other=2',
      'x-onair-proxy-secret': SECRET,
      'x-onair-address': '203.0.113.9',
      'x-onair-country': 'BR',
      'x-onair-latitude': '-23.5',
      'x-onair-longitude': '-46.6',
      'x-onair-city': 'S%C3%A3o%20Paulo',
    });
  });

  it('never passes on a header of ours that a visitor wrote', async () => {
    const forged = {
      'x-onair-proxy-secret': 'guess',
      'X-OnAir-Address': '198.51.100.1',
      'x-onair-city': 'Nowhere',
      'x-onair-country': 'FR',
      'x-onair-region': 'CO',
      'x-onair-latitude': '1',
      'x-onair-longitude': '2',
      'x-onair-later': 'something new',
      'x-forwarded-for': '198.51.100.1',
    };
    await ask('/api/now', { headers: forged });
    expect(Object.fromEntries(sent().headers)).toEqual({
      accept: 'application/json',
      'x-onair-proxy-secret': SECRET,
    });
  });

  it.each([
    [{ city: 'Durham', latitude: null, longitude: null }],
    [{ city: 'Durham', latitude: '', longitude: '-78.9' }],
    [{ city: 'Durham', latitude: 'north', longitude: '-78.9' }],
    [{}],
  ])('sends no place when Cloudflare has none: %j', async (cf) => {
    await ask('/api/now', {}, cf);
    expect([...sent().headers.keys()].filter((name) => /city|itude/.test(name))).toEqual([]);
  });

  it.each([undefined, null, '', 'gb', 'T1', 'GBR'])('sends no country for %j', async (country) => {
    await ask('/api/now', {}, { country });
    expect(sent().headers.has('x-onair-country')).toBe(false);
  });

  it('sends the state of a visitor in the USA, and of nobody else', async () => {
    await ask('/api/now', {}, { country: 'US', regionCode: 'CO' });
    expect(sent().headers.get('x-onair-region')).toBe('CO');
  });

  it.each([
    [{ country: 'CA', regionCode: 'ON' }],
    [{ regionCode: 'CO' }],
    [{ country: 'US' }],
    [{ country: 'US', regionCode: 'Colorado' }],
    [{ country: 'US', regionCode: null }],
  ])('sends no state for %j', async (cf) => {
    await ask('/api/now', {}, cf);
    expect(sent().headers.has('x-onair-region')).toBe(false);
  });

  it('passes on what a playing page says, under its own name and only in that shape', async () => {
    const id = '0123456789abcdef'.repeat(2);
    await ask('/api/now', { headers: { 'x-listening': `7.${id}` } });
    expect(sent().headers.get('x-onair-listening')).toBe(`7.${id}`);
    expect(sent().headers.has('x-listening')).toBe(false);
    for (const value of [`1000.${id}`, `7.${id}0`, '7.short', `7.${id.toUpperCase()}`, 'x']) {
      await ask('/api/now', { headers: { 'x-listening': value } });
      expect(sent().headers.has('x-onair-listening'), value).toBe(false);
    }
  });

  it('can carry any city name', async () => {
    await ask('/api/now', {}, { city: 'A\uD800\r\nx: y', latitude: '36', longitude: '-79' });
    expect(sent().headers.get('x-onair-city')).toBe('A%0D%0Ax%3A%20y');
  });

  it('passes a body on byte for byte', async () => {
    await post('/api/auth/login', '{"password":"pässword"}');
    expect(sent().init.method).toBe('POST');
    expect(sent().headers.get('content-type')).toBe('application/json');
    expect(new TextDecoder().decode(sent().init.body as Uint8Array)).toBe(
      '{"password":"pässword"}',
    );
  });

  it('follows nobody elsewhere', async () => {
    await ask('/api/now');
    expect(sent().init.redirect).toBe('manual');
    upstream.mockImplementation(
      async () =>
        new Response('{}', {
          status: 302,
          headers: {
            location: 'https://evil.example/',
            'content-type': 'application/json',
            'cache-control': 'no-store',
          },
        }),
    );
    const answer = await ask('/api/now');
    expect(answer.status).toBe(503);
    expect(answer.headers.get('location')).toBeNull();
  });
});

describe('what it refuses before asking', () => {
  it.each([
    '/api/',
    '/api//evil.example/x',
    '/api/@evil.example',
    '/api/now/',
    '/api/%2e%2e/x',
    '/api/a%2fb',
    '/api/a:b',
    '/api/a.b',
    '/api/../other',
    '/apix/now',
  ])('the path %s', async (path) => {
    expect((await ask(path)).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('nothing after a question mark is passed on', async () => {
    await ask('/api/now?url=https://evil.example/&x=1');
    expect(sent().url).toBe(`${API}/api/now`);
  });

  it.each(['HEAD', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'])('the method %s', async (method) => {
    const answer = await ask('/api/now', { method });
    expect(answer.status).toBe(405);
    expect(answer.headers.get('allow')).toBe('GET, POST');
    expect(upstream).not.toHaveBeenCalled();
  });

  it('a body over the limit, whether or not it says how long it is', async () => {
    const long = 'x'.repeat(MAX_BODY + 1);
    expect((await post('/api/share', long)).status).toBe(413);
    expect((await post('/api/share', 'x', { 'content-length': '5000' })).status).toBe(413);
    let given = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        given += 1000;
        controller.enqueue(new Uint8Array(1000));
      },
    });
    expect((await post('/api/share', endless)).status).toBe(413);
    expect(given).toBeLessThan(10_000);
    expect(upstream).not.toHaveBeenCalled();
    expect((await post('/api/share', 'x'.repeat(MAX_BODY))).status).toBe(200);
  });

  it.each<[string, Env]>([
    ['nothing set', {}],
    ['no secret', { ONAIR_API_URL: API }],
    ['no address', { ONAIR_PROXY_SECRET: SECRET }],
    ['a short secret', { ONAIR_API_URL: API, ONAIR_PROXY_SECRET: 'short' }],
    [
      'a secret no header can hold',
      { ONAIR_API_URL: API, ONAIR_PROXY_SECRET: `${SECRET}\n${SECRET}` },
    ],
    ['another host', { ONAIR_API_URL: 'https://evil.example', ONAIR_PROXY_SECRET: SECRET }],
  ])('everything, with 503, with %s', async (_, env) => {
    const answer = await ask('/api/now', {}, undefined, env);
    expect(answer.status).toBe(503);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(await answer.text()).not.toContain('SECRET');
    expect(upstream).not.toHaveBeenCalled();
  });

  it('takes a Function URL or a loopback address and nothing like them', () => {
    expect(apiOrigin(`${API}/`)).toBe(API);
    expect(apiOrigin('http://127.0.0.1:8787')).toBe('http://127.0.0.1:8787');
    for (const no of [
      undefined,
      '',
      'abc123.lambda-url.us-east-1.on.aws',
      `http://${API.slice(8)}`,
      `${API}.evil.example`,
      `${API}:8443`,
      `${API}/path`,
      `${API}/?q`,
      API.replace('https://', 'https://user:pass@'),
      'http://127.0.0.1',
      'http://192.168.1.4:8787',
    ])
      expect(apiOrigin(no), String(no)).toBeNull();
  });
});

describe('who is answered at which address (#310)', () => {
  const KEY = 'throwaway-check-secret-0123456789abcdef';
  const PAGES = 'https://impressivelyadequate.pages.dev';
  const PREVIEW = 'https://0a1b2c3d.impressivelyadequate.pages.dev';
  const at = (site: string, setting?: string, key?: string, init: RequestInit = {}) =>
    onRequest({
      request: new Request(`${site}/api/now`, {
        ...init,
        headers: key === undefined ? {} : { [CHECK]: key },
      }),
      env: { ...ENV, ONAIR_CHECK_SECRET: setting },
    } as Context);

  it.each([undefined, '', KEY, 'short'])(
    'the domain answers everyone, whatever the setting is: %s',
    async (setting) => {
      for (const key of [undefined, 'wrong', KEY]) {
        const answer = await at(DOMAIN, setting, key);
        expect(answer.status).toBe(200);
        expect(answer.headers.has(GATE)).toBe(false);
      }
    },
  );

  it.each([PAGES, PREVIEW, `${DOMAIN}.`, `${DOMAIN}.evil.example`, 'https://www.radio.example'])(
    '%s answers only the check',
    async (site) => {
      for (const key of [undefined, '', 'wrong', `${KEY}x`, KEY.slice(1), KEY.toUpperCase()]) {
        for (const method of ['GET', 'POST', 'OPTIONS']) {
          const answer = await at(site, KEY, key, { method });
          expect(answer.status).toBe(403);
          expect(answer.headers.get(GATE)).toBe('shut');
          expect(answer.headers.get('cache-control')).toBe('no-store');
          expect(await answer.text()).not.toContain(KEY);
        }
      }
      expect(upstream).not.toHaveBeenCalled();
      expect((await at(site, `${KEY}\n`, KEY)).status).toBe(200);
      expect(JSON.stringify([...sent().headers])).not.toContain(KEY);
    },
  );

  it.each([undefined, '', ' \n'])(
    'without the setting every address answers, as before: %j',
    async (setting) => {
      for (const site of [PAGES, PREVIEW, 'http://127.0.0.1:8788', 'http://localhost:8788'])
        expect((await at(site, setting)).status).toBe(200);
      expect((await at(PAGES, setting, KEY)).status).toBe(200);
      expect(JSON.stringify([...sent().headers])).not.toContain(KEY);
    },
  );

  it('a setting too short to be a secret lets nobody in but at the domain', async () => {
    expect((await at(PAGES, 'short', 'short')).status).toBe(403);
  });
});

describe('what it hands back', () => {
  it('the answer, its status and every cookie, and nobody may keep it', async () => {
    const cookies = [
      '__Host-onair=1.x; Path=/; HttpOnly; Secure',
      'b=2; Expires=Wed, 21 Oct 2026 07:28:00 GMT',
    ];
    upstream.mockResolvedValue(fromApi({ ok: false, error: 'Wrong password' }, 401, cookies));
    const answer = await post('/api/auth/login', '{}');
    expect(answer.status).toBe(401);
    expect(await answer.json()).toEqual({ ok: false, error: 'Wrong password' });
    expect(answer.headers.getSetCookie()).toEqual(cookies);
    expect(answer.headers.get('cache-control')).toBe('no-store');
    expect(answer.headers.get('x-amzn-requestid')).toBeNull();
  });

  it.each([502, 504])('never passes on a %i, which Cloudflare would write over', async (status) => {
    upstream.mockResolvedValue(
      fromApi({ ok: false, error: 'Could not look that song up' }, status),
    );
    const answer = await post('/api/share', '{}');
    expect(answer.status).toBe(503);
    expect(await answer.json()).toEqual({ ok: false, error: 'Could not look that song up' });
  });

  it.each([429, 403, 200, 500])(
    'its own words when AWS answers %i in place of the API',
    async (status) => {
      upstream.mockResolvedValue(
        new Response('{"Message":"theirs"}', {
          status,
          headers: { 'content-type': 'application/json' },
        }),
      );
      const answer = await ask('/api/now');
      expect(answer.status).toBe(503);
      expect(await answer.text()).not.toContain('theirs');
    },
  );

  it('says so when AWS cannot be reached, without the reason', async () => {
    upstream.mockRejectedValue(new Error(`connect ${API} ${SECRET}`));
    const answer = await ask('/api/now');
    expect(answer.status).toBe(503);
    expect(await answer.text()).not.toMatch(/lambda|secret/i);
  });

  it.each([
    ['GET', READ_WAIT],
    ['POST', WRITE_WAIT],
  ])('gives up on a %s after its time, even half way through an answer', async (method, wait) => {
    const clock = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal);
    upstream.mockImplementation(async () => {
      const body = new ReadableStream({
        start: (c) => clock.signal.addEventListener('abort', () => c.error(clock.signal.reason)),
      });
      queueMicrotask(() => clock.abort());
      return new Response(body, { headers: { 'content-type': 'application/json' } });
    });
    const answer = method === 'GET' ? await ask('/api/now') : await post('/api/share', '{}');
    expect(answer.status).toBe(503);
    expect(timeout).toHaveBeenCalledWith(wait);
  });
});
