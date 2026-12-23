import { describe, expect, it } from 'vitest';
import { BASE_NOW, SAMPLE_PLACE, SAMPLE_SET_NAMES, sampleSet } from './fixtures/sets';
import { createSampleServer, sampleHistory, sampleListeners } from './sample';

describe('sample sets', () => {
  it.each(SAMPLE_SET_NAMES)('%s: every station has a look', (name) => {
    const { now } = sampleSet(name);
    expect(now.stations.length).toBeGreaterThanOrEqual(13);
    for (const st of now.stations) {
      expect(st.look, st.name).not.toBeNull();
      expect(typeof st.look?.hue).toBe('number');
      expect(typeof st.look?.lightness).toBe('number');
      expect(st.look?.zone).toMatch(/\//);
    }
  });

  it.each(SAMPLE_SET_NAMES)('%s: holds no real address, playlist link or file path', (name) => {
    const text = JSON.stringify(sampleSet(name));
    expect(text).not.toMatch(/\b192\.168\./);
    expect(text).not.toMatch(/\b10\.\d+\.\d+\.\d+\b/);
    expect(text).not.toMatch(/\b172\.(1[6-9]|2\d|3[01])\./);
    expect(text).not.toMatch(/\.local\b/);
    expect(text).not.toMatch(/\/Users\//);
    expect(text).not.toMatch(/list=PL/);
    expect(text).not.toMatch(/client_secret|refresh_token|api_key/i);
  });

  it('puts the listener at a made-up place, except in the set with none', () => {
    for (const name of SAMPLE_SET_NAMES) {
      const { listener } = sampleSet(name).now;
      expect(listener, name).toEqual(name === 'no-place' ? null : SAMPLE_PLACE);
    }
    // One decimal place, as the server rounds it.
    expect(SAMPLE_PLACE).toEqual({ lat: 19.8, lon: -95.8, city: 'Sampleton' });
  });

  it('keeps the streamers on documentation addresses', () => {
    for (const d of sampleSet('house').now.devices ?? []) expect(d.ip).toMatch(/^192\.0\.2\./);
  });

  it('pads the lineup to eighteen with the five stations that are not in it', () => {
    const { now, status, guide } = sampleSet('padded');
    expect(now.stations).toHaveLength(18);
    expect(now.stations.slice(13).map((s) => s.name)).toEqual([
      'KALX 90.7',
      'KMHD 89.1',
      'KUVO 89.3',
      'WMOT 89.5',
      'WFMU 91.1',
    ]);
    // The values in docs/design/tokens.md.
    const kmhd = now.stations[14];
    expect(kmhd?.look).toEqual({
      hue: 146,
      lightness: 0.8,
      pulse: { kind: 'swing', period: 2.1 },
      lat: 45.52,
      lon: -122.68,
      zone: 'America/Los_Angeles',
      frequency: 89.1,
      signal: true,
    });
    expect(status.feeds).toHaveLength(18);
    expect(guide.stations).toHaveLength(18);
    expect(now.stations.slice(13).every((s) => !s.preset)).toBe(true);
  });

  it('leaves `devices` out of the hosted set, like a hosted server', () => {
    expect('devices' in sampleSet('hosted').now).toBe(false);
    expect(sampleSet('house').now.devices).toHaveLength(3);
  });

  it('answers the hosted sets as the public server does today', () => {
    for (const name of ['hosted', 'locked'] as const) {
      const { now, saved, status } = sampleSet(name);
      expect(now.youtube?.has_search).toBe(false);
      expect(now.saved_count).toBe(0);
      expect(saved.items).toEqual([]);
      expect(status.streamers).toEqual([]);
      expect('updates' in status).toBe(false);
      expect(status.https.mode).toBe('proxy');
    }
  });

  it('gives each caller its own copy', () => {
    const a = sampleSet('house');
    const b = sampleSet('house');
    a.now.stations.length = 0;
    expect(b.now.stations.length).toBe(13);
  });

  it('never has a failing feed that last answered after it began to fail', () => {
    for (const name of SAMPLE_SET_NAMES) {
      for (const feed of sampleSet(name).status.feeds) {
        if (feed.failing_since === null || feed.good === null) continue;
        expect(feed.good, `${name}: ${feed.name}`).toBeLessThanOrEqual(feed.failing_since);
      }
    }
  });

  it('keeps stations on look: a steady one has no period', () => {
    const wunc = sampleSet('house').now.stations.find((s) => s.name.startsWith('WUNC'));
    expect(wunc?.look?.pulse).toEqual({ kind: 'steady', period: null });
  });
});

describe('sampleListeners', () => {
  it('is a small number that stays the same for a station', () => {
    for (let slot = 1; slot <= 20; slot++) {
      const n = sampleListeners(slot);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(11);
      expect(sampleListeners(slot)).toBe(n);
    }
    expect(new Set([1, 2, 3, 4, 5, 6].map(sampleListeners)).size).toBeGreaterThan(3);
  });
});

describe('sampleHistory', () => {
  it('lists ten, newest first, starting with the song on now', () => {
    const st = sampleSet('house').now.stations[0];
    if (!st) throw new Error('no station');
    const h = sampleHistory(st, BASE_NOW);
    expect(h.entries).toHaveLength(10);
    expect(h.entries[0]?.title).toBe(st.title);
    const starts = h.entries.map((e) => e.started ?? 0);
    expect([...starts].sort((a, b) => b - a)).toEqual(starts);
  });

  it("lists a programme station's programme alone", () => {
    const wunc = sampleSet('house').now.stations.find((s) => s.kind === 'programme');
    if (!wunc) throw new Error('no programme station');
    expect(sampleHistory(wunc, BASE_NOW).entries).toHaveLength(1);
  });
});

describe('sample server', () => {
  const clock = () => BASE_NOW;

  it('moves the recorded moment to now', async () => {
    let t = BASE_NOW + 86400 * 3;
    const server = createSampleServer({ set: 'house', clock: () => t });
    const body = await (await server.fetch('/api/now')).json();
    expect(body.now).toBe(t);
    expect(body.age).toBeLessThan(31);
    expect(body.updated).toBeGreaterThan(t - 31);
    const kutx = body.stations[0];
    expect(kutx.started).toBeLessThanOrEqual(t);
    expect(kutx.started).toBeGreaterThan(t - kutx.duration - 1);
    t += 100;
    const later = await (await server.fetch('/api/now')).json();
    expect(later.stations[0].started).toBeGreaterThan(t - kutx.duration - 1);
  });

  it('sends the listener in /api/now as the server does, null when not known', async () => {
    const ask = async (set: 'house' | 'no-place') =>
      (await createSampleServer({ set, clock }).fetch('/api/now')).json();
    expect((await ask('house')).listener).toEqual(SAMPLE_PLACE);
    expect(await ask('no-place')).toHaveProperty('listener', null);
  });

  it('answers every address the page reads', async () => {
    const server = createSampleServer({ set: 'house', clock });
    for (const path of [
      '/api/now',
      '/api/history/1',
      '/api/guide',
      '/api/saved',
      '/api/status',
      '/api/version',
    ]) {
      expect((await server.fetch(path)).status, path).toBe(200);
    }
    expect((await server.fetch('/api/history/99')).status).toBe(404);
    expect((await server.fetch('/api/nothing')).status).toBe(404);
  });

  it('refuses a second switch while one is underway (409)', async () => {
    const server = createSampleServer({ set: 'switching', clock });
    const res = await server.fetch('/api/play/1', { method: 'POST' });
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body).toMatchObject({ busy: true, switching: { slot: 7 } });
  });

  it('cannot play in a hosted set: no streamers', async () => {
    const server = createSampleServer({ set: 'hosted', clock });
    expect((await server.fetch('/api/play/1', { method: 'POST' })).status).toBe(502);
  });

  it('has followers that say "stop" and "Unknown" for themselves, as real ones do', async () => {
    let t = BASE_NOW;
    const server = createSampleServer({ set: 'stopped', clock: () => t });
    const devices = async () => (await (await server.fetch('/api/now')).json()).devices;
    const own = { state: 'stop', title: 'Unknown', artist: 'Unknown', grouped: true, synced: true };
    expect((await devices()).slice(1)).toMatchObject([own, own]);
    await server.fetch('/api/play/4', { method: 'POST' });
    t += 60;
    const playing = await devices();
    expect(playing[0]).toMatchObject({ state: 'play', slot: 4 });
    expect(playing.slice(1)).toMatchObject([own, own]);
    for (const d of sampleSet('house').now.devices?.slice(1) ?? []) expect(d).toMatchObject(own);
  });

  it('will not write presets to a streamer whose firmware changed', async () => {
    const server = createSampleServer({ set: 'needs-look', clock });
    const devices = (await (await server.fetch('/api/now')).json()).devices;
    const [, kitchen, bedroom] = devices;
    const refused = await server.fetch('/api/presets/apply', {
      method: 'POST',
      body: JSON.stringify({ ip: bedroom.ip }),
    });
    expect(refused.status).toBe(409);
    const done = await (
      await server.fetch('/api/presets/apply', {
        method: 'POST',
        body: JSON.stringify({ ip: kitchen.ip }),
      })
    ).json();
    expect(done).toMatchObject({ ok: true, written: 2 });
  });
});
