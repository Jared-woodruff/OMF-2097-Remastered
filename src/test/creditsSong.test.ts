// The credits' song and the clock they follow it by. Report #38 (choppy credits on Linux): the web view's media player
// gave the song's position in steps of a whole block or two of its file (85 ms each), leapt seconds ahead of the sound
// and stopped, and the show with it. The desktop app plays the song in pieces there (audio/songPlayer.ts), and the clock
// runs evenly on a position that comes in steps.
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioSystem, type Track } from '../audio/audio';
import { crc16, FlacCutter } from '../audio/flac';
import { SongPieces } from '../audio/songPlayer';
import { Conductor } from '../game/credits/conductor';
import { SONG_LENGTH } from '../game/credits/song';

describe("the credits' clock", () => {
  /** The clock following a song whose position (s) at a time (s) is `position`, 60 looks a second; its times. */
  const follow = (seconds: number, position: (t: number) => number | null, clock?: { jumpAt: number }): number[] => {
    let t = 0;
    const c = new Conductor({ position: () => position(t) } as Track, () => 1000 * (5 + t));
    const times: number[] = [];
    for (let i = 0; i < seconds * 60; i++) {
      t = i / 60;
      if (clock && Math.abs(t - clock.jumpAt) < 1e-6) c.jump(0);
      c.sync();
      times.push(c.time);
    }
    return times;
  };
  /** How far it moved at each look, 1 being even. */
  const moves = (times: number[], from: number) => times.slice(1).map((t, i) => (t - times[i]) * 60).slice(from * 60);

  // (the audio clock's blocks; a Linux sound server's; one and two blocks of the song's file, as in the report)
  it.each([0.003, 0.0213, 4096 / 48000, 8192 / 48000])('runs evenly on a position that comes in steps of %f s', (step) => {
    const times = follow(12, (t) => Math.floor(t / step) * step);
    const m = moves(times, 1.5);
    expect(Math.min(...m)).toBeGreaterThan(0.85);
    expect(Math.max(...m)).toBeLessThan(1.15);
    expect(Math.abs(times[times.length - 1] - (12 - 1 / 60))).toBeLessThan(0.02);
  });

  it('waits for the song to start, stands still with it, and goes on with it, never backwards', () => {
    // (nothing for a second; the song from 4 s on; stopped from 3 to 6 s)
    const times = follow(9, (t) => (t < 1 ? null : 3 + (t < 3 ? t : t < 6 ? 3 : t - 3)));
    expect(times[59]).toBe(0);
    expect(times[60]).toBe(4);
    const stopped = times.slice(3.3 * 60, 6 * 60);
    expect(new Set(stopped).size).toBe(1);
    expect(stopped[0]).toBeGreaterThanOrEqual(6);
    expect(stopped[0]).toBeLessThan(6.3);
    expect(Math.min(...moves(times, 0))).toBeGreaterThanOrEqual(0);
    expect(times[times.length - 1]).toBeCloseTo(3 + 9 - 1 / 60 - 3, 1);
  });

  it("jumps with the song: ahead at once (the cut to its ending), back after the show's own jump", () => {
    const cut = follow(4, (t) => (t < 2 ? t : t + 40));
    expect(cut[119]).toBeCloseTo(119 / 60, 2);
    expect(cut[120]).toBeCloseTo(42, 2);
    const back = follow(4, (t) => (t < 2 ? t + 10 : t), { jumpAt: 2 });
    expect(back[119]).toBeCloseTo(10 + 119 / 60, 2);
    expect(back[120]).toBeCloseTo(2, 2);
  });
});

const ENDING = 'public/audio/credits/twenty-ninety-seven-remix-ending.flac';

