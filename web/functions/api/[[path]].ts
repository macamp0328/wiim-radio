// The public site's proxy (#94), a Cloudflare Pages Function: every /api/* request of the page comes here,
// and is asked of the AWS Lambda Function URL that hosted/api.py answers. So the page has one address for
// everything, and its session cookie is its own.
//
// It adds what only it knows: a secret that api.py wants to see, the visitor's country, city and rounded place
// (Cloudflare's guess from the address, for the map and for words abroad) and the visitor's address (for counting wrong
// passwords, and how many listen from one address).
// The request it sends is made afresh, so nothing a visitor writes in a header of that kind gets through.
//
// Its two settings are secrets of the Pages project, and without good ones it answers 503:
//   ONAIR_API_URL        the Function URL (or a loopback address, for trying it on this computer)
//   ONAIR_PROXY_SECRET   the template's ProxySecret, 32 characters or more
//
// The brake and the other rules at Cloudflare are rules of the site's own domain (docs/going-live.md, step 8), and
// this function is reached at the Pages project's addresses too. So at any address but the domain it answers only
// our own check after a deploy, which sends a third secret of the project (#310):
//   ONAIR_CHECK_SECRET   32 characters or more, the same as in GitHub's environment `public-site`
// Without that setting every address is answered, as before there was one: a deploy must never depend on it. The domain
// never looks at it. A refusal carries GATE, by which hosted/autodeploy.py knows it from a site that is not well.
//
// It never answers 502 or 504, not even when api.py does: at a domain of its own Cloudflare puts its own words
// ("error code: 502") in place of the body of those two. 503 it leaves as it was sent.
//
// It writes no log line at all: there would be an address, a place or a secret near every one of them.

import site from '../../site.json';

export interface Env {
  ONAIR_API_URL?: string;
  ONAIR_PROXY_SECRET?: string;
  ONAIR_CHECK_SECRET?: string;
}

/** The part of Cloudflare's request that is used here: where it thinks the visitor is, all of it text. */
interface Place {
  country?: unknown;
  regionCode?: unknown;
  city?: unknown;
  latitude?: unknown;
  longitude?: unknown;
}

export interface Context {
  request: Request & { cf?: Place };
  env: Env;
}

export const MAX_BODY = 4096; // bytes, as MAX_BODY in hosted/api.py
export const MIN_SECRET = 32;
export const CHECK = 'x-onair-check'; // the check's secret comes in this one, and goes no further
export const GATE = 'x-onair-gate';
const DOMAIN = new URL(site.address).hostname;
// The function has 15 seconds (hosted/template.yaml) and the page waits 15 for a read and 25 for the rest.
export const READ_WAIT = 14_000;
export const WRITE_WAIT = 20_000;

// What a page that is playing says, for the listener counts (hosted/listeners.py): a slot and a
// random id of 32 hex digits, and nothing else goes through under this name.
const LISTENING = /^\d{1,3}\.[0-9a-f]{32}$/;
const FUNCTION_URL = /^[a-z0-9]+\.lambda-url\.[a-z0-9-]+\.on\.aws$/;
const LOOPBACK = ['127.0.0.1', 'localhost'];
const PATH = /^\/api(?:\/[A-Za-z0-9_-]+)+$/;

function say(status: number, error: string, more: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ ok: false, error }), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...more,
    },
  });
}

/** Where to ask, or null for a setting that is not a Function URL. */
export function apiOrigin(setting: string | undefined): string | null {
  let url: URL;
  try {
    url = new URL((setting ?? '').trim());
  } catch {
    return null;
  }
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
  const aws = url.protocol === 'https:' && !url.port && FUNCTION_URL.test(url.hostname);
  const here = url.protocol === 'http:' && url.port !== '' && LOOPBACK.includes(url.hostname);
  return aws || here ? url.origin : null;
}

/** To one decimal place, about 10 km: all the map needs. */
function rounded(value: unknown): string | null {
  const n = typeof value === 'string' && value.trim() ? Number(value) : Number.NaN;
  return Number.isFinite(n) ? n.toFixed(1) : null;
}

/**
 * The headers of the request to AWS. Made from nothing: a visitor's own are left behind but for two,
 * and `x-listening`, which goes on under the proxy's own name if it has the right shape.
 */
