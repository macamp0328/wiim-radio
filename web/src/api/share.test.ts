// Share on the public site (#186). The Mac's Share is in store.test.ts and has not changed.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSampleAudio } from './audio';
import { createClient, type Fetch } from './client';
import { BASE_NOW, type SampleSet, sampleSet } from './fixtures/sets';
import { createSampleServer } from './sample';
import { createSampleStore } from './sampleStore';
import { publicShare } from './share';
import { SITE_NAME, siteAddress } from './site';
import { createStore, type Store } from './store';

const SITE = 'https://radio.example/';

describe('what Share says on the public site', () => {
  it('names the song, the station, the site and its address', () => {
    const { text, payload } = publicShare(
      { station: 'The Current', title: 'Lariat', artist: 'Stephen Malkmus and The Jicks' },
      SITE,
    );
    expect(text).toBe(
      '"Lariat" by Stephen Malkmus and The Jicks, heard on The Current. Found with On Air: https://radio.example/',
    );
    // The share sheet puts the address after the words: it is in one of the two, never both.
    expect(payload).toEqual({
      title: 'Lariat - Stephen Malkmus and The Jicks',
      text: '"Lariat" by Stephen Malkmus and The Jicks, heard on The Current. Found with On Air:',
      url: SITE,
    });
    expect(`${payload.text} ${payload.url}`).toBe(text);
  });

  it('reads well with no artist', () => {
    const { text, payload } = publicShare({ station: 'WBGO 88.3', title: 'Studio session' }, SITE);
    expect(text).toBe(
      '"Studio session", heard on WBGO 88.3. Found with On Air: https://radio.example/',
    );
    expect(payload.title).toBe('Studio session');
  });

  it('keeps the whole of a very long title', () => {
    const title =
      'Cumbia espantamuertos de la medianoche (The Avener rework) [Live at the Bottom of the Hill, 2019]';
    const { text } = publicShare(
      { station: 'KEXP 90.3', title, artist: 'Sonido Gallo Negro' },
      SITE,
    );
    expect(text).toBe(
      `"${title}" by Sonido Gallo Negro, heard on KEXP 90.3. Found with On Air: https://radio.example/`,
    );
  });

  it('does not quote a title twice', () => {
    const { text } = publicShare(
      { station: 'WFUV', title: '"Heroes"', artist: 'David Bowie' },
      SITE,
    );
    expect(text).toMatch(/^"Heroes" by David Bowie, /);
  });

  it('adds the song link when there is one, and still names the site', () => {
    const link = 'https://music.youtube.com/watch?v=abc';
    const { text, payload } = publicShare(
      { station: 'The Current', title: 'Lariat', artist: 'Stephen Malkmus and The Jicks' },
      SITE,
      link,
    );
    expect(text).toBe(
      '"Lariat" by Stephen Malkmus and The Jicks, heard on The Current. Found with On Air: https://radio.example/\nListen: https://music.youtube.com/watch?v=abc',
    );
    expect(payload.url).toBe(link);
    expect(payload.text).not.toContain(link);
    expect(`${payload.text} ${payload.url}`).toBe(text);
  });

  it('takes the address from the page, and the name from one place', () => {
    expect(siteAddress()).toBe(`${window.location.origin}/`);
    expect(SITE_NAME).toBe('On Air');
  });
});

