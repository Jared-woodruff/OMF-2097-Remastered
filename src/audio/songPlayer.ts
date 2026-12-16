// What plays a song file for AudioSystem.playTrack: the web view's media player (SongElement), or the song in pieces that
// are decoded and set one after the other on the audio clock (SongPieces, for the desktop app on macOS and Linux). Their
// media player is no use for it: it needs byte ranges, which the app does not serve there, and on Linux a song played
// from memory instead lost whole blocks on its way into Web Audio and stopped for seconds, its position up to ten seconds
// off and in steps (report #38: the credits, which keep time with the song, leapt and stood still with it).
import { FlacCutter } from './flac';

export interface SongPlayer {
  /** Its sound. */
  readonly out: AudioNode;
  /** The position playing in the song (s), as Track.position. */
  position(): number | null;
  /** The audio clock's time at which the song reaches a position (s); null while it does not play. */
  timeOf(pos: number): number | null;
  /** Moves the song to a position (s). */
  seek(pos: number): void;
  /** Plays on after something outside the game paused the song; true when it did. */
  resume(): boolean;
  /** Plays no more, though its sound stays connected (the song goes on from another file). */
  pause(): void;
  /** Lets go of it all. */
  close(): void;
}

/**
 * A time (s) on a whole sample of the audio clock, where sounds are to be set (and from whole samples of theirs): one set
 * between two is drawn anew from its samples, which takes up to 6 dB from it at 16 kHz.
 */
export function onSample(ctx: BaseAudioContext, t: number): number {
  return Math.round(t * ctx.sampleRate) / ctx.sampleRate;
}

export class SongElement implements SongPlayer {
  readonly out: AudioNode;
  private el = new Audio();
  /** The audio clock's time when the song came to its end (its position runs on past it, in silence), or -1. */
  private endedAt = -1;

  constructor(private ctx: AudioContext, url: string, onError: () => void) {
    const { el } = this;
    el.preload = 'auto';
    el.addEventListener('error', onError, { once: true });
    el.addEventListener('ended', () => (this.endedAt = ctx.currentTime));
    el.src = url;
    this.out = ctx.createMediaElementSource(el);
    void el.play().catch(() => undefined);
  }

  position(): number | null {
    const { el, ctx } = this;
    if (this.endedAt >= 0) return el.duration + (ctx.currentTime - this.endedAt);
    return el.readyState >= 2 && !el.paused && el.currentTime > 0 ? el.currentTime : null;
  }

  timeOf(pos: number): number | null {
    return this.el.paused ? null : this.ctx.currentTime + (pos - this.el.currentTime);
  }

  seek(pos: number): void {
    this.el.currentTime = Math.max(0, pos);
    this.endedAt = -1;
  }

  resume(): boolean {
    const { el } = this;
    if (this.endedAt >= 0 || !el.paused || el.currentTime <= 0) return false;
    void el.play().catch(() => undefined);
    return true;
  }

  pause(): void {
    this.el.pause();
  }

  close(): void {
    this.el.pause();
    this.el.removeAttribute('src');
    this.el.load();
    this.endedAt = -1;
    this.out.disconnect();
  }
}

/**
 * Frames in a piece (3.4 s of the credits' song: 4096 samples each at 48 kHz; the pieces start on whole samples of a
 * 44.1 kHz audio clock as well), and those of the next piece that it holds too, where the one takes over from the other.
 */
const PIECE = 40;
const SHARED = 4;
/** Seconds: how far ahead the pieces are decoded, how long one takes to take over, from a piece being ready to its sound. */
const AHEAD = 12;
const CROSS = 0.01;
const LEAD = 0.05;

interface Piece {
  buffer: AudioBuffer | null;
  /** Set on the audio clock. */
  playing: { source: AudioBufferSourceNode; gain: GainNode } | null;
}

/** A FLAC file played while it is still being read. */
export class SongPieces implements SongPlayer {
  readonly out: GainNode;
  private file = new FlacCutter();
  private pieces = new Map<number, Piece>();
  /** The audio clock's time of the song's position 0; null while the piece to start with is not ready. */
  private zero: number | null = null;
  /** The position it starts, or started, from. */
  private from = 0;
  private reading = new AbortController();
  private timer: ReturnType<typeof setInterval>;
  private over = false;

  constructor(private ctx: AudioContext, url: string, private onError: () => void) {
    this.out = ctx.createGain();
    this.timer = setInterval(() => this.fill(), 1000);
    void this.read(url).catch((err) => this.fail(err));
  }

