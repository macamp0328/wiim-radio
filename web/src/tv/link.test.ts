import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CAST_CHANNEL, type TvState } from '../api/castMessages';
import {
  createReceiverLink,
  isCastDevice,
  type LinkEvent,
  RECEIVER_SCRIPT,
  type ReceiverWindow,
  SCRIPT_RETRY_MS,
} from './link';

const STATE = { type: 'state' } as TvState;
const script = () => document.head.querySelector('script') as HTMLScriptElement;

function google() {
  const on = new Map<string, () => void>();
  const context = {
    addEventListener: (type: string, fn: () => void) => void on.set(type, fn),
    addCustomMessageListener: vi.fn(),
    sendCustomMessage: vi.fn(),
    getSenders: vi.fn(() => [{}, {}]),
    setApplicationState: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const framework = {
    CastReceiverContext: { getInstance: () => context },
    system: {
      EventType: { SENDER_CONNECTED: 'came', SENDER_DISCONNECTED: 'went' },
      MessageType: { JSON: 'JSON' },
    },
  };
  return { on, context, framework };
}

beforeEach(() => {
  vi.useFakeTimers();
  document.head.replaceChildren();
  document.body.innerHTML = '<video id="google-player" hidden></video>';
});
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("Google's receiver", () => {
  it('is told not to close a page that plays nothing of its own', () => {
    const { context, framework } = google();
    const win: ReceiverWindow = { document };
    createReceiverLink(win);
    expect(script().src).toBe(RECEIVER_SCRIPT);
    win.cast = { framework };
    script().dispatchEvent(new Event('load'));
    expect(context.start).toHaveBeenCalledExactlyOnceWith({
      disableIdleTimeout: true,
      skipPlayersLoad: true,
      mediaElement: document.getElementById('google-player'),
      customNamespaces: { [CAST_CHANNEL]: 'JSON' },
    });
  });

  it('brings messages and the number of phones, and takes answers', () => {
    const { on, context, framework } = google();
    const link = createReceiverLink({ document, cast: { framework } });
    const heard: LinkEvent[] = [];
    link.subscribe((event) => heard.push(event));
    script().dispatchEvent(new Event('load'));
    const [channel, listener] = context.addCustomMessageListener.mock.calls[0] ?? [];
    expect(channel).toBe(CAST_CHANNEL);
    listener({ senderId: 'p1', data: { type: 'hello' } });
    on.get('came')?.();
    context.getSenders.mockReturnValue([]);
    on.get('went')?.();
    expect(heard).toEqual([
      { type: 'message', from: 'p1', message: { type: 'hello' } },
      { type: 'phones', count: 2 },
      { type: 'phones', count: 0 },
    ]);
    link.tell(STATE, 'p1');
    link.tell(STATE);
    expect(context.sendCustomMessage.mock.calls).toEqual([
      [CAST_CHANNEL, 'p1', STATE],
      [CAST_CHANNEL, undefined, STATE],
    ]);
    // It throws at a phone that has just gone.
    context.sendCustomMessage.mockImplementation(() => {
      throw new Error('gone');
    });
    expect(() => link.tell(STATE, 'p1')).not.toThrow();
    link.close();
    expect(context.stop).toHaveBeenCalledOnce();
  });

  it('is asked for again when it did not load, and until then nothing breaks', () => {
    const link = createReceiverLink({ document });
    link.tell(STATE);
    link.caption('KEXP');
    link.close();
    const first = script();
    first.dispatchEvent(new Event('error'));
    expect(script()).toBeNull();
    vi.advanceTimersByTime(SCRIPT_RETRY_MS);
    expect(script().src).toBe(RECEIVER_SCRIPT);
    expect(script()).not.toBe(first);
  });
});

it('knows a Cast device from every other browser', () => {
  // The SHIELD's own words, and then Chrome's on a phone.
  expect(
    isCastDevice(
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 CrKey/1.56.500000 DeviceType/AndroidTV',
    ),
  ).toBe(true);
  expect(
    isCastDevice(
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    ),
  ).toBe(false);
});
