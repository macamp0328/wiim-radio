import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider, type SampleSetName } from '../../api';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import { IDLE_MS, returnAddress, ScreensaverWatch } from './idle';

const MINUTE = 60_000;
let visibility: DocumentVisibilityState = 'visible';

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
  Reflect.deleteProperty(window.screen, 'width');
  Reflect.deleteProperty(window.screen, 'height');
  unstubMedia();
  document.body.innerHTML = '';
});

function watch(set: SampleSetName = 'house') {
  const made = createSampleStore({ set });
  const view = render(
    <OnAirProvider store={made.store}>
      <ScreensaverWatch />
    </OnAirProvider>,
  );
  return { ...made, view };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Change the address the way the page's links do. */
function go(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

const on = () => window.location.hash === '#/screensaver';

/** jsdom queues its own "hashchange" out of the fake clock's reach: deliver it now. */
const arrive = () =>
  act(() => {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

describe('the screensaver by itself', () => {
  it('comes on after five idle minutes while something plays, and not before', async () => {
    watch();
    expect(IDLE_MS).toBe(5 * MINUTE);
    await wait(IDLE_MS - 1);
    expect(on()).toBe(false);
    await wait(1);
    expect(on()).toBe(true);
    arrive();
    expect(returnAddress()).toBe('#/');
  });

  it('comes on over a screen too, and remembers which one', async () => {
    watch();
    go('#/guide');
    await wait(IDLE_MS);
    expect(on()).toBe(true);
    arrive();
    expect(returnAddress()).toBe('#/guide');
  });

  /** A thing worked by a finger, with a screen this big. */
  function touchScreen(width: number, height: number) {
    stubMedia({ '(pointer: coarse) and (hover: none)': true });
    Object.defineProperty(window.screen, 'width', { configurable: true, value: width });
    Object.defineProperty(window.screen, 'height', { configurable: true, value: height });
  }

  it('never comes on by itself on a phone', async () => {
    touchScreen(427, 952);
    watch();
    await wait(IDLE_MS * 3);
    expect(on()).toBe(false);
  });

  it('still comes on by itself on a tablet', async () => {
    touchScreen(800, 1280);
    watch();
    await wait(IDLE_MS);
    expect(on()).toBe(true);
  });

  it('never comes on while nothing is playing', async () => {
    watch('stopped');
    await wait(60 * MINUTE);
    expect(on()).toBe(false);
  });

  it('counts this phone playing as playing', async () => {
    watch('phone');
    await wait(IDLE_MS);
    expect(on()).toBe(true);
  });

  it('never comes on over a paused stream, and waits afresh once it plays again', async () => {
    const { store } = watch('phone');
    act(() => store.getSnapshot().actions.pausePhone());
    await wait(IDLE_MS * 3);
    expect(on()).toBe(false);
    await act(() => store.getSnapshot().actions.resumePhone());
    await wait(IDLE_MS - 1);
    expect(on()).toBe(false);
    await wait(1);
    expect(on()).toBe(true);
  });

  it('never comes on behind the lock, though this phone still plays', async () => {
    const { store, server } = watch('phone');
    server.state.locked = true;
    await act(() => store.getSnapshot().actions.refresh());
    expect(store.getSnapshot().locked).toBe(true);
    expect(store.getSnapshot().playing).not.toBeNull();
    await wait(IDLE_MS * 3);
    expect(on()).toBe(false);
  });

  it('stays on when the stream is paused while it shows', async () => {
    const { store } = watch('phone');
    await wait(IDLE_MS);
    arrive();
    act(() => store.getSnapshot().actions.pausePhone());
    await wait(MINUTE);
    expect(on()).toBe(true);
  });

  it('stops counting when playback stops, and starts again from nothing when it starts', async () => {
    const { store } = watch();
    await wait(4 * MINUTE);
    await act(() => store.getSnapshot().actions.stop());
    await wait(30 * MINUTE);
    expect(on()).toBe(false);
    await act(async () => {
      void store.getSnapshot().actions.play(2);
      await vi.advanceTimersByTimeAsync(100);
    });
    await wait(4 * MINUTE);
    expect(on()).toBe(false);
    await wait(MINUTE);
    expect(on()).toBe(true);
  });

  it.each([
    'pointerdown',
    'pointerup',
    'pointermove',
    'touchstart',
    'touchmove',
    'keydown',
    'wheel',
    'scroll',
    'input',
  ])('starts the five minutes again on %s, even one a piece keeps to itself', async (kind) => {
    watch();
    const piece = document.body.appendChild(document.createElement('div'));
    piece.addEventListener(kind, (e) => e.stopPropagation());
    await wait(4 * MINUTE);
    // A scroll does not bubble: it must still be seen.
    piece.dispatchEvent(new Event(kind, { bubbles: kind !== 'scroll' }));
    await wait(4 * MINUTE);
    expect(on()).toBe(false);
    await wait(MINUTE);
    expect(on()).toBe(true);
  });

  it.each(['#/last10', '#/last10/7'])('never comes on over %s', async (hash) => {
    watch();
    go(hash);
    await wait(30 * MINUTE);
    expect(window.location.hash).toBe(hash);
  });

  it('starts counting again once the sheet is closed', async () => {
    watch();
    go('#/last10');
    await wait(30 * MINUTE);
    go('#/');
    await wait(IDLE_MS);
    expect(on()).toBe(true);
  });

  it('never comes on while a box is asking something', async () => {
    watch();
    const box = document.body.appendChild(document.createElement('div'));
    box.setAttribute('role', 'dialog');
    await wait(30 * MINUTE);
    expect(on()).toBe(false);
    box.remove();
    await wait(IDLE_MS);
    expect(on()).toBe(true);
  });

  it('never comes on while a field is being filled in', async () => {
    watch();
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    await wait(30 * MINUTE);
    expect(on()).toBe(false);
    field.blur();
    await wait(IDLE_MS);
    expect(on()).toBe(true);
  });

  it('does not come on in a hidden page, and coming back counts as being there', async () => {
    watch();
    visibility = 'hidden';
    await wait(12 * MINUTE);
    expect(on()).toBe(false);
    visibility = 'visible';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await wait(IDLE_MS - 1);
    expect(on()).toBe(false);
    await wait(1);
    expect(on()).toBe(true);
  });

  it('knows it was opened from the map key, and forgets once left', async () => {
    watch();
    go('#/map');
    expect(returnAddress()).toBeNull();
    go('#/screensaver');
    expect(returnAddress()).toBe('#/map');
    go('#/map');
    expect(returnAddress()).toBeNull();
  });

  it('knows nothing about where to go when the page started on the screensaver', () => {
    window.location.hash = '#/screensaver';
    watch();
    expect(returnAddress()).toBeNull();
  });

  it('leaves no timer or listener behind', async () => {
    const { view } = watch();
    view.unmount();
    await wait(30 * MINUTE);
    expect(on()).toBe(false);
  });
});