describe.skipIf(!existsSync(ENDING))('the song in pieces', () => {
  const file = existsSync(ENDING) ? new Uint8Array(readFileSync(ENDING)) : new Uint8Array();
  /** The file read as it comes: in parts of all sizes. */
  const read = (bytes: Uint8Array): FlacCutter => {
    const cutter = new FlacCutter();
    for (let i = 0, n = 1; i < bytes.length; n = (n * 7919) % 100_003) {
      cutter.add(bytes.subarray(i, i + n));
      i += n;
    }
    cutter.end();
    return cutter;
  };
  const startOf = (c: FlacCutter, frame: number) => (c as unknown as { startOf(f: number): number }).startOf(frame);

  it('are files of their own, with the same sound in them', () => {
    const song = read(file);
    expect(song.rate).toBe(48000);
    expect(song.frames).toBe(Math.ceil(song.samples / song.block));
    for (let from = 0; from < song.frames; from += 150) {
      const bytes = new Uint8Array(song.piece(from, from + 150));
      const piece = read(bytes);   // (which finds the frames 0, 1, 2...)
      const last = from + 150 >= song.frames;
      expect(piece.frames).toBe(last ? song.frames - from : 150);
      expect(piece.samples).toBe(last ? song.samples - from * song.block : 150 * song.block);
      for (let f = 0; f < piece.frames; f++) {
        const a = startOf(piece, f), b = startOf(piece, f + 1), end = startOf(song, from + f + 1);
        if (crc16(bytes, a, b) !== 0) throw new Error(`frame ${from + f}: wrong sum`);
        // (all that follows the header, which is 16 bytes at the most)
        const sound = b - a - 16 - 2;
        if (Buffer.compare(bytes.subarray(b - 2 - sound, b - 2), file.subarray(end - 2 - sound, end - 2)) !== 0) throw new Error(`frame ${from + f}: not the same`);
      }
    }
  });

  it('cannot be had from something else', () => {
    expect(() => read(new TextEncoder().encode('<!doctype html>'.repeat(50)))).toThrow('not a FLAC file');
    expect(() => read(file.subarray(0, 30))).toThrow('not a FLAC file');
  });

  describe('set on the audio clock', () => {
    /** A level and its changes: steps and ramps to a value at a time. */
    interface Level { value: number; changes: { at: number; to: number; ramp: boolean }[] }
    /** What was set: from when to when (the audio clock), from which second of its piece, and its level. */
    interface Sound { at: number; offset: number; until: number; piece: number; level: Level }
    let now = 0;
    let sounds: Sound[] = [];
    const param = () => {
      const p = {
        value: 1,
        changes: [] as Level['changes'],
        setValueAtTime: (to: number, at: number) => p.changes.push({ at, to, ramp: false }),
        linearRampToValueAtTime: (to: number, at: number) => p.changes.push({ at, to, ramp: true }),
        setTargetAtTime() {},
        cancelScheduledValues() {},
      };
      return p;
    };
    const levelAt = (l: Level, t: number): number => {
      let before = { at: -Infinity, to: l.value };
      for (const c of l.changes) {
        if (c.at > t) return c.ramp ? before.to + ((c.to - before.to) * (t - before.at)) / (c.at - before.at) : before.to;
        before = c;
      }
      return before.to;
    };
    const node = { connect() {}, disconnect() {} };
    const ctx = {
      get currentTime() { return now; },
      state: 'running',
      sampleRate: 48000,
      resume: async () => { ctx.state = 'running'; },
      createGain: () => ({ ...node, gain: param() }),
      createAnalyser: () => ({ ...node }),
      createBufferSource: () => {
        const s: Sound = { at: -1, offset: 0, until: Infinity, piece: -1, level: param() };
        return {
          ...node,
          connect(to: { gain: Level }) { s.level = to.gain; },
          set buffer(b: { piece: number }) { s.piece = b.piece; },
          start(at: number, offset: number) { sounds.push(Object.assign(s, { at, offset })); },
          stop(at = now) { s.until = Math.min(s.until, at); },
        };
      },
      // (the piece a file is: which of the song's frames it starts with, told by its first frame's sound)
      decodeAudioData: async (data: ArrayBuffer) => ({ piece: pieceOf(data) }),
    };
    const song = file.length ? read(file) : new FlacCutter();
    const LENGTH = (40 * song.block) / song.rate;
    const pieceOf = (data: ArrayBuffer): number => {
      const bytes = new Uint8Array(data), tail = bytes.subarray(80, 240);
      for (let k = 0; k * 40 < song.frames; k++) {
        const at = startOf(song, k * 40);
        if (Buffer.from(file.buffer, file.byteOffset + at, 300).indexOf(tail) >= 0) return k;
      }
      return -1;
    };
    /** The position a sound plays at the audio clock's time t, if the song's start is at `zero`. */
    const positionOf = (s: Sound, t: number) => s.piece * LENGTH + s.offset + (t - s.at);
    const settle = async () => {
      for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
    };
    let feed: (bytes: number) => void = () => undefined;
    let end: () => void = () => undefined;
    let playing: SongPieces | null = null;
    const errors = vi.fn();

    beforeEach(() => {
      now = 10;
      ctx.sampleRate = 48000;
      sounds = [];
      errors.mockClear();
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      let sent = 0;
      vi.stubGlobal('fetch', async () => new Response(new ReadableStream({
        start(c) {
          feed = (bytes) => {
            c.enqueue(file.slice(sent, sent + bytes));
            sent += bytes;
          };
          end = () => c.close();
        },
      })));
    });
    afterEach(() => {
      playing?.close();
      playing = null;
      vi.useRealTimers();
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });
    const open = () => (playing = new SongPieces(ctx as unknown as AudioContext, 'song.flac', errors));
    /** Lets time pass, a second at a time, as the page would. */
    const pass = async (seconds: number) => {
      for (let i = 0; i < seconds; i++) {
        now += 1;
        vi.advanceTimersByTime(1000);
        await settle();
      }
    };

    it('starts as soon as its first piece is in, and plays without a gap to the end, at the positions it says', async () => {
      const s = open();
      await settle();
      feed(300_000);
      await settle();
      expect(s.position()).toBeNull();
      feed(900_000);
      await settle();
      const zero = sounds[0].at;
      expect(zero - now).toBeLessThan(0.1);
      // (set, but an audio clock that never moves does not play it: the credits give it up, see SONG_START_WAIT)
      expect(s.position()).toBeNull();
      now = zero + 1;
      expect(s.position()).toBeCloseTo(1, 9);
      expect(s.timeOf(20)).toBeCloseTo(zero + 20, 9);
      feed(file.length);
      end();
      await settle();
      await pass(40);
      // Every moment of it: one sound, or two during a change of pieces, at the song's position, together at its level.
      const length = song.samples / 48000;
      for (let t = 0.02; t < length; t += 0.0013) {
        const on = sounds.filter((x) => x.at <= zero + t && x.until > zero + t);
        if (on.length < 1 || on.length > 2) throw new Error(`${on.length} sounds at ${t}`);
        for (const x of on) expect(positionOf(x, zero + t)).toBeCloseTo(t, 6);
        expect(on.reduce((sum, x) => sum + levelAt(x.level, zero + t), 0)).toBeCloseTo(1, 6);
      }
      // (a sample may be due just before the level's first change: not one is to come through at full level)
      for (const x of sounds) expect(levelAt(x.level, x.at - 1e-9)).toBe(0);
      expect(s.position()).toBeGreaterThan(length);
      expect(errors).not.toHaveBeenCalled();
    });

    // (the browser draws a sound set between two samples anew, a little duller; heard at 44.1 kHz from the second piece on)
    it.each([44100, 48000, 96000])('sets its pieces on whole samples of a %i Hz audio clock, from whole samples of theirs', async (rate) => {
      ctx.sampleRate = rate;
      now = (128 * 4321) / rate;
      const s = open();
      s.seek(5.4321);
      await settle();
      feed(file.length);
      end();
      await settle();
      await pass(20);
      expect(sounds.length).toBeGreaterThan(5);
      for (const x of sounds) {
        for (const t of [x.at, x.offset]) expect(Math.abs(t * rate - Math.round(t * rate))).toBeLessThan(1e-5);
      }
    });

    it('moves to a position once the file is in that far, and plays on from there', async () => {
      const s = open();
      await settle();
      feed(1_200_000);
      await settle();
      now += 1;
      const before = sounds.length;
      s.seek(21.5);
      await settle();
      expect(s.position()).toBeNull();
      expect(s.timeOf(22)).toBeNull();
      for (const x of sounds) expect(x.until).toBeLessThan(now + 0.1);
      feed(file.length);
      end();
      await settle();
      const first = sounds[before];
      expect(positionOf(first, first.at)).toBeCloseTo(21.5, 6);
      now = first.at + 2;
      expect(s.position()).toBeCloseTo(23.5, 6);
      // (the system holds the audio clock: that is a song to be played on, not one to be skipped)
      expect(s.resume()).toBe(false);
      ctx.state = 'suspended';
      expect(s.resume()).toBe(true);
    });

    it('is cut to its ending as a track, at the position asked for, on whole samples; and not, when that is taken back', async () => {
      vi.stubGlobal('window', globalThis);
      const audio = new AudioSystem();
      Object.assign(audio, { ctx, out: node, songInPieces: true });
      const track = audio.playTrack('song.flac', errors)!;
      await settle();
      feed(file.length);
      end();
      await settle();
      const zero = sounds[0].at, before = sounds.length;
      now = zero + 3.3;
      const ending = { piece: -2 } as unknown as AudioBuffer;
      // (the ending's file holds the song from 40 s on, and is to play it from 40.5 s on when the song is at 7.1234567 s)
      const cut = () => track.cutTo(ending, 7.1234567, 40.5, 40);
      expect(cut()).toBe(true);
      expect(cut()).toBe(false);
      expect(track.uncut()).toBe(true);
      expect(track.uncut()).toBe(false);
      expect(cut()).toBe(true);
      const [first, second] = sounds.slice(before);
      expect(first.until).toBeLessThan(Infinity);
      expect(second.at).toBeCloseTo(zero + 7.1234567 - 0.005, 4);
      expect(second.offset).toBeCloseTo(0.5 - 0.005, 4);
      for (const t of [second.at, second.offset]) expect(Math.abs(t * 48000 - Math.round(t * 48000))).toBeLessThan(1e-5);
      expect(levelAt(second.level, second.at - 1e-9)).toBe(0);
      expect(levelAt(second.level, second.at + 0.01)).toBe(1);
      now = zero + 7;
      expect(track.position()).toBeCloseTo(7, 6);
      now = zero + 8;
      expect(track.position()).toBeCloseTo(40.5 + 8 - 7.1234567, 6);
      track.stop(0);
      await new Promise((r) => setTimeout(r, 150));
      for (const x of sounds) expect(x.until).toBeLessThan(Infinity);
    });

    it('says so when it cannot be played, once; and is quiet once it was closed', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      vi.stubGlobal('fetch', async () => new Response('no such file', { status: 404 }));
      open();
      await settle();
      expect(errors).toHaveBeenCalledTimes(1);
      const s = open();
      s.close();
      await settle();
      expect(s.position()).toBeNull();
      expect(errors).toHaveBeenCalledTimes(1);
    });
  });

  it("is the length the credits' song says it is", () => {
    const whole = 'public/audio/credits/twenty-ninety-seven-remix.flac';
    const head = new FlacCutter();
    head.add(new Uint8Array(readFileSync(whole)).subarray(0, 100_000));
    expect(head.samples / head.rate).toBeCloseTo(SONG_LENGTH, 2);
  });
});
