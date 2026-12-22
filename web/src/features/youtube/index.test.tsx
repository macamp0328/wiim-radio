import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createSampleStore,
  createStore,
  type Fetch,
  OnAirProvider,
  type SampleSetName,
  type Store,
  sampleSet,
} from '../../api';
import { httpsOnly, NOT_HTTPS, SAVED_NO_SIGN_IN } from './Credentials';
import YouTube, { type YouTubeProps } from './index';
import type { PageAddress } from './signin';

const ON_THE_MAC: PageAddress = new URL('http://localhost:8377/');
const ON_A_PHONE: PageAddress = new URL('http://onair.local/');

// Made up: no real client or secret is ever typed anywhere.
const ID = 'made-up-client-id-4721.apps.googleusercontent.com';
const SECRET = 'made-up-secret-9f3c';

const stores: Store[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.destroy();
  localStorage.clear();
  sessionStorage.clear();
});

function show(store: Store, props: YouTubeProps = {}) {
  stores.push(store);
  return render(
    <OnAirProvider store={store}>
      <YouTube address={ON_THE_MAC} {...props} />
    </OnAirProvider>,
  );
}

const sample = (set: SampleSetName, props?: YouTubeProps) => {
  const made = createSampleStore({ set });
  const view = show(made.store, props);
  return { ...made, view };
};

/** A store whose `POST /api/youtube/config` is answered by the test, and remembered. */
function holding(set: SampleSetName = 'no-youtube') {
  const server = createSampleServer({ set });
  const sent: string[] = [];
  let answer: (response: Response) => void = () => {};
  const fetch: Fetch = (input, init) => {
    if (input !== '/api/youtube/config') return server.fetch(input, init);
    sent.push(String(init?.body));
    return new Promise((resolve) => {
      answer = resolve;
    });
  };
  const store = createStore({
    client: createClient({ fetch }),
    audio: createSampleAudio(),
    storage: null,
    poll: false,
    seed: server.seed(),
  });
  const reply = (body: unknown, status = 200) =>
    act(async () => {
      answer(new Response(JSON.stringify(body), { status }));
    });
  return { store, sent, reply };
}

/** The line under the key: what became of the last press. */
const said = () => document.querySelector('.yt-answer');
const clientId = () => screen.getByLabelText<HTMLInputElement>('Client ID');
const secret = () => screen.getByLabelText<HTMLInputElement>('Client Secret');
const goKey = () =>
  screen.getByRole('button', { name: /Save & Sign in with Google|Reconnect with Google/ });

function fillAndSend() {
  fireEvent.change(clientId(), { target: { value: ` ${ID} ` } });
  fireEvent.change(secret(), { target: { value: SECRET } });
  fireEvent.click(goKey());
}

const okAnswer = (authorize_url: string) => ({ ok: true, status: {}, authorize_url });

/** Every place a secret must not be once it has been sent. */
function expectGone(store: Store) {
  for (const value of [ID, SECRET]) {
    expect(document.body.innerHTML).not.toContain(value);
    for (const input of document.querySelectorAll('input')) expect(input.value).not.toBe(value);
    expect(JSON.stringify(store.getSnapshot())).not.toContain(value);
    expect(JSON.stringify({ ...localStorage })).not.toContain(value);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(value);
    expect(window.location.href).not.toContain(value);
    expect(document.cookie).not.toContain(value);
  }
}