describe('Share on the public site', () => {
  const song = { station: 'KEXP 90.3', title: 'Aquemini', artist: 'Outkast' };
  const said = '"Aquemini" by Outkast, heard on KEXP 90.3. Found with On Air:';
  const stores: Store[] = [];

  afterEach(() => {
    for (const store of stores.splice(0)) store.destroy();
    Reflect.deleteProperty(navigator, 'share');
    Reflect.deleteProperty(navigator, 'clipboard');
    Reflect.deleteProperty(window, 'isSecureContext');
    Reflect.deleteProperty(document, 'execCommand');
  });

  /** A browser with a share sheet, unless it is given something else to do with one. */
  function sheet(share = vi.fn(async (_: ShareData) => {})) {
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    return share;
  }

  /** The public site with a YouTube key, which it does not launch with. */
  function withKey(): SampleSet {
    const set = sampleSet('hosted');
    if (set.now.youtube) set.now.youtube = { ...set.now.youtube, has_search: true };
    return set;
  }

  /** A public site with a key whose `/api/share` answers as the test says. */
  function answering(answer: () => Promise<Response>): Store {
    const server = createSampleServer({ set: withKey(), clock: () => BASE_NOW });
    const fetch: Fetch = (input, init) =>
      input.endsWith('/api/share') ? answer() : server.fetch(input, init);
    const store = createStore({
      client: createClient({ fetch }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
      seed: server.seed(),
    });
    stores.push(store);
    return store;
  }

  const make = (set: SampleSet | 'hosted' = 'hosted') => {
    const s = createSampleStore({ set });
    stores.push(s.store);
    return s;
  };
  const share = (store: Store) => store.getSnapshot().actions.share(song);

  it('opens the share sheet at once, asking the server nothing when there is no key', async () => {
    const open = sheet();
    const s = make();
    const done = share(s.store);
    // Before anything is awaited: a browser only opens its sheet right after a tap.
    expect(open).toHaveBeenCalledWith({
      title: 'Aquemini - Outkast',
      text: said,
      url: siteAddress(),
    });
    expect(await done).toEqual({ kind: 'shared' });
    expect(s.server.calls).not.toContain('POST /api/share');
    expect(s.store.getSnapshot().toast).toBeNull();
  });

  it('says nothing when the share sheet is closed', async () => {
    sheet(
      vi.fn(async () => {
        throw new DOMException('closed', 'AbortError');
      }),
    );
    const { store } = make();
    expect(await share(store)).toEqual({ kind: 'cancelled' });
    expect(store.getSnapshot().toast).toBeNull();
  });

  it('copies the words and the address when there is no share sheet', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { store } = make();
    expect(await share(store)).toEqual({ kind: 'copied' });
    expect(writeText).toHaveBeenCalledWith(`${said} ${siteAddress()}`);
    expect(store.getSnapshot().toast).toMatchObject({ kind: 'ok' });
  });

  it('gives the text to copy by hand when nothing else works', async () => {
    document.execCommand = vi.fn(() => false);
    const { store } = make();
    expect(await share(store)).toEqual({
      kind: 'copy-dialog',
      text: `${said} ${siteAddress()}`,
    });
  });

  it('shares the song link too when the site has a key', async () => {
    const open = sheet();
    const s = make(withKey());
    expect(await share(s.store)).toEqual({ kind: 'shared' });
    expect(s.server.calls).toContain('POST /api/share');
    expect(open).toHaveBeenCalledWith({
      title: 'Aquemini - Outkast',
      text: `${said} ${siteAddress()}\nListen:`,
      url: expect.stringContaining('music.youtube.com'),
    });
  });

  const json = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));

  it.each([
    ['set-up is missing', () => json({ ok: false, needs_setup: true, error: 'No key' })],
    ['the match is unsure', () => json({ ok: false, uncertain: true, error: 'Not sure' })],
    ['the day is used up', () => json({ ok: false, error: 'No more song links today.' })],
    ['the server is in trouble', () => json({ ok: false, error: 'Could not' }, 502)],
    ['nothing answers', () => Promise.reject(new TypeError('offline'))],
  ])('never ends in an error: %s', async (_, answer) => {
    const open = sheet();
    const store = answering(answer);
    expect(await share(store)).toEqual({ kind: 'shared' });
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ text: said, url: siteAddress() }));
    expect(store.getSnapshot().toast).toBeNull();
  });
});

describe('which site the page is on', () => {
  afterEach(() => vi.unstubAllEnvs());

  const blank = () =>
    createStore({
      client: createClient({ fetch: () => new Promise(() => {}) }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    }).getSnapshot();

  it('is the public one with no house or behind a lock, and the Mac in the house', () => {
    for (const set of ['hosted', 'phone'] as const) {
      expect(createSampleStore({ set }).store.getSnapshot().publicSite, set).toBe(true);
    }
    for (const set of ['house', 'no-speakers', 'no-youtube'] as const) {
      expect(createSampleStore({ set }).store.getSnapshot().publicSite, set).toBe(false);
    }
  });

  it('is not taken for the public one before the first answer, unless built for it', () => {
    expect(blank().publicSite).toBe(false);
    vi.stubEnv('VITE_ONAIR_HOSTED', '1');
    expect(blank().publicSite).toBe(true);
  });

  it('is the public one while the lock is up, before any station is known', async () => {
    const { store } = createSampleStore({ set: 'locked' });
    await store.getSnapshot().actions.refresh();
    expect(store.getSnapshot()).toMatchObject({ locked: true, publicSite: true });
    await store.getSnapshot().actions.unlock('right');
    expect(store.getSnapshot()).toMatchObject({ locked: false, publicSite: true });
    store.destroy();
  });
});
