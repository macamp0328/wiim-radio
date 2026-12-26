import { describe, expect, it } from 'vitest';
import { frameAt, Head, TAIL, Tail } from './splice';

/** Bytes that do not repeat themselves. */
function sound(size: number, seed = 7): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size);
  let x = seed;
  for (let i = 0; i < size; i++) {
    x = (Math.imul(x, 1_103_515_245) + 12_345) >>> 0;
    out[i] = x >>> 16;
  }
  return out;
}
const cut = (bytes: Uint8Array<ArrayBuffer>, size: number) =>
  Array.from({ length: Math.ceil(bytes.length / size) }, (_, n) =>
    bytes.slice(n * size, (n + 1) * size),
  );

function tailOf(bytes: Uint8Array<ArrayBuffer>, size = 1000): Tail {
  const tail = new Tail();
  for (const piece of cut(bytes, size)) tail.add(piece);
  return tail;
}

describe('joining at the byte', () => {
  const air = sound(40_000);

  it.each([1, 100, 2048, 5000, 30_000])('keeps the last bytes, in pieces of %i', (size) => {
    expect(tailOf(air.slice(0, 30_000), size).bytes).toEqual(air.slice(30_000 - TAIL, 30_000));
  });

  it.each([7, 1000, 2048, 40_000])('goes on from the next byte, in pieces of %i', (size) => {
    const tail = tailOf(air.slice(0, 20_000));
    const head = new Head();
    let rest: Uint8Array | null = null;
    let given = 10_000;
    for (const piece of cut(air.slice(10_000), size)) {
      head.add(piece);
      given += piece.length;
      rest = head.after(tail);
      if (rest) break;
    }
    expect(rest).toEqual(air.slice(20_000, given));
  });

  it('reads past an advert in front', () => {
    const head = new Head();
    head.add(sound(90_000, 99));
    const tail = tailOf(air.slice(0, 20_000));
    expect(head.after(tail)).toBeNull();
    head.add(air.slice(10_000));
    expect(head.after(tail)).toEqual(air.slice(20_000));
  });

  it('finds the new end after the old line brought more', () => {
    const head = new Head();
    const tail = tailOf(air.slice(0, 5000));
    head.add(air.slice(10_000, 30_000));
    expect(head.after(tail)).toBeNull();
    tail.add(air.slice(5000, 25_000));
    expect(head.after(tail)).toEqual(air.slice(25_000, 30_000));
  });

  it('is not sure of too little', () => {
    const head = new Head();
    head.add(air);
    expect(head.after(tailOf(air.slice(0, TAIL - 1)))).toBeNull();
  });
});

describe('frames', () => {
  /** A frame of AAC of this many bytes. */
  const aac = (size: number) => {
    const out = new Uint8Array(size);
    out.set([
      0xff,
      0xf1,
      0x50,
      0x80 | (size >> 11),
      (size >> 3) & 0xff,
      ((size & 7) << 5) | 0x1f,
      0xfc,
    ]);
    return out;
  };
  /** MPEG 1 layer III, 128 kbit/s at 44.1 kHz: 417 bytes. */
  const mp3 = () => {
    const out = new Uint8Array(417);
    out.set([0xff, 0xfb, 0x90, 0x00]);
    return out;
  };

  it('are measured', () => {
    expect(frameAt(aac(371), 0)).toEqual({ size: 371, seconds: 1024 / 44_100 });
    expect(frameAt(mp3(), 0)).toEqual({ size: 417, seconds: 1152 / 44_100 });
    // 192 at 48 kHz, padded; and MPEG 2, 64 at 24 kHz
    const of = (...bytes: number[]) => frameAt(new Uint8Array([...bytes, 0, 0, 0, 0]), 0);
    expect(of(0xff, 0xfb, 0xb6)).toEqual({ size: 577, seconds: 0.024 });
    expect(of(0xff, 0xf3, 0x84)).toEqual({ size: 192, seconds: 0.024 });
    expect(of(0xff, 0xff, 0xff)).toBeNull();
    expect(of(0, 0, 0)).toBeNull();
  });

  it.each([aac(371), mp3()])('the latest seconds start with a whole one', (frame) => {
    const each = frameAt(frame, 0)?.seconds as number;
    const head = new Head();
    head.add(new Uint8Array([1, 0xff, 0xf1, 3, 0xff]));
    head.add(frame);
    expect(head.latest(1)).toBeNull();
    for (let n = 1; n < 100; n++) head.add(frame);
    head.add(frame.slice(0, 5)); // the next has only begun
    const some = head.latest(each * 10.5);
    expect(some?.bytes.length).toBe(frame.length * 10 + 5);
    expect(some?.seconds).toBeCloseTo(each * 10);
    expect(some?.bytes.slice(0, frame.length)).toEqual(frame);
    // All of it, when it has less than was asked for
    expect(head.latest(60)?.bytes.length).toBe(frame.length * 100 + 5);
    expect(head.latest(0)?.bytes.length).toBe(frame.length + 5);
  });
});