describe('the three cases', () => {
  it('connected: the playlist, the songs waiting, a Sync key and a Reconnect key', async () => {
    const { server } = sample('house');
    await act(async () => {});
    expect(screen.getByText('Connected to YouTube Music')).toBeInTheDocument();
    expect(screen.getByText(/^Playlist:/)).toHaveTextContent('Playlist: On Air');
    expect(screen.getByText('1 saved song waiting to sync.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync pending songs' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Reconnect with Google' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Sign in with Google/ })).toBeNull();
    expect(clientId()).toHaveAttribute('placeholder', 'Leave blank to keep saved Client ID');
    expect(server.calls).toContain('GET /api/saved');
  });

  it('Sync sends the songs, then has nothing left to do', async () => {
    const { server } = sample('house');
    await act(async () => {});
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sync pending songs' }));
    });
    expect(server.calls).toContain('POST /api/saved/sync');
    expect(screen.getByText('All saved songs are synced.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync pending songs' })).toBeDisabled();
  });

  it('links the playlist when the server gives its address', async () => {
    const set = sampleSet('house');
    if (set.now.youtube)
      set.now.youtube = { ...set.now.youtube, playlist_url: 'https://music.youtube.com/playlist' };
    show(createSampleStore({ set }).store);
    await act(async () => {});
    expect(screen.getByRole('link', { name: 'On Air, late evenings' })).toHaveAttribute(
      'href',
      'https://music.youtube.com/playlist',
    );
  });

  it('new: not connected, the steps, and Save & Sign in', async () => {
    sample('no-youtube');
    await act(async () => {});
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.getByText(/Connect a free Google OAuth client/)).toBeInTheDocument();
    expect(screen.getByText('3 saved songs waiting to sync.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sync pending songs' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Save & Sign in with Google' })).toBeEnabled();
    expect(clientId()).toHaveAttribute('placeholder', '1234567890-xxxx.apps.googleusercontent.com');
    expect(secret()).toHaveAttribute('placeholder', 'GOCSPX-...');
    expect(screen.getByLabelText('Playlist name')).toHaveValue('On Air');
    expect(screen.getByText('http://localhost:8377/oauth/callback')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Google Cloud Console' })).toHaveAttribute(
      'href',
      'https://console.cloud.google.com/',
    );
  });

  it('expired: says so, and offers Reconnect', async () => {
    const set = sampleSet('house');
    if (set.now.youtube)
      set.now.youtube = { ...set.now.youtube, connected: false, auth_expired: true };
    show(createSampleStore({ set }).store);
    await act(async () => {});
    expect(screen.getByText('Sign-in expired')).toBeInTheDocument();
    expect(
      screen.getByText('Your YouTube sign-in expired. Click below to reconnect.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Not connected')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sync pending songs' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reconnect with Google' })).toBeEnabled();
  });

  it('hosted: one line, no fields and no keys', () => {
    const { server } = sample('hosted');
    expect(screen.getByText('YouTube Music sign-in on this site comes later.')).toBeInTheDocument();
    expect(document.querySelectorAll('input, button, a')).toHaveLength(0);
    expect(server.calls).toEqual([]);
  });
});

describe('what is read aloud', () => {
  it('uses live regions, leaving role="status" to the one toast', () => {
    sample('house');
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(2);
  });
});

describe('the steps', () => {
  it('are each tickable, and counted', () => {
    sample('no-youtube');
    expect(screen.getByText('Tick as you go')).toBeInTheDocument();
    const tick = (n: number) => screen.getByRole('button', { name: `Step ${n} done` });
    expect(tick(1)).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(tick(1));
    expect(tick(1)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('1 of 4 done')).toBeInTheDocument();
    for (const n of [2, 3, 4]) fireEvent.click(tick(n));
    expect(screen.getByText('All done')).toBeInTheDocument();
    fireEvent.click(tick(3));
    expect(screen.getByText('3 of 4 done')).toBeInTheDocument();
  });
});

describe('Open on your Mac', () => {
  it('shows from an address Google cannot send you back to', () => {
    sample('house', { address: ON_A_PHONE });
    expect(screen.getByRole('note')).toHaveTextContent('Open on your Mac');
    expect(screen.getByText('http://localhost:8377/youtube/setup')).toBeInTheDocument();
  });

  it('does not show on the Mac itself', () => {
    sample('house');
    expect(screen.queryByText('Open on your Mac')).toBeNull();
  });
});