  position(): number | null {
    const pos = this.zero === null || this.over ? -1 : this.ctx.currentTime - this.zero;
    return pos > this.from ? pos : null;
  }

  timeOf(pos: number): number | null {
    return this.zero === null || this.over ? null : this.zero + pos;
  }

  seek(pos: number): void {
    for (const p of this.pieces.values()) this.hush(p);
    this.from = onSample(this.ctx, Math.max(0, pos));
    this.zero = null;
    this.fill();
  }

  resume(): boolean {
    if (this.ctx.state === 'running' || this.position() === null) return false;
    void this.ctx.resume();
    return true;
  }

  pause(): void {
    this.over = true;
    this.reading.abort();
    clearInterval(this.timer);
    for (const p of this.pieces.values()) this.hush(p);
    this.pieces.clear();
  }

  close(): void {
    this.pause();
    this.out.disconnect();
  }

  private fail(err: unknown): void {
    if (this.over) return;
    console.warn('The song cannot be played:', err);
    this.pause();
    this.onError();
  }

  private async read(url: string): Promise<void> {
    const res = await fetch(url, { signal: this.reading.signal });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const add = (bytes: Uint8Array) => {
      this.file.add(bytes);
      this.fill();
    };
    const reader = res.body?.getReader();
    if (reader) {
      for (let part = await reader.read(); !part.done; part = await reader.read()) add(part.value);
    } else {
      add(new Uint8Array(await res.arrayBuffer()));
    }
    this.file.end();
    this.fill();
  }

  /** The position from which a piece takes over from the one before, in the middle of what they share. */
  private startOf(k: number): number {
    return k <= 0 ? 0 : onSample(this.ctx, ((k * PIECE + SHARED / 2) * this.file.block) / this.file.rate - CROSS / 2);
  }

  /** Has the pieces decoded that play soon, as far as the file is in; starts the song; lets go of what was played. */
  private fill(): void {
    const { file, pieces } = this;
    if (this.over || !file.rate) return;
    const at = this.position() ?? this.from;
    let first = 0;
    while (this.startOf(first + 1) <= at) first++;
    for (const k of pieces.keys()) if (k < first - 1) pieces.delete(k);
    for (let k = first; this.startOf(k) < at + AHEAD; k++) {
      const all = file.frames >= (k + 1) * PIECE + SHARED;
      // (the file's last piece is a shorter one, unless the one before holds all that is left)
      if (!all && !(file.whole && file.frames > k * PIECE + SHARED / 2)) break;
      if (!pieces.has(k)) this.decode(k);
    }
    if (this.zero === null && pieces.get(first)?.buffer) this.zero = onSample(this.ctx, this.ctx.currentTime + LEAD) - this.from;
    for (const [k, p] of pieces) this.play(k, p);
  }

  private decode(k: number): void {
    const piece: Piece = { buffer: null, playing: null };
    this.pieces.set(k, piece);
    this.ctx.decodeAudioData(this.file.piece(k * PIECE, (k + 1) * PIECE + SHARED)).then(
      (buffer) => {
        piece.buffer = buffer;
        this.fill();
      },
      (err) => this.fail(err),
    );
  }

  /** Sets a piece on the audio clock, for its part of the song (what is left of it, when it comes late). */
  private play(k: number, piece: Piece): void {
    const { ctx, zero } = this;
    if (zero === null || !piece.buffer || piece.playing) return;
    const from = Math.max(this.startOf(k), this.from, onSample(ctx, ctx.currentTime - zero + LEAD / 2));
    const to = this.startOf(k + 1) + CROSS;
    if (from > to - 2 * CROSS) return;
    const source = ctx.createBufferSource();
    source.buffer = piece.buffer;
    const gain = ctx.createGain();
    source.connect(gain);
    gain.connect(this.out);
    // (silent from the start: its first sample may be due a moment before the change of level)
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0, zero + from);
    gain.gain.linearRampToValueAtTime(1, zero + from + CROSS);
    gain.gain.setValueAtTime(1, zero + to - CROSS);
    gain.gain.linearRampToValueAtTime(0, zero + to);
    source.onended = () => gain.disconnect();
    source.start(zero + from, from - (k * PIECE * this.file.block) / this.file.rate);
    source.stop(zero + to);
    piece.playing = { source, gain };
  }

  /** Takes a piece off the audio clock. */
  private hush(piece: Piece): void {
    if (!piece.playing) return;
    const { source, gain } = piece.playing, now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, CROSS / 3);
    source.stop(now + 3 * CROSS);
    piece.playing = null;
  }
}
