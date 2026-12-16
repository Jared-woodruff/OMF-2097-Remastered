// The credits' stage: the main menu's painted city (public/hd/menu: the sky, the city, the two towers, the statue of a
// robot and the statue in the spotlight, two rows of crowd, see video/stage/parallax.ts) under a camera that rises and
// sinks through their depths, graded from night (the title) to dawn (the end titles), and its light: behind the city, the
// stars, lightning in the clouds (the intro's own bolts) and searchlights; over it, the spotlight on the statue with its
// dust and rising embers. The graphics card draws it, in one canvas (stageGl.ts). In front of everything (the titles),
// sparks on a canvas of their own. Positions are in the game's native pixels (320 x 200 on the screen, as the menu draws
// the layers).
import { clamp01, lerp } from './motion';
import { StageGl, type Grade, type Rgb } from './stageGl';

interface LayerInfo {
  name: string;
  file: string;
  /** Native rectangle (x, y, w, h). */
  rect: [number, number, number, number];
  /** Parallax depth: 0 = infinitely far, 1 = the nearest layer. */
  depth: number;
  litOf?: string;
}

export interface StageLook {
  /** Native pixels the camera is raised (the near layers sink by lift x depth), moved right, and its zoom. */
  lift: number;
  pan: number;
  zoom: number;
  /** 0 = night, 1 = dawn. */
  dawn: number;
  /** The statue in the spotlight (0..1). */
  lit: number;
  /** A dark veil over the city (0..1). */
  veil: number;
  /** Camera shake (native pixels). */
  shake: number;
  /** Searchlights behind the city, the stars (0..1). */
  searchlights: number;
  stars: number;
}

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: number; g: number }
interface Bolt { x: number; y: number; size: number; life: number; flip: boolean }
interface Star { x: number; y: number; z: number; p: number }

const MANIFEST = 'hd/menu/layers.json';
/** The intro's lightning (its big strike: the other bolts end in a digit), drawn in the clouds. */
const BOLT = 'credits/title/strike.webp';
/**
 * Frames slower than this (ms, averaged over the show's first seconds: 25 a second, slower than any display) turn the
 * stage down to LIGHT_SCALE of its resolution (a quarter of the pixels), for a computer without a graphics card.
 */
const SLOW_FRAME_MS = 40;
const LIGHT_SCALE = 0.5;
/** Seconds of frames measured before deciding (the first ones load pictures). */
const MEASURE_FROM = 2, MEASURE_TO = 12;
/** The sparks' colors (around their white middles). */
const COLORS: Rgb[] = [[255, 255, 255], [255, 231, 176], [159, 233, 255], [255, 154, 216], [255, 216, 74]];
const STAR: Rgb = [226, 235, 255], WARM_STAR: Rgb = [255, 233, 192];
const SEARCHLIGHT: Rgb = [150, 190, 255], SPOTLIGHT: Rgb = [255, 244, 220], SPOT_POOL: Rgb = [255, 236, 200];
/** Where the spotlight hangs (off the screen, top left) and the statue's chest (native). */
const SPOT_SOURCE: [number, number] = [-150, -90];
const STATUE: [number, number] = [108, 96];

