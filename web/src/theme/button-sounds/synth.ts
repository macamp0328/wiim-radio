// Takes made by the browser's own synthesizer (Web Audio), as features/light/knock.ts makes the ON
// AIR sign's knock (#190). Each recipe draws one take into an offline context; its numbers vary a
// little from take to take, the same way every time, so that "Key 3" is one set of sounds.

type Random = () => number;

export interface Recipe {
  seconds: number;
  draw: (context: BaseAudioContext, out: AudioNode, random: Random) => void;
}

/** A repeatable stream of numbers from 0 to 1. */
export function seeded(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (random: Random, lo: number, hi: number) => lo + random() * (hi - lo);

/** A level that jumps to `top` and dies away over `length` seconds. */
function fall(context: BaseAudioContext, out: AudioNode, at: number, top: number, length: number) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, 0);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(top, at + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  gain.connect(out);
  return gain;
}

/** A short burst of noise through a filter: the hard edge of a click or a knock. */
function burst(
  context: BaseAudioContext,
  out: AudioNode,
  random: Random,
  at: number,
  top: number,
  length: number,
  type: BiquadFilterType,
  frequency: number,
  q = 1,
) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(length * rate), rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  source.connect(filter).connect(fall(context, out, at, top, length));
  source.start(at);
}

/** A note that slides from one pitch to another while it dies away. */
function tone(
  context: BaseAudioContext,
  out: AudioNode,
  at: number,
  top: number,
  length: number,
  from: number,
  to = from,
  type: OscillatorType = 'sine',
) {
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  osc.connect(fall(context, out, at, top, length));
  osc.start(at);
  osc.stop(at + length + 0.01);
}

/** A heavy key going down, and coming to rest. */
export const stopClunk: Recipe = {
  seconds: 0.3,
  draw: (c, out, r) => {
    burst(c, out, r, 0, 1, 0.035, 'lowpass', between(r, 900, 1500));
    tone(c, out, 0, 0.9, 0.09, between(r, 150, 190), 60);
    const back = between(r, 0.07, 0.1);
    burst(c, out, r, back, 0.45, 0.02, 'bandpass', between(r, 1800, 2600), 2);
    tone(c, out, back, 0.3, 0.05, between(r, 260, 320), 150);
  },
};

/** The key, then the motor running down. */
export const stopWindDown: Recipe = {
  seconds: 0.55,
  draw: (c, out, r) => {
    burst(c, out, r, 0, 1, 0.025, 'bandpass', between(r, 1200, 1900), 1.2);
    tone(c, out, 0, 0.7, 0.07, 170, 70);
    const from = between(r, 180, 240);
    const soft = c.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 700;
    soft.connect(out);
    tone(c, soft, 0.02, 0.5, between(r, 0.3, 0.42), from, 35, 'sawtooth');
    burst(c, soft, r, 0.02, 0.25, 0.3, 'bandpass', 500, 0.7);
    burst(c, out, r, between(r, 0.38, 0.45), 0.25, 0.015, 'highpass', 1500);
  },
};

/** Tape coming to a halt: a whine that drops away, and the key springing up. */
export const stopTape: Recipe = {
  seconds: 0.42,
  draw: (c, out, r) => {
    const high = between(r, 900, 1300);
    tone(c, out, 0, 0.35, 0.22, high, high / 6, 'triangle');
    tone(c, out, 0, 0.18, 0.22, high * 1.5, high / 5, 'triangle');
    const click = between(r, 0.2, 0.25);
    burst(c, out, r, click, 0.9, 0.02, 'bandpass', between(r, 2000, 3000), 1.5);
    tone(c, out, click, 0.6, 0.06, between(r, 200, 240), 90);
    burst(c, out, r, click + 0.08, 0.25, 0.012, 'highpass', 2500);
  },
};

/** A finger on a live microphone: the thump of the sign's knock, once. */
export const micThump: Recipe = {
  seconds: 0.25,
  draw: (c, out, r) => {
    tone(c, out, 0, 1, 0.14, between(r, 190, 260), 75);
    burst(c, out, r, 0, 0.6, 0.02, 'lowpass', between(r, 1800, 3000));
  },
};

/** The same through a PA: the thump, then a short ring of feedback. */
export const micPa: Recipe = {
  seconds: 0.75,
  draw: (c, out, r) => {
    micThump.draw(c, out, r);
    burst(c, out, r, 0.01, 0.18, 0.25, 'bandpass', between(r, 300, 500), 0.8);
    const ring = between(r, 850, 1400);
    tone(c, out, 0.03, between(r, 0.1, 0.16), between(r, 0.45, 0.65), ring, ring * 1.01);
  },
};

/** Two quick taps, checking it is on. */
export const micTwice: Recipe = {
  seconds: 0.45,
  draw: (c, out, r) => {
    const gap = between(r, 0.16, 0.22);
    for (const [at, top] of [
      [0, 1],
      [gap, between(r, 0.65, 0.85)],
    ] as const) {
      tone(c, out, at, top, 0.12, between(r, 180, 250), 80);
      burst(c, out, r, at, top * 0.55, 0.018, 'lowpass', between(r, 1800, 2800));
    }
  },
};

/** A small, dry plastic click. */
export const keyClick: Recipe = {
  seconds: 0.12,
  draw: (c, out, r) => {
    burst(c, out, r, 0, 1, 0.012, 'bandpass', between(r, 2200, 3400), 2.5);
    tone(c, out, 0, 0.45, 0.03, between(r, 320, 420), 200);
  },
};

/** A tape deck's piano key: down with a thud, then the catch. */
export const keyPiano: Recipe = {
  seconds: 0.2,
  draw: (c, out, r) => {
    tone(c, out, 0, 0.9, 0.06, between(r, 130, 180), 70);
    burst(c, out, r, 0, 0.6, 0.02, 'lowpass', between(r, 1200, 1800));
    const latch = between(r, 0.035, 0.055);
    burst(c, out, r, latch, 0.8, 0.01, 'bandpass', between(r, 2500, 3800), 3);
  },
};

/** A click with the ping of a spring behind it. */
export const keySpring: Recipe = {
  seconds: 0.3,
  draw: (c, out, r) => {
    burst(c, out, r, 0, 1, 0.015, 'bandpass', between(r, 1600, 2400), 1.5);
    tone(c, out, 0, 0.35, 0.05, between(r, 200, 260), 100);
    const ping = between(r, 1500, 2100);
    tone(c, out, 0.01, 0.12, between(r, 0.14, 0.22), ping, ping * 0.96, 'square');
  },
};
