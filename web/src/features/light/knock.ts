// The sound of a tap on the ON AIR sign (#189: "a short burst of radio static, or someone tapping a
// mic to check it"). Made here with Web Audio, so there is no file to fetch. It is a toy that plays
// beside whatever is on: it never touches the player, and nothing waits on it.

/** How loud, as a part of full scale. Quiet: a wink over the music, not a noise. */
export const KNOCK_LOUDNESS = 0.14;

export interface Knock {
  kind: 'static' | 'mic';
  /** When each crackle or thump comes, in seconds from the tap. The sign moves with them. */
  hits: number[];
  /** How long it all takes, in seconds: under one. */
  length: number;
}

type Random = () => number;
const between = (random: Random, lo: number, hi: number) => lo + random() * (hi - lo);

/** What this tap will sound like: a little different each time. */
export function planKnock(random: Random = Math.random): Knock {
  if (random() < 0.5) {
    return {
      kind: 'static',
      hits: [0, between(random, 0.15, 0.22), between(random, 0.32, 0.4)],
      length: between(random, 0.45, 0.7),
    };
  }
  const gap = between(random, 0.16, 0.23);
  const count = random() < 0.65 ? 2 : 3;
  return {
    kind: 'mic',
    hits: Array.from(
      { length: count },
      (_, i) => i * gap + (i ? between(random, -0.015, 0.015) : 0),
    ),
    length: (count - 1) * gap + 0.2,
  };
}

/** A stretch of white noise, its loudness stepping about every `step` seconds: a crackle. */
function noise(context: AudioContext, seconds: number, random: Random, step = seconds) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(seconds * rate), rate);
  const data = buffer.getChannelData(0);
  const stretch = Math.max(1, Math.round(step * rate));
  let level = 1;
  for (let i = 0; i < data.length; i++) {
    if (i % stretch === 0 && step < seconds) level = between(random, 0.15, 1);
    data[i] = (random() * 2 - 1) * level;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  return source;
}

/** Hiss with a whistle sliding through it, as between two stations. */
function hiss(context: AudioContext, out: AudioNode, at: number, plan: Knock, random: Random) {
  const end = at + plan.length;
  const source = noise(context, plan.length, random, 0.012);
  const band = context.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(between(random, 1400, 3600), at);
  band.frequency.exponentialRampToValueAtTime(between(random, 1400, 3600), end);
  const level = context.createGain();
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(1, at + 0.008);
  level.gain.setValueAtTime(1, end - 0.08);
  level.gain.linearRampToValueAtTime(0, end);
  source.connect(band).connect(level).connect(out);
  source.start(at);
  source.stop(end);

  const whistle = context.createOscillator();
  whistle.frequency.setValueAtTime(between(random, 500, 2400), at);
  whistle.frequency.exponentialRampToValueAtTime(between(random, 500, 2400), end);
  const faint = context.createGain();
  faint.gain.setValueAtTime(0, at);
  faint.gain.linearRampToValueAtTime(0.12, at + 0.05);
  faint.gain.linearRampToValueAtTime(0, end);
  whistle.connect(faint).connect(out);
  whistle.start(at);
  whistle.stop(end);
}

/** A finger on a microphone: a low thump with the click of the touch, which a phone can play. */
function thump(context: AudioContext, out: AudioNode, at: number, random: Random) {
  const body = context.createOscillator();
  body.frequency.setValueAtTime(between(random, 190, 260), at);
  body.frequency.exponentialRampToValueAtTime(75, at + 0.1);
  const swell = context.createGain();
  swell.gain.setValueAtTime(0.9, at);
  swell.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
  body.connect(swell).connect(out);
  body.start(at);
  body.stop(at + 0.14);

  const touch = noise(context, 0.02, random);
  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = between(random, 1800, 3000);
  const soft = context.createGain();
  soft.gain.value = 0.6;
  touch.connect(dull).connect(soft).connect(out);
  touch.start(at);
}

let context: AudioContext | null = null;
let sounding: AudioNode | null = null;
let rest: ReturnType<typeof setTimeout> | undefined;

/**
 * Plays a knock and says what it is, so that the sign can move with it. With no Web Audio, or a
 * browser that will not give it, there is no sound and no harm: the sign still moves.
 */
export function knock(random: Random = Math.random): Knock {
  const plan = planKnock(random);
  try {
    if (typeof window.AudioContext !== 'function') return plan;
    context ??= new window.AudioContext();
    const now = context;
    clearTimeout(rest);
    // Refused (no touch yet, or the device is busy): the knock is silent, and that is all.
    now.resume().catch(() => {});
    // One at a time, so that quick taps never add up to something loud.
    sounding?.disconnect();
    const out = now.createGain();
    out.gain.value = KNOCK_LOUDNESS;
    out.connect(now.destination);
    sounding = out;
    const at = now.currentTime + 0.01;
    if (plan.kind === 'static') hiss(now, out, at, plan, random);
    else for (const hit of plan.hits) thump(now, out, at + hit, random);
    // Then let the device's sound output go again.
    rest = setTimeout(() => now.suspend().catch(() => {}), (plan.length + 0.5) * 1000);
  } catch {
    // Sound is the least of it.
  }
  return plan;
}

/**
 * The sign's answer, on the knock's own beat: how it moves and how its letters flicker. Both are
 * keyframes for `Element.animate`, over `plan.length` and a moment to settle.
 */
export function moves(plan: Knock): { box: Keyframe[]; ink: Keyframe[]; ms: number } {
  const whole = plan.length + 0.15;
  const box: Keyframe[] = [{ offset: 0, transform: 'none' }];
  const ink: Keyframe[] = [{ offset: 0, opacity: 1 }];
  plan.hits.forEach((hit, i) => {
    const side = i % 2 ? 1 : -1;
    const peak = (hit + 0.03) / whole;
    const back = (hit + 0.1) / whole;
    const transform =
      plan.kind === 'mic'
        ? `scale(1.07) rotate(${side}deg)`
        : `translateX(${side * 2}px) rotate(${side * 2}deg)`;
    box.push({ offset: peak, transform }, { offset: back, transform: 'none' });
    ink.push({ offset: peak, opacity: 0.5 }, { offset: back, opacity: 1 });
  });
  box.push({ offset: 1, transform: 'none' });
  ink.push({ offset: 1, opacity: 1 });
  return { box, ink, ms: Math.round(whole * 1000) };
}
