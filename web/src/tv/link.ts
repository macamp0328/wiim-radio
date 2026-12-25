// The TV's end of the line to the phones (#334): Google's receiver script behind a small interface,
// so that the desk (`desk.ts`) never meets it and a test can stand in for it.
import { CAST_CHANNEL, type TvState } from '../api/castMessages';

export type LinkEvent =
  /** `from` is Google's name for the phone that said it, to answer by. */
  | { type: 'message'; from: string; message: unknown }
  /** How many phones are connected now. */
  | { type: 'phones'; count: number };

export interface TvLink {
  subscribe(listener: (event: LinkEvent) => void): () => void;
  /** To one phone, or with no `to` to every one. It may never arrive. */
  tell(state: TvState, to?: string): void;
  /** What was asked for with `trail`. */
  report(lines: string[], to: string): void;
  /** The line under the TV's name in Google's own apps. */
  caption(text: string): void;
  /** End this page: the TV goes back to what it was. */
  close(): void;
}

/** Every device that runs a Cast page says this in its user agent, and no other browser does. */
export const isCastDevice = (agent: string): boolean => /\bCrKey\//.test(agent);

export const RECEIVER_SCRIPT =
  'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';
/** A script that did not load is asked for again after this long. */
export const SCRIPT_RETRY_MS = 5000;

// ---- the parts of Google's script that are used ----

interface ReceiverContext {
  addEventListener(type: string, listener: () => void): void;
  addCustomMessageListener(
    channel: string,
    listener: (event: { senderId: string; data: unknown }) => void,
  ): void;
  sendCustomMessage(channel: string, to: string | undefined, message: object): void;
  getSenders(): unknown[];
  setApplicationState(text: string): void;
  start(options: object): void;
  stop(): void;
}

export interface ReceiverWindow {
  document: Document;
  cast?: {
    framework?: {
      CastReceiverContext: { getInstance(): ReceiverContext };
      system: {
        EventType: { SENDER_CONNECTED: string; SENDER_DISCONNECTED: string };
        MessageType: { JSON: string };
      };
    };
  };
}

export function createReceiverLink(
  win: ReceiverWindow = window as unknown as ReceiverWindow,
): TvLink {
  const listeners = new Set<(event: LinkEvent) => void>();
  const emit = (event: LinkEvent) => {
    for (const l of [...listeners]) l(event);
  };
  let context: ReceiverContext | null = null;

  function start(): void {
    const framework = win.cast?.framework;
    if (!framework || context) return;
    const made = framework.CastReceiverContext.getInstance();
    const { EventType, MessageType } = framework.system;
    const count = () => emit({ type: 'phones', count: made.getSenders().length });
    made.addEventListener(EventType.SENDER_CONNECTED, count);
    made.addEventListener(EventType.SENDER_DISCONNECTED, count);
    made.addCustomMessageListener(CAST_CHANNEL, ({ senderId, data }) =>
      emit({ type: 'message', from: senderId, message: data }),
    );
    context = made;
    made.start({
      // Google's own player is not used, and with none playing it would close the page after 5 minutes.
      disableIdleTimeout: true,
      skipPlayersLoad: true,
      // It wants one all the same.
      mediaElement: win.document.getElementById('google-player') ?? undefined,
      customNamespaces: { [CAST_CHANNEL]: MessageType.JSON },
    });
  }

  function load(): void {
    const script = win.document.createElement('script');
    script.src = RECEIVER_SCRIPT;
    script.onload = start;
    script.onerror = () => {
      script.remove();
      setTimeout(load, SCRIPT_RETRY_MS);
    };
    win.document.head.append(script);
  }
  load();

  /** Google's script throws at a phone that has just gone. It will ask again if it comes back. */
  const quietly = (say: () => void) => {
    try {
      say();
    } catch {
      // nobody there
    }
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    tell: (state, to) => quietly(() => context?.sendCustomMessage(CAST_CHANNEL, to, state)),
    report: (lines, to) =>
      quietly(() => context?.sendCustomMessage(CAST_CHANNEL, to, { type: 'trail', lines })),
    caption: (text) => quietly(() => context?.setApplicationState(text)),
    close: () => context?.stop(),
  };
}

// ---- the pretend one ----

export interface SampleLink extends TvLink {
  /** What was told, and to whom. */
  readonly told: { state: TvState; to: string | undefined }[];
  readonly captions: string[];
  readonly reports: { lines: string[]; to: string }[];
  readonly closed: number;
  emit(event: LinkEvent): void;
}

/** A line with no Google behind it, for tests. `onTell` hears what the TV says. */
export function createSampleLink(onTell?: (state: TvState, to?: string) => void): SampleLink {
  const listeners = new Set<(event: LinkEvent) => void>();
  const told: SampleLink['told'] = [];
  const captions: string[] = [];
  const reports: SampleLink['reports'] = [];
  let closed = 0;
  return {
    told,
    captions,
    reports,
    get closed() {
      return closed;
    },
    emit(event) {
      for (const l of [...listeners]) l(event);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    tell(state, to) {
      told.push({ state, to });
      onTell?.(state, to);
    },
    report: (lines, to) => void reports.push({ lines, to }),
    caption: (text) => void captions.push(text),
    close() {
      closed++;
    },
  };
}