describe('the fields are write-only', () => {
  it('are a password box and a text box that remember nothing', () => {
    sample('no-youtube');
    expect(secret()).toHaveAttribute('type', 'password');
    for (const field of [clientId(), secret()]) {
      expect(field).toHaveAttribute('autocomplete', 'off');
      expect(field).not.toHaveAttribute('name');
      expect(field).not.toHaveAttribute('value');
      expect(field.value).toBe('');
    }
  });

  it('are emptied as they are sent, and stay gone after a save', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m),
    );
    const { store, sent, reply } = holding();
    show(store, { go: () => {} });
    fillAndSend();
    // Sent (trimmed), and gone before the answer is back.
    expect(JSON.parse(sent[0] ?? '{}')).toEqual({
      client_id: ID,
      client_secret: SECRET,
      playlist_name: 'On Air',
    });
    expect(said()).toHaveTextContent('Saving...');
    expect(goKey()).toBeDisabled();
    expectGone(store);
    await reply(okAnswer('https://accounts.google.com/o/oauth2/v2/auth?state=made-up'));
    expectGone(store);
    for (const log of logs) expect(log).not.toHaveBeenCalled();
  });

  it('are emptied when the save fails too, and the key can be pressed again', async () => {
    const { store, reply } = holding();
    show(store);
    fillAndSend();
    await reply({ ok: false, error: 'YouTube integration is not initialized' }, 503);
    expect(said()).toHaveTextContent('YouTube integration is not initialized');
    expect(said()).toHaveAttribute('data-failed', 'true');
    expect(goKey()).toBeEnabled();
    expectGone(store);
  });

  it('send once, however often the form is submitted while it waits', () => {
    const { store, sent } = holding();
    show(store);
    fillAndSend();
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
    expect(sent).toHaveLength(1);
  });
});

describe('going to Google', () => {
  it('follows the https address the server answers with', async () => {
    const go = vi.fn();
    const { store, reply } = holding();
    show(store, { go });
    fillAndSend();
    await reply(okAnswer('https://accounts.google.com/o/oauth2/v2/auth?state=made-up'));
    expect(go).toHaveBeenCalledExactlyOnceWith(
      'https://accounts.google.com/o/oauth2/v2/auth?state=made-up',
    );
    expect(said()).toHaveTextContent('Redirecting to Google...');
    expect(goKey()).toBeDisabled();
  });

  it('lets the key be pressed again when Back restores the page', async () => {
    const { store, reply } = holding();
    show(store, { go: () => {} });
    fillAndSend();
    await reply(okAnswer('https://accounts.google.com/made-up'));
    act(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    expect(goKey()).toBeEnabled();
  });

  it.each([
    'http://accounts.google.com/o/oauth2/v2/auth',
    'javascript:alert(1)',
    '//accounts.google.com',
  ])('refuses %s', async (address) => {
    const go = vi.fn();
    const { store, reply } = holding();
    show(store, { go });
    fillAndSend();
    await reply(okAnswer(address));
    expect(go).not.toHaveBeenCalled();
    expect(said()).toHaveTextContent(NOT_HTTPS);
  });

  it('allows only https addresses', () => {
    expect(httpsOnly('HTTPS://accounts.google.com/x')).toBe('HTTPS://accounts.google.com/x');
    for (const bad of ['http://a.example', 'data:text/html,x', '', null, 4])
      expect(httpsOnly(bad)).toBeNull();
  });

  it('says what to do when there is no client to sign in with', async () => {
    const go = vi.fn();
    const { store, reply } = holding();
    show(store, { go });
    fireEvent.click(goKey());
    await reply(okAnswer(''));
    expect(go).not.toHaveBeenCalled();
    expect(said()).toHaveTextContent(SAVED_NO_SIGN_IN);
  });

  it('does not carry off someone who has left the screen', async () => {
    const go = vi.fn();
    const { store, reply } = holding();
    const view = show(store, { go });
    fillAndSend();
    view.unmount();
    await reply(okAnswer('https://accounts.google.com/made-up'));
    expect(go).not.toHaveBeenCalled();
  });
});
