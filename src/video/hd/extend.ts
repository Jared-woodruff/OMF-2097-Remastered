// Widescreen background extension: widens a 320x200 scene background in index space so the
// same palette effects apply. The sides are mirrored copies of the edge regions; the HD
// compositor darkens/desaturates them progressively so the eye stays on the original playfield.
import { Surface } from '../surface';

/** Extra native pixels built on each side (enough for ~21:9). */
export const EXT_MAX = 128;

const cache = new WeakMap<Surface, { version: number; surf: Surface }>();
/** The ready-made widescreen versions (real sides, not mirrored ones). */
const readyMade = new WeakSet<Surface>();

/** Uses a ready-made widescreen version of a background (EXT_MAX more columns on each side) instead of mirroring. */
export function setExtendedBackground(bg: Surface, wide: Surface): void {
  if (wide.w !== bg.w + EXT_MAX * 2 || wide.h !== bg.h) return;
  cache.set(bg, { version: bg.version, surf: wide });
  readyMade.add(wide);
}

/** Whether an extended background's sides are mirrored copies of the center (not a ready-made widescreen version). */
export function hasMirroredSides(ext: Surface): boolean {
  return !readyMade.has(ext);
}

/**
 * The palette entries a painted widescreen canvas's sides may be drawn through (HD_WIDE_INDEX_FS's u_used): 1 for each
 * entry the background uses; with the artwork's palette (`base`, RGBA), 2 for those of them the live palette (`live`,
 * RGB) has made something else than the artwork's, more than `tolerance` on a channel. A screen's painted sides leave
 * those out (the game's black of entry 0, the player's robot colors on the tournaments' screens): drawn through them,
 * the painting would take their colors. Fights pass no `base`: their palette effects are the arena's own.
 */
export function sideEntries(used: ArrayLike<number>, base: Uint8Array | null, live: Uint8Array, tolerance: number): Uint8Array {
  const out = new Uint8Array(256);
  for (let k = 0; k < used.length; k++) {
    const i = used[k];
    out[i] = 1;
    if (!base) continue;
    const d = Math.max(Math.abs(base[i * 4] - live[i * 3]), Math.abs(base[i * 4 + 1] - live[i * 3 + 1]), Math.abs(base[i * 4 + 2] - live[i * 3 + 2]));
    if (d > tolerance) out[i] = 2;
  }
  return out;
}

export function extendedBackground(bg: Surface): Surface {
  const hit = cache.get(bg);
  if (hit && hit.version === bg.version) return hit.surf;
  const w = bg.w;
  const h = bg.h;
  const ew = w + EXT_MAX * 2;
  const out = new Surface(ew, h, undefined, -1);
  const src = bg.data;
  const dst = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < ew; x++) {
      let sx = x - EXT_MAX;
      // Mirror at the edges (reflect without repeating the edge column), wrapping if needed.
      if (sx < 0) sx = -sx - 1;
      if (sx >= w) sx = 2 * w - sx - 1;
      sx = Math.max(0, Math.min(w - 1, sx));
      dst[y * ew + x] = src[y * w + sx];
    }
  }
  out.source = { kind: 'background', key: `${bg.source?.key ?? 'bg'}#ext` };
  cache.set(bg, { version: bg.version, surf: out });
  return out;
}
