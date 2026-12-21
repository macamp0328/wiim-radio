import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient, type Fetch } from './client';

const reply = (body: unknown, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

afterEach(() => vi.useRealTimers());

describe('client', () => {
  it("asks the same-origin addresses today's page does", async () => {
    const seen: string[] = [];
    const fetch: Fetch = async (input, init) => {
      seen.push(`${init?.method} ${input}`);
      return reply({ ok: true });
    };
    const c = createClient({ fetch });
    await c.now();
    await c.history(13);
    await c.guide();
    await c.saved();
    await c.status();
    await c.version();
    await c.play(4);
    await c.stop();
    await c.syncSaved();
    await c.applyPresets('192.0.2.10');
    expect(seen).toEqual([
      'GET /api/now',
      'GET /api/history/13',
      'GET /api/guide',
      'GET /api/saved',
      'GET /api/status',
      'GET /api/version',
      'POST /api/play/4',
      'POST /api/stop',
      'POST /api/saved/sync',
      'POST /api/presets/apply',
    ]);
  });

  it('sends JSON bodies for save, share, presets and YouTube config', async () => {
    const bodies: Record<string, unknown> = {};
    const fetch: Fetch = async (input, init) => {
      bodies[input] = {
        type: new Headers(init?.headers).get('Content-Type'),
        body: JSON.parse(String(init?.body)),
      };
      return reply({ ok: true });
    };
    const c = createClient({ fetch });
    await c.save({ station: 'KEXP 90.3', title: 'Aquemini' });
    await c.share({ station: 'KEXP 90.3', title: 'Aquemini', artist: 'Outkast' });
    await c.applyPresets('192.0.2.10');
    await c.youtubeConfig({ api_key: 'key' });
    expect(bodies['/api/save']).toEqual({
      type: 'application/json',
      body: { station: 'KEXP 90.3', title: 'Aquemini', artist: '', album: '' },
    });
    expect(bodies['/api/share']).toMatchObject({ body: { artist: 'Outkast' } });
    expect(bodies['/api/presets/apply']).toMatchObject({ body: { ip: '192.0.2.10' } });
    expect(bodies['/api/youtube/config']).toMatchObject({ body: { api_key: 'key' } });
  });

  it('gives back the answer as a value', async () => {
    const c = createClient({ fetch: async () => reply({ slot: 3, name: 'x', entries: [] }) });
    expect(await c.history(3)).toEqual({ ok: true, data: { slot: 3, name: 'x', entries: [] } });
  });

  it('reads a switch already underway (409) as busy, with the switch', async () => {
    const switching = { slot: 7, name: 'WYEP 91.3', started: 5 };
    const c = createClient({
      fetch: async () =>
        reply({ ok: false, busy: true, switching, error: 'Switching to WYEP 91.3' }, 409),
    });
    const r = await c.play(1);
    expect(r).toEqual({
      ok: false,
      error: { kind: 'busy', message: 'Switching to WYEP 91.3', status: 409, switching },
    });
  });

  it('reads a YouTube problem that needs set-up as `setup`', async () => {
    const c = createClient({
      fetch: async () => reply({ ok: false, error: 'Sign-in expired', needs_setup: true }, 502),
    });
    const r = await c.syncSaved();
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.error).toMatchObject({ kind: 'setup', message: 'Sign-in expired', status: 502 });
  });

  it("uses the server's words for any other refusal, or a plain fallback", async () => {
    const said = createClient({
      fetch: async () => reply({ ok: false, error: 'No streamer found on the network' }, 502),
    });
    const r1 = await said.play(1);
    if (!r1.ok)
      expect(r1.error).toMatchObject({
        kind: 'http',
        message: 'No streamer found on the network',
        status: 502,
      });
    const silent = createClient({ fetch: async () => reply('<html>oops</html>', 500) });
    const r2 = await silent.play(1);
    if (!r2.ok)
      expect(r2.error).toMatchObject({ kind: 'http', message: 'That did not work', status: 500 });
  });

  it('turns a dead network into a value, never a throw', async () => {
    const c = createClient({
      fetch: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    expect(await c.now()).toEqual({
      ok: false,
      error: { kind: 'network', message: 'Dashboard server not reachable' },
    });
  });

  it('does not take an answer that is not JSON for the dashboard', async () => {
    const c = createClient({ fetch: async () => reply('<html>sign in to this wifi</html>') });
    const r = await c.now();
    expect(r.ok).toBe(false);
  });

  it('gives up on a call that takes too long', async () => {
    vi.useFakeTimers();
    const fetch: Fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      });
    const c = createClient({ fetch, readTimeout: 1000, writeTimeout: 5000 });
    const pending = c.now();
    await vi.advanceTimersByTimeAsync(1001);
    expect(await pending).toEqual({
      ok: false,
      error: { kind: 'timeout', message: 'The dashboard took too long to answer' },
    });
    const slow = c.play(1);
    await vi.advanceTimersByTimeAsync(1001);
    // A write waits longer than a read.
    await vi.advanceTimersByTimeAsync(4000);
    const r = await slow;
    expect(r.ok === false && r.error.kind).toBe('timeout');
  });
});