/** A spark's picture, for the canvas in front. */
function glow(color: Rgb): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.2, `rgb(${color.join(',')})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/** Moves sparks on; those still glowing. */
function fly(list: Spark[], dt: number): Spark[] {
  for (const p of list) {
    p.vy += p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  return list.filter((p) => p.life > 0);
}

/** A spark's size and strength as it burns down. */
function burning(p: Spark): [number, number] {
  const f = p.life / p.max;
  return [p.size * (0.5 + f * 0.5), Math.min(1, f * 1.6)];
}

/** The layers' colors at night and at dawn. */
function grade(name: string, dawn: number): Grade {
  if (name === 'sky') return [['sepia', dawn * 0.55], ['saturate', 1 + dawn * 1.6], ['hue-rotate', -dawn * 42], ['brightness', lerp(0.92, 1.28, dawn)]];
  if (name === 'crowd_back' || name === 'crowd_front') return [['brightness', lerp(1, 0.75, dawn)]];
  if (name === 'robot' || name === 'robot_lit') return [['brightness', lerp(1, 0.9, dawn)], ['sepia', dawn * 0.18]];
  return [['brightness', lerp(1, 0.86, dawn)], ['sepia', dawn * 0.28], ['saturate', lerp(1, 1.25, dawn)]];
}

export class Stage {
  /** The city's canvas. */
  readonly el = document.createElement('canvas');
  /** The sparks in front of everything (the titles), placed by the view. */
  readonly front = document.createElement('canvas');
  private readonly gl: StageGl | null;
  private readonly fctx: CanvasRenderingContext2D;
  private readonly glows = COLORS.map(glow);
  private layers: LayerInfo[] = [];
  private sparks: Spark[] = [];
  private embers: Spark[] = [];
  private emberCount = 0;
  private bolts: Bolt[] = [];
  /** The lightning's width by its height (native pixels). */
  private boltAspect = 1;
  private readonly stars: Star[] = [];
  private w = 1;
  private h = 1;
  /** Canvas pixels per CSS pixel; CSS pixels per native pixel, across and down. */
  private k = 1;
  private ux = 1;
  private uy = 1;
  private look: StageLook = { lift: 0, pan: 0, zoom: 1, dawn: 0, lit: 0, veil: 0, shake: 0, searchlights: 0, stars: 0 };
  private time = 0;
  /** The stage at a lower resolution: its frames came too slowly. */
  private light = false;
  /** Frame time (ms, averaged) and how long the show has been measured (s). */
  private frameMs = 0;
  private measured = 0;
  private lastFrame = 0;
  /** Whether the canvas in front holds anything (an empty one is hidden, not drawn again). */
  private frontDrawn = true;
  private disposed = false;

  constructor(private calm: boolean) {
    this.el.className = 'omfs';
    this.front.className = 'omfs-front';
    this.gl = StageGl.create(this.el);
    this.fctx = this.front.getContext('2d')!;
    for (let i = 0; i < 260; i++) this.stars.push({ x: Math.random() * 608 - 144, y: Math.random() * 120 - 6, z: Math.random(), p: Math.random() * 6.28 });
    if (this.gl) void this.load(this.gl);
    this.resize();
  }

  /** The pictures (without the city's, the stage is a night sky with its lights). */
  private async load(gl: StageGl): Promise<void> {
    const picture = async (name: string, url: string): Promise<[number, number]> => {
      const bitmap = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: 'premultiply' });
      const size: [number, number] = [bitmap.width, bitmap.height];
      if (!this.disposed) gl.load(name, bitmap);
      bitmap.close();
      return size;
    };
    const bolt = async () => {
      const [w, h] = await picture('bolt', BOLT);
      this.boltAspect = (w / 5) / (h / 6);
    };
    const city = async () => {
      const { layers } = (await (await fetch(MANIFEST)).json()) as { layers: LayerInfo[] };
      await Promise.all(layers.map((l) => picture(l.name, `hd/menu/${l.file}`)));
      this.layers = layers;
    };
    for (const failed of (await Promise.allSettled([city(), bolt()])).filter((r) => r.status === 'rejected')) {
      console.warn('The credits go on without a picture:', failed.reason);
    }
  }

  resize(): void {
    const W = window.innerWidth, H = window.innerHeight;
    this.k = Math.min(window.devicePixelRatio || 1, 1.5, 2560 / Math.max(1, W)) * (this.light ? LIGHT_SCALE : 1);
    this.gl?.resize(W, H, this.k);
    this.front.width = Math.max(1, Math.round(W * this.k));
    this.front.height = Math.max(1, Math.round(H * this.k));
    this.frontDrawn = true;
    this.w = W;
    this.h = H;
    // (the picture fills the screen: 200 native rows down, a little more for the camera's shake)
    this.uy = (H / 200) * 1.04;
    this.ux = this.uy / 1.2;
    if (320 * this.ux > W * 1.04) {
      this.ux = (W / 320) * 1.04;
      this.uy = this.ux * 1.2;
    }
  }

  /** How much larger a layer at `depth` shows with the camera as it is. */
  private zoomAt(depth: number): number {
    return 1 + (this.look.zoom - 1) * (0.35 + 0.65 * depth);
  }

  /** A native point of a layer at `depth` on the screen (CSS pixels), with the camera as it is. */
  toScreen(x: number, y: number, depth = 1): [number, number] {
    const z = this.zoomAt(depth);
    const cx = 160 + this.look.pan * depth, cy = 100 - this.look.lift * depth;
    return [this.w / 2 + (x - cx) * this.ux * z, this.h / 2 + (y - cy) * this.uy * z];
  }

  /** Sparks flying out of a point (CSS pixels). */
  burst(x: number, y: number, n: number, speed = 1): void {
    if (this.calm) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (80 + Math.random() * 360) * speed;
      const max = 0.6 + Math.random() * 0.9;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: max, max, size: 8 + Math.random() * 18,
        color: Math.floor(Math.random() * COLORS.length), g: 260 });
    }
  }

  /** Lightning in the clouds: the intro's strike at a native point of the sky (its tip), `size` its height. */
  lightning(x: number, y: number, size = 120): void {
    this.bolts.push({ x, y, size, life: 1, flip: Math.random() < 0.5 });
  }

  /** The stage at song time t, `dt` after the last (null: the fights cover it). */
  update(look: StageLook | null, t: number, dt: number, level: number): void {
    this.time = t;
    if (look) {
      this.look = look;
      this.measure();
      this.drawCity(dt, level);
    } else {
      this.embers = [];
      this.bolts = [];
      this.lastFrame = 0;
    }
    this.drawFront(dt);
  }

  /** Times the frames over the show's first seconds; too slow, and the stage goes down in resolution. */
  private measure(): void {
    const now = performance.now();
    const ms = this.lastFrame ? now - this.lastFrame : 0;
    this.lastFrame = now;
    // (a pause, a hidden window: not frames)
    if (this.light || ms <= 0 || ms > 250) return;
    this.measured += ms / 1000;
    if (this.measured < MEASURE_FROM) return;
    this.frameMs = this.frameMs ? this.frameMs * 0.95 + ms * 0.05 : ms;
    if (this.measured < MEASURE_TO) return;
    if (this.frameMs > SLOW_FRAME_MS) {
      this.light = true;
      this.resize();
    } else {
      // (fast enough: no more measuring)
      this.measured = -Infinity;
    }
  }

  private drawCity(dt: number, level: number): void {
    const { gl, look: L, time: t } = this;
    if (!gl) return;
    const jx = (Math.sin(t * 91) + Math.sin(t * 57)) * 0.5 * L.shake, jy = (Math.sin(t * 73) + Math.cos(t * 49)) * 0.5 * L.shake;
    const draw = (l: LayerInfo) => {
      const [x, y, w, h] = l.rect, z = this.zoomAt(l.depth);
      gl.picture(l.name, ...this.toScreen(x + jx * l.depth, y + jy * l.depth, l.depth), w * this.ux * z, h * this.uy * z, l.litOf ? L.lit : 1, grade(l.name, L.dawn));
    };
    gl.begin();
    // (the light behind the city goes over the sky: between it and the city; the dawn's glow stands on the city's skyline)
    for (const l of this.layers) if (l.name === 'sky') draw(l);
    this.lightsBehind(gl, dt);
    gl.dawn(this.toScreen(0, 118, 0.12)[1], clamp01(L.dawn * 1.2));
    for (const l of this.layers) if (l.name !== 'sky') draw(l);
    this.lightsOver(gl, dt, level);
    gl.finish(L.veil);
  }

  private lightsBehind(gl: StageGl, dt: number): void {
    const { look: L, time: t } = this;
    // Stars (at the sky's depth).
    if (L.stars > 0.01) {
      for (const s of this.stars) {
        const [x, y] = this.toScreen(s.x, s.y, 0.06);
        if (y < -4 || y > this.h) continue;
        gl.star(x, y, 1 + s.z * 2.6, s.z > 0.85 ? WARM_STAR : STAR, L.stars * (0.25 + 0.75 * s.z) * (0.55 + 0.45 * Math.sin(t * (1.3 + s.z * 2.7) + s.p)));
      }
    }
    // Searchlights behind the city, sweeping.
    if (L.searchlights > 0.01 && !this.calm) {
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + Math.sin(t * (0.21 + i * 0.07) + i * 2.1) * 0.55;
        const power = 0.2 * L.searchlights;
        gl.beam(...this.toScreen(20 + i * 130, 112, 0.14), a, this.h * 1.3, 0.05, SEARCHLIGHT, [[0, power], [0.5, power / 2], [1, 0]]);
      }
    }
    // Lightning in the clouds: the cloud lit around the bolt, the bolt.
    for (const b of this.bolts) b.life -= dt * 3.2;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    for (const b of this.bolts) {
      const [x, y] = this.toScreen(b.x, b.y, 0.05);
      const w = b.size * this.boltAspect * this.ux, h = b.size * this.uy;
      const f = b.life * (0.6 + 0.4 * Math.sin(b.life * 40));
      gl.pool(x, y - h * 0.5, h * 1.8, [[185, 215, 255], 0.5 * f], [[120, 160, 255], 0.18 * f], 0.35);
      gl.picture('bolt', b.flip ? x + w / 2 : x - w / 2, y - h, b.flip ? -w : w, h, f * 1.3);
    }
  }

  private lightsOver(gl: StageGl, dt: number, level: number): void {
    const { look: L, time: t } = this;
    // The spotlight on the statue: a cone of light from the top left, dust hanging in it.
    if (L.lit > 0.01) {
      const [sx, sy] = this.toScreen(...SPOT_SOURCE, 0.5);
      const [tx, ty] = this.toScreen(...STATUE, 0.5);
      const a = Math.atan2(ty - sy, tx - sx), len = Math.hypot(tx - sx, ty - sy) * 1.35;
      const spread = 0.11;
      gl.beam(sx, sy, a, len, spread, SPOTLIGHT, [[0, 0.03 * L.lit], [0.7, 0.16 * L.lit], [1, 0]]);
      gl.pool(tx, ty, this.uy * 70, [SPOT_POOL, 0.22 * L.lit], [SPOT_POOL, 0.11 * L.lit], 0.5);
      if (!this.calm) {
        for (let i = 0; i < 40; i++) {
          const u = ((i * 0.618 + t * 0.013 * (1 + (i % 5))) % 1), v = ((i * 0.37) % 1) * 2 - 1;
          const along = len * (0.35 + u * 0.6), aside = v * along * spread;
          gl.spark(sx + Math.cos(a) * along - Math.sin(a) * aside, sy + Math.sin(a) * along + Math.cos(a) * aside, 6, COLORS[1],
            0.35 * L.lit * (0.5 + 0.5 * Math.sin(t * 2 + i)));
        }
      }
    }
    // Embers rising from the crowd with the music.
    if (!this.calm && L.veil < 0.9) {
      this.emberCount += dt * (8 + level * 40);
      while (this.emberCount >= 1) {
        this.emberCount--;
        const max = 2.5 + Math.random() * 2.5;
        this.embers.push({ x: Math.random() * this.w, y: this.h * (0.8 + Math.random() * 0.25), vx: (Math.random() - 0.5) * 20,
          vy: -(20 + Math.random() * 70), life: max, max, size: 4 + Math.random() * 9, color: 1 + Math.floor(Math.random() * 4), g: -6 });
      }
    }
    this.embers = fly(this.embers, dt);
    for (const p of this.embers) {
      const [size, a] = burning(p);
      gl.spark(p.x, p.y, size, COLORS[p.color], a);
    }
  }

  /** The sparks in front: an empty canvas is cleared once and hidden (not drawn again, and not laid over the others). */
  private drawFront(dt: number): void {
    this.sparks = fly(this.sparks, dt);
    const busy = this.sparks.length > 0;
    if (!busy && !this.frontDrawn) return;
    const c = this.fctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.front.width, this.front.height);
    c.setTransform(this.k, 0, 0, this.k, 0, 0);
    c.globalCompositeOperation = 'lighter';
    for (const p of this.sparks) {
      const [s, a] = burning(p);
      c.globalAlpha = a;
      c.drawImage(this.glows[p.color], p.x - s / 2, p.y - s / 2, s, s);
    }
    this.front.style.visibility = busy ? '' : 'hidden';
    this.frontDrawn = busy;
  }

  dispose(): void {
    this.disposed = true;
    this.gl?.dispose();
  }
}
