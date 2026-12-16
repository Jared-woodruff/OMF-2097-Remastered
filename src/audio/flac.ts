// Cuts a FLAC file into short FLAC files while it is still being read (songPlayer.ts plays the credits' song from them):
// each piece is a run of the file's frames, numbered from 0 again, under a header of its own. Nothing is decoded here.
// The format is RFC 9639's; only files with one block size can be cut, which is what encoders make.

/** The remainders of the bytes 0 to 255 for a CRC of `bits` bits. */
function crcTable(bits: number, poly: number): Uint16Array {
  return Uint16Array.from({ length: 256 }, (_, i) => {
    let c = i << (bits - 8);
    for (let k = 0; k < 8; k++) c = c & (1 << (bits - 1)) ? (c << 1) ^ poly : c << 1;
    return c & ((1 << bits) - 1);
  });
}

const CRC8 = crcTable(8, 0x07);
const CRC16 = crcTable(16, 0x8005);

function crc8(d: Uint8Array, from: number, to: number): number {
  let c = 0;
  for (let i = from; i < to; i++) c = CRC8[c ^ d[i]];
  return c;
}

/** The sum at a frame's end; over a whole frame with its sum, 0. */
export function crc16(d: Uint8Array, from: number, to: number): number {
  let c = 0;
  for (let i = from; i < to; i++) c = ((c << 8) & 0xffff) ^ CRC16[(c >> 8) ^ d[i]];
  return c;
}

/** 'fLaC', and the head of the only block before the frames: STREAMINFO. */
const HEAD = [0x66, 0x4c, 0x61, 0x43, 0x80, 0, 0, 34];
const INFO_BYTES = 34;
/** A frame header is no longer than this. */
const HEADER_MAX = 16;

interface FrameHeader {
  number: number;
  /** Where the number ends, and where the header does (its CRC included). */
  numberEnd: number;
  end: number;
}

export class FlacCutter {
  /** Samples per second, and in a frame (the last one may be shorter); 0 until the file's head is in. */
  rate = 0;
  block = 0;
  /** The file's samples (0: it does not say). */
  samples = 0;
  /** The file is complete (end() was called). */
  whole = false;
  private data = new Uint8Array(1 << 20);
  private size = 0;
  private info = new Uint8Array(INFO_BYTES);
  /** Where the frames found so far start, and from where on the next one is looked for. */
  private starts: number[] = [];
  private from = 0;

  /** The next part of the file. Throws when it cannot be cut. */
  add(bytes: Uint8Array): void {
    if (this.size + bytes.length > this.data.length) {
      const bigger = new Uint8Array(Math.max(this.data.length * 2, this.size + bytes.length));
      bigger.set(this.data.subarray(0, this.size));
      this.data = bigger;
    }
    this.data.set(bytes, this.size);
    this.size += bytes.length;
    if (this.starts.length || this.readHead()) this.findFrames();
  }

  /** The file is complete. */
  end(): void {
    this.whole = true;
    if (this.starts.length) this.findFrames();
    if (!this.frames) throw new Error('not a FLAC file, or an empty one');
  }

  /** The frames that are in, whole. */
  get frames(): number {
    return this.whole ? this.starts.length : Math.max(0, this.starts.length - 1);
  }

  /** The frames `from` up to `to` (not included) as a FLAC file. */
  piece(from: number, to: number): ArrayBuffer {
    to = Math.min(to, this.frames);
    const d = this.data;
    // (a frame's number only gets shorter)
    const out = new Uint8Array(HEAD.length + INFO_BYTES + this.startOf(to) - this.startOf(from));
    out.set(HEAD);
    out.set(this.info, HEAD.length);
    const last = this.whole && to === this.frames && this.samples > 0;
    new DataView(out.buffer).setUint32(HEAD.length + 14, last ? this.samples - from * this.block : (to - from) * this.block);
    let o = HEAD.length + INFO_BYTES;
    const copy = (a: number, b: number) => {
      out.set(d.subarray(a, b), o);
      o += b - a;
    };
    for (let f = from; f < to; f++) {
      const at = this.startOf(f), end = this.startOf(f + 1), frame = o;
      const head = this.header(at)!;
      copy(at, at + 4);
      o = writeNumber(out, o, f - from);
      copy(head.numberEnd, head.end - 1);
      out[o] = crc8(out, frame, o);
      o++;
      copy(head.end, end - 2);
      const sum = crc16(out, frame, o);
      out[o++] = sum >> 8;
      out[o++] = sum & 0xff;
    }
    return out.buffer.slice(0, o);
  }

