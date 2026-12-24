// The listening page for button sounds (#190), drawn without React so that the same code is the
// bench page and the one file Miles opens on his phone (scripts/sounds-page.mjs). Nothing sounds
// until a button is pressed, and the station underneath is never paused or lowered for a sound.
import './board.css';
import { cuts, levelling, pick } from './bank';
import { type Candidate, type Credit, SOUNDS, type Sound, STATIONS } from './list';
import { seeded } from './synth';

const RATE = 44100;
/** How many takes a recipe makes. */
const MADE = 5;

interface Take {
  buffer: AudioBuffer;
  gain: number;
}

function bytes(address: string): ArrayBuffer {
  const text = atob(address.slice(address.indexOf(',') + 1));
  return Uint8Array.from(text, (ch) => ch.charCodeAt(0)).buffer;
}

const levelled = (buffer: AudioBuffer): Take => ({
  buffer,
  gain: levelling(buffer.getChannelData(0), buffer.sampleRate),
});

/** Every take, made or unpacked before anyone presses, so that the first press is not late. */
async function takesOf(candidate: Candidate, seed: number): Promise<Take[]> {
  const { takes, recipe } = candidate;
  if (takes) {
    const unpack = new OfflineAudioContext(1, 1, RATE);
    return Promise.all(takes.map(async (t) => levelled(await unpack.decodeAudioData(bytes(t)))));
  }
  if (!recipe) return [];
  const made: Take[] = [];
  for (let i = 0; i < MADE; i++) {
    const context = new OfflineAudioContext(1, Math.ceil(recipe.seconds * RATE), RATE);
    recipe.draw(context, context.destination, seeded(seed * 100 + i + 1));
    made.push(levelled(await context.startRendering()));
  }
  return made;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const link = (credit: Credit, words: string) =>
  el('a', { href: credit.page, target: '_blank', rel: 'noreferrer' }, words);

/** Draws the page into `root`. Returns how to take it down again. */
export function mount(root: HTMLElement): () => void {
  let context: AudioContext | null = null;
  let out: GainNode | null = null;
  let loudness = 0.6;
  const radio = new Audio();
  radio.preload = 'none';

  const play = (take: Take) => {
    if (!context) {
      context = new AudioContext();
      out = context.createGain();
      out.gain.value = loudness;
      out.connect(context.destination);
    }
    context.resume().catch(() => {});
    const source = context.createBufferSource();
    source.buffer = take.buffer;
    const level = context.createGain();
    level.gain.value = take.gain;
    source.connect(level).connect(out as GainNode);
    source.start();
  };

  const card = (name: string, mark: string, about: string, takes: Promise<Take[]>) => {
    let ready: Take[] = [];
    let last = -1;
    const which = el('span', { className: 'sb-which' });
    const press = el('button', { type: 'button', className: 'sb-press', disabled: true }, name);
    const go = () => {
      if (!ready.length) return;
      last = pick(ready.length, last);
      play(ready[last] as Take);
      which.textContent = `take ${last + 1} of ${ready.length}`;
    };
    // On the way down, as a real key sounds; a keyboard sends a click with no pointer.
    press.addEventListener('pointerdown', go);
    // A touch only lets sound start when the finger lifts, so the very first press sounds then.
    press.addEventListener('pointerup', () => context?.resume().catch(() => {}));
    press.addEventListener('click', (e) => {
      if (e.detail === 0) go();
    });
    takes.then(
      (all) => {
        ready = all;
        press.disabled = !all.length;
        which.textContent = all.length ? `${all.length} takes` : 'no sound found in that file';
      },
      () => {
        which.textContent = 'this browser could not read it';
      },
    );
    return el(
      'li',
      { className: 'sb-card' },
      press,
      el('span', { className: `sb-mark sb-${mark.split(' ')[0]}` }, mark),
      el('span', { className: 'sb-about' }, about),
      which,
    );
  };

  /** A recording Miles fetched himself, cut into takes and levelled like the others. */
  const own = async (file: File): Promise<Take[]> => {
    const unpack = new OfflineAudioContext(1, 1, RATE);
    const whole = await unpack.decodeAudioData(await file.arrayBuffer());
    const data = whole.getChannelData(0);
    return cuts(data, whole.sampleRate).map(([from, to]) => {
      const buffer = unpack.createBuffer(1, to - from, whole.sampleRate);
      buffer.getChannelData(0).set(data.subarray(from, to));
      return levelled(buffer);
    });
  };

  const section = (sound: Sound, index: number) => {
    const list = el('ul', { className: 'sb-cards' });
    sound.candidates.forEach((c, i) => {
      const mark = c.recipe ? 'synth' : 'recording';
      const node = card(c.name, mark, c.about, takesOf(c, index * 10 + i + 1));
      if (c.credit) {
        const { author, licence } = c.credit;
        node.append(
          el(
            'span',
            { className: 'sb-credit' },
            `${author}, ${licence}. `,
            link(c.credit, 'Source'),
          ),
        );
      }
      list.append(node);
    });

    const file = el('input', { type: 'file', accept: 'audio/*' });
    let next = sound.candidates.length;
    file.addEventListener('change', () => {
      const chosen = file.files?.[0];
      if (!chosen) return;
      next += 1;
      list.append(card(`${sound.prefix} ${next}`, 'your file', chosen.name, own(chosen)));
      file.value = '';
    });

    return el(
      'section',
      {},
      el('h2', {}, sound.title),
      list,
      el(
        'details',
        {},
        el('summary', {}, `More ${sound.title} recordings to fetch yourself`),
        el(
          'p',
          {},
          'Freesound plays these without an account and asks for one to download. Nobody has listened to them.',
        ),
        el(
          'ul',
          { className: 'sb-elsewhere' },
          ...sound.elsewhere.map((e) =>
            el('li', {}, link(e, `${e.author}: ${e.about}`), ` (${e.licence})`),
          ),
        ),
        el('label', { className: 'sb-file' }, 'Try a file you downloaded', file),
      ),
    );
  };

  const station = el('select', {}, ...STATIONS.map((s) => el('option', { value: s.url }, s.name)));
  const under = el('button', { type: 'button', className: 'sb-under' }, 'Play a station');
  under.setAttribute('aria-pressed', 'false');
  const said = el('span', { className: 'sb-which' });
  said.setAttribute('role', 'status');
  const off = () => {
    radio.pause();
    radio.removeAttribute('src');
    under.textContent = 'Play a station';
    under.setAttribute('aria-pressed', 'false');
  };
  const on = () => {
    radio.src = station.value;
    said.textContent = '';
    under.textContent = 'Stop the station';
    under.setAttribute('aria-pressed', 'true');
    radio.play().catch((e: Error) => {
      // Another station, or Stop, came before this one had loaded: nothing failed.
      if (e.name === 'AbortError') return;
      off();
      said.textContent = 'That station did not start.';
    });
  };
  under.addEventListener('click', () => (radio.paused ? on() : off()));
  station.addEventListener('change', () => {
    if (!radio.paused) on();
  });

  const slider = el('input', { type: 'range', min: '0', max: '1', step: '0.05' });
  slider.value = String(loudness);
  slider.addEventListener('input', () => {
    loudness = Number(slider.value);
    if (out) out.gain.value = loudness;
  });

  const page = el(
    'div',
    { className: 'sb' },
    el('h1', {}, 'Button sounds'),
    el(
      'p',
      {},
      'Press a name to hear it. Press again for another take. Answer by name, such as "Stop 3".',
    ),
    el(
      'div',
      { className: 'sb-over' },
      el('label', {}, 'Over ', station),
      under,
      said,
      el('label', {}, 'Effect loudness ', slider),
    ),
    ...SOUNDS.map(section),
  );
  root.append(page);

  return () => {
    off();
    context?.close().catch(() => {});
    page.remove();
  };
}
