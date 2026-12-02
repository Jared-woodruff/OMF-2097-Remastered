// HD stills: pictures of a fight in the remastered look, taken for the indexed captures the newsroom shows (the
// winner's pose, a blow). The game asks for one when it makes its capture (game/harScreencap.ts); the renderer takes it
// from its next remastered frame of the fight: that screen area, the robots in color and the rest in grey, like the
// capture. The newsroom then shows the still in place of the capture, which classic graphics keep showing.

/** A still: the native screen area it shows, and its picture once taken. */
export interface HdStill {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The picture (opaque, rows bottom-up), null until taken, or if it could not be (classic graphics, no renderer). */
  tex: WebGLTexture | null;
  /** Taken or given up. */
  done: boolean;
}

/** Stills asked for and not yet taken or given up (oldest first). */
export const stillRequests: HdStill[] = [];
/** At most this many wait (without a renderer they are never taken: the oldest are dropped). */
const MAX_WAITING = 8;

/** Asks for a still of the native screen area (x, y, w, h) of the frame being made. */
export function requestStill(x: number, y: number, w: number, h: number): HdStill {
  const s: HdStill = { x, y, w, h, tex: null, done: false };
  stillRequests.push(s);
  while (stillRequests.length > MAX_WAITING) stillRequests.shift()!.done = true;
  return s;
}