function outgoing(request: Context['request'], secret: string): Headers {
  const headers = new Headers({ accept: 'application/json', 'x-onair-proxy-secret': secret });
  for (const name of ['content-type', 'cookie']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const listening = request.headers.get('x-listening');
  if (listening && LISTENING.test(listening)) headers.set('x-onair-listening', listening);
  // Cloudflare writes this one itself, over anything the visitor sent.
  const address = request.headers.get('cf-connecting-ip');
  if (address) headers.set('x-onair-address', address);
  const country = request.cf?.country;
  if (typeof country === 'string' && /^[A-Z]{2}$/.test(country)) {
    headers.set('x-onair-country', country);
  }
  // The state, in the USA only: the page picks that state's NPR station by it (#38).
  const state = request.cf?.regionCode;
  if (country === 'US' && typeof state === 'string' && /^[A-Z]{2}$/.test(state)) {
    headers.set('x-onair-region', state);
  }
  const latitude = rounded(request.cf?.latitude);
  const longitude = rounded(request.cf?.longitude);
  if (latitude !== null && longitude !== null) {
    headers.set('x-onair-latitude', latitude);
    headers.set('x-onair-longitude', longitude);
    const city = request.cf?.city;
    if (typeof city === 'string' && city) {
      headers.set('x-onair-city', encodeURIComponent(city.replace(/\p{Surrogate}/gu, '')));
    }
  }
  return headers;
}

/** The body, or null once it is longer than it may be. What it says about its own length is not trusted. */
async function readBody(request: Request): Promise<Uint8Array | null> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return null;
  const body = new Uint8Array(MAX_BODY);
  let length = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > MAX_BODY) {
      await reader.cancel().catch(() => {});
      return null;
    }
    body.set(value, length);
    length += value.length;
  }
  return body.slice(0, length);
}

/** Are the two the same? Compared as hashes and to the end, so the time it takes tells nothing about the secret. */
async function same(one: string, other: string): Promise<boolean> {
  const hash = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([hash(one), hash(other)]);
  return a.reduce((differs, byte, i) => differs | (byte ^ (b[i] ?? 0)), 0) === 0;
}

/** May this address be answered? A secret that is set but too short to be one lets nobody in. */
async function allowed(request: Request, setting: string | undefined): Promise<boolean> {
  if (new URL(request.url).hostname === DOMAIN) return true;
  const secret = (setting ?? '').trim();
  if (!secret) return true;
  return secret.length >= MIN_SECRET && (await same(request.headers.get(CHECK) ?? '', secret));
}

async function forward({ request, env }: Context): Promise<Response> {
  if (!(await allowed(request, env.ONAIR_CHECK_SECRET))) {
    return say(403, `On Air is at ${site.address}`, { [GATE]: 'shut' });
  }
  const origin = apiOrigin(env.ONAIR_API_URL);
  const secret = (env.ONAIR_PROXY_SECRET ?? '').trim();
  if (!origin || secret.length < MIN_SECRET || !/^[\x21-\x7e]+$/.test(secret)) {
    return say(503, 'This site is not set up yet');
  }
  const { method } = request;
  if (method !== 'GET' && method !== 'POST') {
    return say(405, 'Only GET and POST work here', { allow: 'GET, POST' });
  }
  // Letters, digits and dashes between slashes, so what is asked for can only ever be a path. The API reads
  // nothing after a question mark, so that is left behind.
  const { pathname } = new URL(request.url);
  if (!PATH.test(pathname)) return say(404, 'No such station or action');
  const body = method === 'POST' ? await readBody(request) : undefined;
  if (body === null) return say(413, 'Request body too large');

  const signal = AbortSignal.timeout(method === 'GET' ? READ_WAIT : WRITE_WAIT);
  let answer: Response;
  let text: string;
  try {
    answer = await fetch(origin + pathname, {
      method,
      headers: outgoing(request, secret),
      body: body as BodyInit | undefined,
      redirect: 'manual', // the API never sends anyone elsewhere, and the secret goes to no other host
      signal,
    });
    text = await answer.text();
  } catch {
    return signal.aborted
      ? say(503, 'The radio took too long to answer')
      : say(503, 'The radio could not be reached');
  }
  // api.py marks everything it says as JSON that nobody may keep. Anything else is AWS talking (too many
  // requests at once, the function switched off, a permission missing) and means nothing to the page.
  const type = answer.headers.get('content-type') ?? '';
  const ours =
    type.startsWith('application/json') && answer.headers.get('cache-control') === 'no-store';
  if (!ours || (answer.status >= 300 && answer.status < 400)) {
    return say(503, 'The radio is not answering just now');
  }
  const headers = new Headers({
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  for (const cookie of answer.headers.getSetCookie()) headers.append('set-cookie', cookie);
  const status = answer.status === 502 || answer.status === 504 ? 503 : answer.status;
  return new Response(text, { status, headers });
}

export async function onRequest(context: Context): Promise<Response> {
  try {
    return await forward(context);
  } catch {
    return say(503, 'The radio could not be reached'); // a visitor who hung up half way, for one
  }
}