  private startOf(frame: number): number {
    return this.starts[frame] ?? this.size;
  }

  /** The file's head: the blocks before the first frame. False while it is not all in. */
  private readHead(): boolean {
    const d = this.data;
    if (this.size < HEAD.length + INFO_BYTES) return false;
    if (HEAD.slice(0, 4).some((b, i) => d[i] !== b) || (d[4] & 0x7f) !== 0) throw new Error('not a FLAC file');
    let at = 4, last = false;
    while (!last) {
      if (at + 4 > this.size) return false;
      last = d[at] >= 0x80;
      at += 4 + ((d[at + 1] << 16) | (d[at + 2] << 8) | d[at + 3]);
    }
    if (at + HEADER_MAX > this.size) return false;
    const v = new DataView(d.buffer);
    this.block = v.getUint16(8);
    this.rate = v.getUint32(18) >>> 12;
    this.samples = (d[21] & 15) * 2 ** 32 + v.getUint32(22);
    if (this.block !== v.getUint16(10) || !this.rate || this.header(at)?.number !== 0) throw new Error('this FLAC file cannot be cut');
    // The pieces' STREAMINFO: the file's, but for what is different for each, or not known of it (0): its frames' sizes,
    // its samples (written with the piece), and the MD5 sum of its sound.
    this.info.set(d.subarray(8, 8 + INFO_BYTES));
    this.info.fill(0, 4, 10);
    this.info[13] &= 0xf0;
    this.info.fill(0, 14);
    this.starts.push(at);
    this.from = at + 1;
    return true;
  }

  /** A frame starts where a header with the next frame's number stands: they do not say how long they are. */
  private findFrames(): void {
    const d = this.data.subarray(0, this.size);
    // (near the end of what is in, a header may still be cut off)
    const until = this.whole ? this.size - 2 : this.size - HEADER_MAX;
    for (;;) {
      const at = d.indexOf(0xff, this.from);
      if (at < 0 || at >= until) {
        this.from = Math.max(this.from, at < 0 ? this.size : at);
        return;
      }
      if (this.header(at)?.number === this.starts.length) this.starts.push(at);
      this.from = at + 1;
    }
  }

  /** The frame header at `at`, or null if there is none. */
  private header(at: number): FrameHeader | null {
    const d = this.data;
    if (d[at] !== 0xff || d[at + 1] !== 0xf8) return null;
    // The frame's number, written as UTF-8 writes a character's.
    let i = at + 4;
    const first = d[i++];
    const more = first < 0x80 ? 0 : Math.clz32(~(first << 24)) - 1;
    let number = more ? first & (0x3f >> more) : first;
    for (let k = 0; k < more; k++) number = number * 64 + (d[i++] & 0x3f);
    const numberEnd = i;
    // (a block size and a sample rate that have no code of their own follow it)
    const size = d[at + 2] >> 4, rate = d[at + 2] & 15;
    i += (size === 6 ? 1 : size === 7 ? 2 : 0) + (rate === 12 ? 1 : rate === 13 || rate === 14 ? 2 : 0);
    return crc8(d, at, i) === d[i] ? { number, numberEnd, end: i + 1 } : null;
  }
}

/** Writes a frame's number at `o`, as UTF-8 writes a character's; returns where it ends. */
function writeNumber(out: Uint8Array, o: number, n: number): number {
  if (n < 0x80) {
    out[o++] = n;
    return o;
  }
  const more = n < 0x800 ? 1 : n < 0x10000 ? 2 : 3;
  out[o++] = ((0xff80 >> more) & 0xff) | (n >> (6 * more));
  for (let k = more - 1; k >= 0; k--) out[o++] = 0x80 | ((n >> (6 * k)) & 0x3f);
  return o;
}
