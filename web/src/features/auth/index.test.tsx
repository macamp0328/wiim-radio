import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type CastOptions,
  createClient,
  createSampleAudio,
  createSampleSender,
  createSampleServer,
  createSampleStore,
  createStore,
  OnAirProvider,
  type SampleSetName,
  UNREACHABLE_HOUSE,
} from '../../api';
import { Shell } from '../../shell/Shell';
import { SLOW_MS, useLock } from './useLock';

function open(set: SampleSetName = 'locked', cast?: CastOptions) {
  const made = createSampleStore({ set, cast });
  const view = render(
    <OnAirProvider store={made.store}>
      <Shell />
    </OnAirProvider>,
  );
  return { ...made, ...view };
}

const keys = () => [...document.querySelectorAll('.stkey')];
const lockOf = () => document.querySelector('.shell')?.getAttribute('data-lock') ?? null;
const field = () => screen.findByLabelText('Password', { selector: 'input' });
async function tryPassword(password: string) {
  fireEvent.change(await field(), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
}

beforeEach(() => {
  window.location.hash = '#/';
});
afterEach(() => {
  window.location.hash = '#/';
});

describe('before the first answer', () => {
  it('a hosted build holds, then is open or locked; the Mac build never holds', async () => {
    for (const [set, hosted, first, then] of [
      ['hosted', true, 'hold', 'open'],
      ['locked', true, 'hold', 'locked'],
      ['house', false, 'open', 'open'],
    ] as const) {
      const { store } = createSampleStore({ set, ask: true });
      const { result, unmount } = renderHook(() => useLock(hosted), {
        wrapper: ({ children }) => <OnAirProvider store={store}>{children}</OnAirProvider>,
      });
      expect(result.current.phase).toBe(first);
      await waitFor(() => expect(store.getSnapshot().ready).toBe(true));
      await waitFor(() => expect(result.current.phase).toBe(then));
      unmount();
    }
  });
});

describe('the deck asleep', () => {
  it('is not there on a page that is never told 401', async () => {
    for (const set of ['house', 'hosted'] as const) {
      const { unmount } = open(set);
      expect(lockOf()).toBeNull();
      expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
      expect(document.querySelector('.shell-deck')).not.toHaveAttribute('tabindex');
      expect(keys().every((key) => !key.hasAttribute('tabindex'))).toBe(true);
      unmount();
    }
  });

  it('draws every key in its place, with nothing on it and out of reach', async () => {
    open();
    expect(await field()).toHaveFocus();
    expect(keys()).toHaveLength(17);
    for (const key of keys()) {
      expect(key).toHaveAttribute('tabindex', '-1');
      expect(key.querySelector('.stkey-name')).toHaveTextContent(/^$/);
    }
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toContain('Open');
    expect(screen.queryByRole('region', { name: 'Stations' })).toBeNull();
    for (const name of ['cast-button', 'more-key', 'strip', 'bottom-keys'])
      expect(document.querySelector(`[data-slot="${name}"]`)).toHaveAttribute('inert');
  });

  it('hides every key of the header before the first answer, and fades it while the door is shut (#557 review)', async () => {
    open();
    await field();
    const css = readFileSync(join(import.meta.dirname, 'auth.css'), 'utf8');
    const hold = css.match(/\[data-lock="hold"\] :is\(([^)]+)\)/)?.[1]?.split(', ');
    const shut = css.match(/\[data-lock\] :is\((.*\.shell-strip[^)]*)\)/)?.[1]?.split(', ');
    const slots = [...document.querySelectorAll('.shell-header > :not(.shell-light)')];
    expect(slots).toHaveLength(2);
    for (const slot of slots) {
      const name = `.${slot.classList[1]}`;
      expect(hold).toContain(name);
      expect(shut).toContain(name);
    }
  });

  it('wakes the same elements, already with their songs', async () => {
    open();
    await field();
    const before = keys();
    await tryPassword('anything');
    await waitFor(() => expect(lockOf()).toBe('waking'));
    expect(keys()).toEqual(before);
    expect(keys().every((key, i) => key === before[i])).toBe(true);
    expect(before[0]?.querySelector('.stkey-name')?.textContent).not.toBe('');
    expect(before[0]?.querySelector('.stkey-song')?.textContent).not.toBe('');
    await waitFor(() => expect(lockOf()).toBeNull(), { timeout: 2000 });
    expect(screen.queryByRole('button', { name: 'Open' })).toBeNull();
  });

  it('says so when the password is wrong, and has it ready to type over', async () => {
    open();
    await tryPassword('wrong');
    expect(await screen.findByText('Wrong password')).toHaveAttribute('role', 'alert');
    const input = (await field()) as HTMLInputElement;
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(lockOf()).toBe('locked');
  });

  it('is what a password manager and a phone keyboard expect', async () => {
    open();
    const input = await field();
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('autocomplete', 'current-password');
    expect(input).toHaveAttribute('enterkeyhint', 'go');
    expect(input.closest('form')?.querySelector('[autocomplete="username"]')).not.toBeNull();
    fireEvent.change(input, { target: { value: 'anything' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement); // the Go key
    await waitFor(() => expect(lockOf()).not.toBe('locked'));
  });

  it('takes a press on a sleeping key as asking for the password', async () => {
    const { audio } = open();
    const input = await field();
    input.blur();
    fireEvent.pointerDown(keys()[0] as Element);
    fireEvent.click(keys()[0] as Element);
    expect(input).toHaveFocus();
    expect(audio.log).toEqual([]);
    expect(window.location.hash).toBe('#/');
  });

  it('shows the deck whatever screen the address names, and that screen after', async () => {
    window.location.hash = '#/more';
    open();
    await field();
    expect(document.querySelector('.shell .screen')).toBeNull();
    await tryPassword('anything');
    await waitFor(() => expect(document.querySelector('.shell .screen')).not.toBeNull());
  });

  it('leaves the music on when the session runs out, with its name and a Stop', async () => {
    const { store, server, audio } = open('hosted');
    const slot = store.getSnapshot().stations[0]?.slot ?? 0;
    await act(() => store.getSnapshot().actions.play(slot));
    const before = keys();
    const played = audio.log.length;
    server.state.locked = true;
    await act(() => store.getSnapshot().actions.refresh());
    const panel = screen.getByRole('region', { name: 'Password' });
    expect(within(panel).getByText(/ is playing$/)).toBeVisible();
    expect(store.getSnapshot().phoneLive).toBe(true);
    expect(audio.log).toHaveLength(played);
    expect(keys().every((key, i) => key === before[i])).toBe(true);
    fireEvent.click(within(panel).getByRole('button', { name: 'Stop' }));
    expect(store.getSnapshot().phoneLive).toBe(false);
  });

  it('offers Stop for the TV too, when it runs out in the middle of a cast (#334)', async () => {
    const sender = createSampleSender();
    const { store, server } = open('hosted', { sender, tabStorage: null });
    const { name } = store.getSnapshot().stations[0] ?? { name: '' };
    await act(async () => {
      store.getSnapshot().actions.castTap();
      sender.emit({ type: 'connected', attempt: 1, tv: 'Den TV', session: 's1' });
      const state = {
        type: 'state',
        v: 1,
        boot: 1,
        rev: 1,
        name,
        acks: {},
        others: false,
      } as const;
      sender.emit({ type: 'said', attempt: 1, state: { ...state, status: 'playing' } });
    });
    server.state.locked = true;
    await act(() => store.getSnapshot().actions.refresh());
    const panel = screen.getByRole('region', { name: 'Password' });
    fireEvent.click(within(panel).getByRole('button', { name: 'Stop' }));
    expect(sender.log.at(-1)).toBe('want null');
    expect(store.getSnapshot()).toMatchObject({ place: 'tv', playing: null });
    act(() => store.destroy());
  });

  it('says no station is playing when the one held is silent (#297)', async () => {
    const { store, server } = open('hosted');
    const slot = store.getSnapshot().stations[0]?.slot ?? 0;
    await act(() => store.getSnapshot().actions.play(slot));
    act(() => store.getSnapshot().actions.pausePhone());
    server.state.locked = true;
    await act(() => store.getSnapshot().actions.refresh());
    const panel = screen.getByRole('region', { name: 'Password' });
    expect(within(panel).queryByText(/ is playing$/)).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Stop' })).toBeNull();
  });
});

describe('a server that gives nothing to draw', () => {
  /** A store whose server can be switched off, and left hanging. */
  function server(set: SampleSetName) {
    const sample = createSampleServer({ set });
    const it = { mode: 'ok' as 'ok' | 'off' | 'silent' };
    const store = createStore({
      client: createClient({
        fetch: async (path, init) => {
          if (it.mode === 'silent') return new Promise<Response>(() => {});
          if (it.mode === 'off') return new Response('error code: 502', { status: 502 });
          return sample.fetch(path, init);
        },
      }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
    return { it, store };
  }
  const lockHook = (store: ReturnType<typeof server>['store'], hosted: boolean) =>
    renderHook(() => useLock(hosted), {
      wrapper: ({ children }) => <OnAirProvider store={store}>{children}</OnAirProvider>,
    });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps a hosted build on the dark sign, says why, and comes to life', async () => {
    for (const [set, then] of [
      ['hosted', 'open'],
      ['locked', 'locked'],
    ] as const) {
      const made = server(set);
      made.it.mode = 'off';
      const { result, unmount } = lockHook(made.store, true);
      await waitFor(() => expect(result.current.lost).toBe(true));
      expect(result.current.phase).toBe('hold');
      made.it.mode = 'ok';
      await act(() => made.store.getSnapshot().actions.refresh());
      expect(result.current.lost).toBe(false);
      expect(result.current.phase).toBe(then);
      unmount();
      made.store.destroy();
    }
  });

  it('says nothing about a slow first answer until it is very late', async () => {
    vi.useFakeTimers();
    const made = server('hosted');
    made.it.mode = 'silent';
    const { result, unmount } = lockHook(made.store, true);
    await act(() => vi.advanceTimersByTimeAsync(SLOW_MS - 1));
    expect(result.current.lost).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(result.current.lost).toBe(true);
    expect(result.current.phase).toBe('hold');
    unmount();
    made.store.destroy();
  });

  it('keeps what a page already has when the server goes', async () => {
    const made = server('hosted');
    const { result, unmount } = lockHook(made.store, true);
    await waitFor(() => expect(result.current.phase).toBe('open'));
    made.it.mode = 'off';
    for (let i = 0; i < 3; i++) await act(() => made.store.getSnapshot().actions.refresh());
    expect(made.store.getSnapshot().connection).toBe('down');
    expect(result.current.lost).toBe(false);
    expect(result.current.phase).toBe('open');
    unmount();
    made.store.destroy();
  });

  // The tests' build is the Mac's; the public words are checked in a browser (npm run check:entry).
  it('is said on the page, and goes when the keys come', async () => {
    const made = server('house');
    made.it.mode = 'off';
    const view = render(
      <OnAirProvider store={made.store}>
        <Shell />
      </OnAirProvider>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(UNREACHABLE_HOUSE);
    made.it.mode = 'ok';
    await act(() => made.store.getSnapshot().actions.refresh());
    expect(screen.queryByText(UNREACHABLE_HOUSE)).toBeNull();
    expect(keys().length).toBeGreaterThan(0);
    view.unmount();
    made.store.destroy();
  });
});
