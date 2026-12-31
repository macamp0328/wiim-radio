// The sounds of the deck (#190): the Stop key, a tap on the ON AIR sign and a station key. One player
// for all of them, and one switch (More, "Button sounds") kept on the device.
//
// A sound is only ever the answer to a press on this page, so it is asked for where the press does
// its work: in the key's click. A tap is told from a scroll or a hold only when the finger lifts, and
// a key that was held or slid past gets no click, so it makes no sound either.
//
// Web Audio plays beside whatever is on. Nothing here touches the radio's player or its media
// controls, nothing is sent to a speaker in the house, and nothing waits for a sound: with no Web
// Audio, or a take that will not load, the key works as ever.
import { useEffect, useSyncExternalStore } from 'react';
import { levelling, pick } from './bank';
import { twice } from './twice';

export type SoundName = 'stop' | 'air' | 'key';

/** As a part of full scale, after each take is levelled: as Miles heard them. */
const VOLUME = 0.6;
/** The ON AIR taps are made as they play, so their level is set here and not measured. */
const TAPS_LEVEL = 0.42;
/** The device's sound output is let go this long after the last sound. */
const REST_MS = 5000;

// ---- the switch ----------------------------------------------------------------------------------

/** Where the device keeps it. */
export const SOUNDS_KEY = 'button-sounds';

const listeners = new Set<() => void>();
let on: boolean | null = null;

export function soundsOn(): boolean {
  if (on === null) {
    try {
      on = globalThis.localStorage?.getItem(SOUNDS_KEY) !== 'off';
    } catch {
      on = true; // some browsers refuse storage
    }
  }
  return on;
}

export function setSounds(next: boolean): void {
  if (next === soundsOn()) return;
  on = next;
  try {
    globalThis.localStorage?.setItem(SOUNDS_KEY, next ? 'on' : 'off');
  } catch {
    // it holds until the page closes
  }
  for (const tell of listeners) tell();
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

export function useSounds(): boolean {
  return useSyncExternalStore(subscribe, soundsOn, () => true);
}

// ---- the takes -----------------------------------------------------------------------------------

interface Take {
  buffer: AudioBuffer;
  gain: number;
}

const bank: Partial<Record<SoundName, Take[]>> = {};
const last: Partial<Record<SoundName, number>> = {};
let loading: Promise<void> | null = null;

function bytes(address: string): ArrayBuffer {
  const text = atob(address.slice(address.indexOf(',') + 1));
  return Uint8Array.from(text, (ch) => ch.charCodeAt(0)).buffer;
}

/** Fetches and unpacks the recordings, once, and then has the output made. Neither needs a press. */
export function loadSounds(): Promise<void> {
  loading ??= (async () => {
    const { TAKES } = await import('./takes');
    const unpack = new OfflineAudioContext(1, 1, 44100);
    for (const name of ['stop', 'key'] as const) {
      bank[name] = await Promise.all(
        TAKES[name].map(async (address) => {
          const buffer = await unpack.decodeAudioData(bytes(address));
          return { buffer, gain: levelling(buffer.getChannelData(0), buffer.sampleRate) };
        }),
      );
    }
    // Without this the first press makes it, late. No idle moments here: leave it to that press.
    window.requestIdleCallback?.(makeOutput);
  })().catch(() => {
    loading = null; // silent this time; the next call tries again
  });
  return loading;
}

/** Once the page is in, fetch the takes, so that the first press has its sound. */
export function useSoundLoading(): void {
  const wanted = useSounds();
  useEffect(() => {
    if (!wanted) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      timer = setTimeout(() => void loadSounds(), 0);
    };
    if (document.readyState === 'complete') soon();
    else window.addEventListener('load', soon, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('load', soon);
    };
  }, [wanted]);
}

// ---- playing -------------------------------------------------------------------------------------

let context: AudioContext | null = null;
let sounding: AudioNode | null = null;
let rest: ReturnType<typeof setTimeout> | undefined;

/**
 * Making the output holds the page up for as long as the device's sound takes to answer (about a tenth of a
 * second), so it is made while nobody is pressing anything, and put to sleep at once: a browser may start it by
 * itself, on a page that was touched already or is installed as an app.
 */
function makeOutput(): void {
  try {
    if (context || !soundsOn() || typeof window.AudioContext !== 'function') return;
    context = new window.AudioContext();
    context.suspend().catch(() => {});
  } catch {
    // Sound is the least of it.
  }
}

function wake(): AudioContext | null {
  if (typeof window.AudioContext !== 'function') return null;
  context ??= new window.AudioContext();
  const now = context;
  // Refused (no touch yet, or the device is busy): that sound is silent, and that is all.
  now.resume().catch(() => {});
  clearTimeout(rest);
  rest = setTimeout(() => now.suspend().catch(() => {}), REST_MS);
  return now;
}

/**
 * A finger is coming down on a key that has a sound: have the output ready by the time it lifts.
 * Only if there is one: making it here would hold up the key. On the very first touch the browser may
 * not let it wake yet; the press itself asks again.
 */
export function readySound(): void {
  try {
    if (context && soundsOn()) wake();
  } catch {
    // Sound is the least of it.
  }
}

/**
 * Plays a take of this sound, now. Says when its hits come, in seconds, for a sign that moves with
 * them: the same beat when nothing is heard.
 */
export function playSound(name: SoundName): number[] {
  const hits = name === 'air' ? [0, 0.19] : [0];
  try {
    if (!soundsOn()) return hits;
    const takes = bank[name];
    // Not loaded yet (a press in the first moment): silent, never late.
    if (name !== 'air' && !takes?.length) {
      void loadSounds();
      return hits;
    }
    const now = wake();
    if (!now) return hits;
    // One at a time, so that quick presses never add up to something loud.
    sounding?.disconnect();
    const out = now.createGain();
    out.connect(now.destination);
    sounding = out;
    if (name === 'air') {
      out.gain.value = VOLUME * TAPS_LEVEL;
      return twice(now, out);
    }
    const next = pick((takes as Take[]).length, last[name] ?? -1);
    last[name] = next;
    const take = (takes as Take[])[next] as Take;
    out.gain.value = VOLUME * take.gain;
    const source = now.createBufferSource();
    source.buffer = take.buffer;
    source.connect(out);
    source.start();
  } catch {
    // Sound is the least of it.
  }
  return hits;
}

/** As if the page had just opened (tests). */
export function forgetSounds(): void {
  on = null;
  context = null;
  sounding = null;
  loading = null;
  clearTimeout(rest);
  for (const name of ['stop', 'key', 'air'] as const) {
    delete bank[name];
    delete last[name];
  }
}
