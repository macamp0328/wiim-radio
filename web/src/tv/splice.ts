// Joining two lines of one stream at the very byte (#334). A station's server sends whoever connects the last
// seconds it has sent to everybody else. So the end of what a stopped line brought is in what a new line brings,
// and the sound can go on from the byte after it: nothing is lost, heard twice or made again.

/** How many bytes have to be the same. A tenth to a quarter of a second of sound. */
export const TAIL = 2048;

function indexOf(hay: Uint8Array, needle: Uint8Array, from: number): number {
  const first = needle[0] as number;
  const last = hay.length - needle.length;
  outer: for (
    let i = hay.indexOf(first, from);
    i >= 0 && i <= last;
    i = hay.indexOf(first, i + 1)
  ) {
    for (let n = 1; n < needle.length; n++) if (hay[i + n] !== needle[n]) continue outer;
    return i;
  }
  return -1;
}

/** The last bytes that went to the player. */
export class Tail {
  private last = new Uint8Array(0);

  add(bytes: Uint8Array): void {
    if (bytes.length >= TAIL) {
      this.last = bytes.slice(-TAIL);
      return;
    }
    const kept = this.last.subarray(Math.max(0, this.last.length + bytes.length - TAIL));
    const next = new Uint8Array(kept.length + bytes.length);
    next.set(kept);
    next.set(bytes, kept.length);
    this.last = next;
  }

  get bytes(): Uint8Array {
    return this.last;
  }
}

/** What a new line has brought so far, until it is joined to the old one. */
export class Head {
  private room = new Uint8Array(1 << 16);
  private size = 0;
  /** Up to here it was looked through, for this end of the old line. */
  private looked = 0;
  private lookedFor: Uint8Array | null = null;

  add(bytes: Uint8Array): void {
    if (this.size + bytes.length > this.room.length) {
      const more = new Uint8Array(Math.max(this.room.length * 2, this.size + bytes.length));
      more.set(this.room.subarray(0, this.size));
      this.room = more;
    }
    this.room.set(bytes, this.size);
    this.size += bytes.length;
  }

  get bytes(): Uint8Array {
    return this.room.subarray(0, this.size);
  }

  /** What comes after the end of the old line, or null when that is not in it (yet). */
  after(tail: Tail): Uint8Array<ArrayBuffer> | null {
    const wanted = tail.bytes;
    if (wanted.length < TAIL) return null;
    if (wanted !== this.lookedFor) {
      this.lookedFor = wanted;
      this.looked = 0;
    }
    const at = indexOf(this.bytes, wanted, this.looked);
    if (at >= 0) return this.bytes.slice(at + wanted.length);
    this.looked = Math.max(0, this.size - wanted.length + 1);
    return null;
  }

  /** From its first whole frame on, for when it cannot be joined at the byte. Null: there is none yet. */
  fromFrame(): Uint8Array<ArrayBuffer> | null {
    const { bytes } = this;
    for (let at = bytes.indexOf(0xff); at >= 0; at = bytes.indexOf(0xff, at + 1)) {
      const size = frameSize(bytes, at);
      // Two in a row: one alone may be sound that looks like a frame.
      if (size && frameSize(bytes, at + size)) return bytes.slice(at);
    }
    return null;
  }
}

// By version (MPEG 1, then 2 and 2.5), in kbit/s, for layer III.
const RATES = [
  [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
];
const HERTZ = [44_100, 48_000, 32_000];

/** How long the frame of AAC (ADTS) or MP3 is that starts here, in bytes. 0: none does. */
export function frameSize(bytes: Uint8Array, at: number): number {
  if (at + 6 > bytes.length || bytes[at] !== 0xff) return 0;
  const [b1, b2, b3, b4, b5] = bytes.subarray(at + 1, at + 6) as unknown as number[] as [
    number,
    number,
    number,
    number,
    number,
  ];
  if ((b1 & 0xf6) === 0xf0) {
    const size = ((b3 & 0x03) << 11) | (b4 << 3) | (b5 >> 5);
    return size > 7 ? size : 0;
  }
  const version = (b1 >> 3) & 0x03; // 3: MPEG 1, 2: MPEG 2, 0: MPEG 2.5
  if ((b1 & 0xe0) !== 0xe0 || version === 1 || ((b1 >> 1) & 0x03) !== 1) return 0;
  const rate = RATES[version === 3 ? 0 : 1]?.[b2 >> 4];
  const hertz = HERTZ[(b2 >> 2) & 0x03];
  if (!rate || !hertz) return 0;
  const slower = version === 3 ? 1 : version === 2 ? 2 : 4;
  const perByte = version === 3 ? 144_000 : 72_000;
  return Math.floor((perByte * rate) / (hertz / slower)) + ((b2 >> 1) & 0x01);
}
