// The credits' clock: the song's position (song.ts), which everything in the credits is timed by. With the song
// playing, it runs on the page's clock, held to the audio's own position; without the song (no audio, the file missing,
// a song that never starts, the headless tests) the credits keep their own time instead, counting the game's static
// ticks, and "cut" to the song's ending by jumping.
import type { Track } from '../../audio/audio';

/** Further than this (s) from the audio's position, the clock jumps onto it instead of easing. */
const RESYNC = 0.3;
/** The audio's position not moving for this long (s): the song stands still, and the clock with it. */
const STILL = 0.25;
/** The audio's position is judged by the last one to two of these (s). */
const SPAN = 0.5;

export class Conductor {
  /** The song's position (s). */
  time = 0;
  /** The credits' own time: no song (the time moves on with the game's ticks). */
  private own: boolean;
  /** The last look at the audio: when (the page's clock, s; -1: none since a jump), its position, when that last moved. */
  private lookedAt = -1;
  private pos = 0;
  private movedAt = 0;
  /** The most the position was ahead of the page's clock (s) in the span running now, its start, and the span before. */
  private ahead = 0;
  private spanAt = 0;
  private aheadBefore = 0;

  constructor(private track: Track | null, private now: () => number = () => performance.now()) {
    this.own = !track;
  }

  /** The song is followed (not the credits' own time). */
  get following(): boolean {
    return !this.own;
  }

  /** The song cannot be played after all (it failed, or never started): the credits keep their own time from here on. */
  ownTime(): void {
    this.own = true;
    this.track = null;
  }

  /** A static tick of the game (ms of its time): the credits' own time moves on with it. */
  tick(ms: number): void {
    if (this.own) this.time += ms / 1000;
  }

  /** Follows the song (each frame and each static tick). */
  sync(): void {
    if (this.own || !this.track) return;
    const pos = this.track.position();
    if (pos === null) {
      // (not playing yet, or stopped: the clock waits)
      this.lookedAt = -1;
      return;
    }
    const now = this.now() / 1000;
    const jumped = this.lookedAt < 0 || pos < this.pos - RESYNC;
    const dt = jumped ? 0 : now - this.lookedAt;
    this.lookedAt = now;
    if (jumped || pos !== this.pos) this.movedAt = now;
    this.pos = pos;
    if (jumped) this.time = pos;
    const still = now - this.movedAt > STILL;
    if (jumped || still) this.ahead = this.aheadBefore = -Infinity;
    if (still) return;
    // The position comes in steps, long ones on some systems, and each holds until the next: it is right when it has
    // just moved, and late after that. So the song is where it was furthest ahead lately.
    if (now - this.spanAt > SPAN) {
      this.aheadBefore = this.ahead;
      this.ahead = -Infinity;
      this.spanAt = now;
    }
    this.ahead = Math.max(this.ahead, pos - now);
    const next = this.time + dt;
    const off = now + Math.max(this.ahead, this.aheadBefore) - next;
    this.time = Math.abs(off) > RESYNC ? next + off : Math.max(this.time, next + off * Math.min(1, dt * 8));
  }

  /** Jumps to a position of the song (the credits' own time only: the song itself is moved by its track). */
  jump(pos: number): void {
    if (this.own) this.time = pos;
    else this.lookedAt = -1;
  }
}
