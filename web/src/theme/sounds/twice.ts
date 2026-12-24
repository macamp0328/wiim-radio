// The ON AIR sign's sound: two quick taps on a live microphone ("is this thing on?"), made by the
// browser's own synthesizer, so there is no file and every one is a little different. Miles picked
// it by ear (#190, "ON AIR 4"); its numbers are as he heard them.

type Random = () => number;
const between = (random: Random, lo: number, hi: number) => lo + random() * (hi - lo);

/** A level that jumps to `top` and dies away over `length` seconds. */
function fall(context: AudioContext, out: AudioNode, at: number, top: number, length: number) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(top, at + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  gain.connect(out);
  return gain;
}

/** Draws one into `out`, now, and says when its two taps come, in seconds from now. */
export function twice(context: AudioContext, out: AudioNode, random: Random = Math.random) {
  const gap = between(random, 0.16, 0.22);
  for (const [hit, top] of [
    [0, 1],
    [gap, between(random, 0.65, 0.85)],
  ] as const) {
    const at = context.currentTime + hit;
    const body = context.createOscillator();
    body.frequency.setValueAtTime(between(random, 180, 250), at);
    body.frequency.exponentialRampToValueAtTime(80, at + 0.12);
    body.connect(fall(context, out, at, top, 0.12));
    body.start(at);
    body.stop(at + 0.13);

    // the click of the finger itself
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, Math.ceil(0.018 * rate), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    const touch = context.createBufferSource();
    touch.buffer = buffer;
    const dull = context.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = between(random, 1800, 2800);
    touch.connect(dull).connect(fall(context, out, at, top * 0.55, 0.018));
    touch.start(at);
  }
  return [0, gap];
}
