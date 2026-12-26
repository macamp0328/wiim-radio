// What the page does while a TV has the sound (#334): every piece that asks where it is, `place`.
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MapScreen from '../features/map';
import { heard, tabTitle } from '../features/player/tabTitle';
import { IDLE_MS, ScreensaverWatch } from '../features/screensaver/idle';
import Strip from '../features/strip';
import { createTuneMachine, FAIL_MS } from '../features/tuning/machine';
import { ASK_EVERY_MS, buildOf, type FreshPageOptions, useFreshPage } from '../shell/useFreshPage';
import type { SenderEvent } from './castMachine';
import type { TvState } from './castMessages';
import { createSampleSender, createSampleStore, OnAirProvider } from './index';

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, '', '/');
  window.sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const KEXP = 'KEXP 90.3';

/** The public site's sample set, with a TV that has just said this. */
function onTv(status: TvState['status'], piece: ReactNode = null) {
  let last: SenderEvent | null = null;
  // It answers, as a TV does, so that the cast goes on for as long as a test does.
  const sender = createSampleSender({
    onSend: () => void setTimeout(() => last && sender.emit(last), 50),
  });
  const made = createSampleStore({
    set: 'hosted',
    cast: { sender, tabStorage: null, client: 'me' },
  });
  const view = () => made.store.getSnapshot();
  let rev = 0;
  const say = (now: TvState['status'], name: string | null = KEXP) => {
    rev++;
    last = {
      type: 'said',
      attempt: 1,
      state: {
        type: 'state',
        v: 1,
        boot: 1,
        rev,
        name: now === 'silent' ? null : name,
        status: now,
        acks: { me: rev * 1000 }, // whatever was asked, it has had
        others: false,
      },
    };
    const event = last;
    act(() => sender.emit(event));
  };
  act(() => view().actions.castTap());
  act(() => sender.emit({ type: 'connected', attempt: 1, tv: 'Den TV', session: 's1' }));
  say('playing');
  say(status);
  expect(view().place).toBe('tv');
  render(<OnAirProvider store={made.store}>{piece}</OnAirProvider>);
  return { ...made, sender, view, say };
}

function Page(options: FreshPageOptions) {
  useFreshPage(options);
  return null;
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('while the TV plays', () => {
  it('a screensaver does not start itself here', async () => {
    const { view } = onTv('playing', <ScreensaverWatch />);
    await wait(2 * IDLE_MS);
    expect(view().playing?.name).toBe(KEXP);
    expect(window.location.hash).not.toBe('#/screensaver');
  });

  it('a new release does not reload the page, and does once the cast is over', async () => {
    const page = (script: string) =>
      `<html><head><script type="module" src="./assets/${script}"></script></head></html>`;
    const own = buildOf(new DOMParser().parseFromString(page('old.js'), 'text/html'));
    const reload = vi.fn();
    vi.stubGlobal('fetch', async () => {
      return new Response(page('new.js'), { headers: { 'content-type': 'text/html' } });
    });
    let hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    const comeBack = async () => {
      hidden = true;
      document.dispatchEvent(new Event('visibilitychange'));
      await wait(ASK_EVERY_MS);
      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
      await wait(0);
    };
    const tv = onTv('silent', <Page own={own} reload={reload} />); // a silent TV: nothing else could hold the reload off
    await comeBack();
    expect(tv.view().cast.phase).toBe('on');
    expect(reload).not.toHaveBeenCalled();
    act(() => tv.sender.emit({ type: 'ended', attempt: 1 }));
    expect(tv.view().cast.phase).toBe('off');
    await comeBack();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("the map's words send the sound to the TV", () => {
    onTv('playing', <MapScreen />);
    expect(document.querySelector('.map-words')).toHaveTextContent(
      'Seattle to your TV, over the internet.',
    );
  });

  it("the tab says the TV's song, and nothing once it is paused", () => {
    const { view, say } = onTv('playing');
    expect(heard(view())?.name).toBe(KEXP);
    expect(tabTitle(view())).toContain(KEXP);
    say('lost');
    expect(heard(view())?.name).toBe(KEXP); // being got back
    say('paused');
    expect(heard(view())).toBeNull();
    say('failed');
    expect(heard(view())).toBeNull();
  });

  it('a paused one offers Play on the TV', () => {
    onTv('paused', <Strip />);
    expect(screen.getByRole('button', { name: `Play ${KEXP} on your TV` })).toBeInTheDocument();
  });

  it('a key tunes with the motion of its own, and the TV ends it', () => {
    const { view, say, store } = onTv('playing');
    const machine = createTuneMachine();
    store.subscribe(() => machine.see(view()));
    machine.see(view());
    const to = view().stations.find((s) => s.name !== KEXP);
    act(() => void view().actions.play(to?.slot ?? 0));
    expect(machine.get()).toMatchObject({ phase: 'tuning', slot: to?.slot, house: false });
    say('failed', to?.name);
    expect(machine.get().phase).toBe('failing');
    act(() => void vi.advanceTimersByTime(FAIL_MS));
    expect(machine.get().phase).toBe('idle');
  });

  it('holds the picture while the TV gets its sound back, and tunes when somebody does', () => {
    const { view, say } = onTv('playing');
    const row = () => view().stations.find((s) => s.name === KEXP);
    for (const word of ['tuning', 'lost', 'tuning'] as const) {
      say(word);
      expect(row()).toMatchObject({ playing: true, tuning: false, catchingUp: true });
    }
    say('playing');
    expect(row()?.catchingUp).toBe(false);
    say('lost');
    const other = view().stations.find((s) => s.name !== KEXP);
    act(() => void view().actions.play(other?.slot ?? 0));
    const now = () => view().stations.find((s) => s.name === other?.name);
    expect(now()).toMatchObject({ tuning: true, catchingUp: false });
    say('tuning', other?.name); // the first word of a new station is no hiccup
    expect(now()).toMatchObject({ tuning: true, catchingUp: false });
  });
});
