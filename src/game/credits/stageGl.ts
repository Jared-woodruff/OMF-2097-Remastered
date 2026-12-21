// The credits' stage (stage.ts) drawn by the graphics card, in one canvas, as the main menu draws the same city
// (video/stage/parallax.ts). It was layers of the page before: eight pictures up to 3040 pixels wide with CSS filters,
// full-screen gradients with blend modes and two full-screen 2D canvases, put together anew every frame: much work for a
// web view that does it on the processor, and on Linux, where the web view leaves the blend modes out, a blue haze in
// place of the dark (seen in issue #38's recording). The colors are worked out as CSS's filters, gradients and blend
// modes are defined, so that the picture is still that one. Positions and sizes are in CSS pixels.
import { Program } from '../../video/gl/glutil';

export type Rgb = [number, number, number];
/** CSS color filters, in the order they apply (hue-rotate in degrees). */
export type Grade = ['brightness' | 'sepia' | 'saturate' | 'hue-rotate', number][];

/** A CSS color filter as its matrix (rows: red, green, blue out), as the Filter Effects specification has it. */
export function gradeMatrix([name, v]: Grade[number]): number[] {
  if (name === 'brightness') return [v, 0, 0, 0, v, 0, 0, 0, v];
  if (name === 'sepia') {
    const i = 1 - Math.min(1, v);
    return [
      0.393 + 0.607 * i, 0.769 - 0.769 * i, 0.189 - 0.189 * i,
      0.349 - 0.349 * i, 0.686 + 0.314 * i, 0.168 - 0.168 * i,
      0.272 - 0.272 * i, 0.534 - 0.534 * i, 0.131 + 0.869 * i,
    ];
  }
  if (name === 'saturate') {
    return [
      0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v,
      0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v,
      0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v,
    ];
  }
  const c = Math.cos((v * Math.PI) / 180), s = Math.sin((v * Math.PI) / 180);
  return [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
}

/** Filters a picture can go through, one after the other. */
const MAX_GRADES = 4;
/** The night behind the pictures (#03050f). */
const NIGHT: Rgb = [3, 5, 15];
/** Stars and sparks drawn at once, and the numbers of each: x, y, w, h; red, green, blue, strength; star or spark. */
const MAX_POINTS = 512;
const POINT_FLOATS = 9;

/** A rectangle in canvas pixels (from the top), its corners by vertex number. */
const RECT_VS = `#version 300 es
precision highp float;
uniform vec4 u_rect;
uniform vec2 u_size;
out vec2 v_uv;
out vec2 v_px;
void main() {
  v_uv = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  v_px = u_rect.xy + v_uv * u_rect.zw;
  gl_Position = vec4(v_px.x / u_size.x * 2.0 - 1.0, 1.0 - v_px.y / u_size.y * 2.0, 0.0, 1.0);
}`;

/** A picture (premultiplied), its colors graded: each filter's result is clamped, as CSS's are. */
const PICTURE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
uniform mat3 u_grade[${MAX_GRADES}];
uniform int u_grades;
uniform float u_opacity;
out vec4 o_color;
void main() {
  // (a little sharper than its size asks for: the layers show at about their own resolution)
  vec4 t = texture(u_tex, v_uv, -0.5);
  if (t.a <= 0.0) { o_color = vec4(0.0); return; }
  vec3 c = t.rgb / t.a;
  // (the color on the left: the matrices come row by row, which GL takes for columns)
  for (int i = 0; i < u_grades; i++) c = clamp(c * u_grade[i], 0.0, 1.0);
  o_color = vec4(c * t.a, t.a) * u_opacity;
}`;

const POINT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 a_rect;
layout(location = 1) in vec4 a_color;
layout(location = 2) in float a_spark;
uniform vec2 u_size;
out vec2 v_uv;
out vec2 v_px;
flat out vec4 v_rect;
flat out vec4 v_color;
flat out float v_spark;
void main() {
  v_uv = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  // (a star's square a pixel larger all round: its edges cover parts of their pixels)
  float grow = 1.0 - a_spark;
  v_px = a_rect.xy - grow + v_uv * (a_rect.zw + 2.0 * grow);
  v_rect = vec4(a_rect.xy, a_rect.xy + a_rect.zw);
  v_color = a_color;
  v_spark = a_spark;
  gl_Position = vec4(v_px.x / u_size.x * 2.0 - 1.0, 1.0 - v_px.y / u_size.y * 2.0, 0.0, 1.0);
}`;

/** A star (a small square), or a spark: white in its middle, its color around that, fading out. */
const POINT_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
in vec2 v_px;
flat in vec4 v_rect;
flat in vec4 v_color;
flat in float v_spark;
out vec4 o_color;
void main() {
  if (v_spark > 0.5) {
    float d = length(v_uv * 2.0 - 1.0);
    vec3 c = mix(vec3(1.0), v_color.rgb, clamp(d / 0.2, 0.0, 1.0));
    float a = clamp((1.0 - d) / 0.8, 0.0, 1.0);
    o_color = vec4(c * a * a, a) * v_color.a;
  } else {
    vec2 cover = clamp(min(v_px + 0.5, v_rect.zw) - max(v_px - 0.5, v_rect.xy), 0.0, 1.0);
    o_color = vec4(v_color.rgb, 1.0) * v_color.a * cover.x * cover.y;
  }
}`;

/** A beam of light: its strength along it (u_stops: where, how strong), its edges soft over a pixel. */
const BEAM_FS = `#version 300 es
precision highp float;
in vec2 v_px;
uniform vec2 u_from;
uniform vec2 u_dir;
uniform float u_len;
uniform float u_spread;
uniform vec3 u_color;
uniform vec2 u_stops[3];
out vec4 o_color;
void main() {
  vec2 d = v_px - u_from;
  float along = dot(d, u_dir);
  float aside = abs(d.x * u_dir.y - d.y * u_dir.x);
  float inside = min(along * sin(u_spread) - aside * cos(u_spread), u_len * cos(u_spread) - along);
  float t = along / u_len;
  float a = mix(u_stops[0].y, u_stops[1].y, clamp((t - u_stops[0].x) / (u_stops[1].x - u_stops[0].x), 0.0, 1.0));
  a = mix(a, u_stops[2].y, clamp((t - u_stops[1].x) / (u_stops[2].x - u_stops[1].x), 0.0, 1.0));
  a *= clamp(inside + 0.5, 0.0, 1.0);
  o_color = vec4(u_color * a, a);
}`;

/** A round light, from its middle out over u_mid to nothing. */
const POOL_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform vec4 u_inner;
uniform vec4 u_outer;
uniform float u_mid;
out vec4 o_color;
void main() {
  float t = length(v_uv * 2.0 - 1.0);
  vec4 c = mix(u_inner, u_outer, clamp(t / u_mid, 0.0, 1.0));
  c.a *= 1.0 - clamp((t - u_mid) / (1.0 - u_mid), 0.0, 1.0);
  o_color = vec4(c.rgb * c.a, c.a);
}`;

/** The dawn's glow, rising from the skyline (u_base, canvas pixels from the top) over a screen's height. */
const DAWN_FS = `#version 300 es
precision highp float;
in vec2 v_px;
uniform vec2 u_size;
uniform float u_base;
uniform float u_opacity;
out vec4 o_color;
void main() {
  float t = (u_base - v_px.y) / u_size.y;
  if (t < 0.0) { o_color = vec4(0.0); return; }
  vec4 a = vec4(vec3(255.0, 150.0, 80.0) / 255.0 * 0.85, 0.85), b = vec4(vec3(255.0, 95.0, 120.0) / 255.0 * 0.55, 0.55);
  vec4 c = vec4(vec3(190.0, 80.0, 190.0) / 255.0 * 0.22, 0.22);
  vec4 g = mix(a, b, clamp(t / 0.16, 0.0, 1.0));
  g = mix(g, c, clamp((t - 0.16) / 0.2, 0.0, 1.0));
  o_color = mix(g, vec4(0.0), clamp((t - 0.36) / 0.26, 0.0, 1.0)) * u_opacity;
}`;

/** What the finished picture is darkened by: the veil (dark blue, darker outwards) and the corners. */
const SHADE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform float u_veil;
out vec4 o_color;
void main() {
  // (ellipses through the farthest corner, as CSS's radial gradients are)
  float v = length((v_uv - vec2(0.5, 0.4)) / (vec2(0.5, 0.6) * sqrt(2.0)));
  vec3 veil = mix(vec3(26.0, 35.0, 80.0), vec3(10.0, 15.0, 40.0), clamp(v / 0.45, 0.0, 1.0)) / 255.0;
  veil = mix(veil, vec3(2.0, 3.0, 8.0) / 255.0, clamp((v - 0.45) / 0.55, 0.0, 1.0));
  float e = length((v_uv - vec2(0.5, 0.45)) / (vec2(0.5, 0.55) * sqrt(2.0)));
  o_color = vec4(mix(vec3(1.0), veil, u_veil) * (1.0 - 0.6 * clamp((e - 0.55) / 0.45, 0.0, 1.0)), 1.0);
}`;

export class StageGl {
  private readonly pictureProg: Program;
  private readonly pointProg: Program;
  private readonly beamProg: Program;
  private readonly poolProg: Program;
  private readonly dawnProg: Program;
  private readonly shadeProg: Program;
  private readonly rectVao: WebGLVertexArrayObject;
  private readonly pointVao: WebGLVertexArrayObject;
  private readonly pointBuffer: WebGLBuffer;
  private readonly points = new Float32Array(MAX_POINTS * POINT_FLOATS);
  private pointCount = 0;
  private readonly grades = new Float32Array(9 * MAX_GRADES);
  private readonly pictures = new Map<string, WebGLTexture>();
  /** Canvas pixels per CSS pixel. */
  private k = 1;

  private constructor(private readonly canvas: HTMLCanvasElement, private readonly gl: WebGL2RenderingContext) {
    this.pictureProg = new Program(gl, RECT_VS, PICTURE_FS, 'creditsPicture');
    this.pointProg = new Program(gl, POINT_VS, POINT_FS, 'creditsPoints');
    this.beamProg = new Program(gl, RECT_VS, BEAM_FS, 'creditsBeam');
    this.poolProg = new Program(gl, RECT_VS, POOL_FS, 'creditsPool');
    this.dawnProg = new Program(gl, RECT_VS, DAWN_FS, 'creditsDawn');
    this.shadeProg = new Program(gl, RECT_VS, SHADE_FS, 'creditsShade');
    for (const p of [this.pictureProg, this.pointProg, this.beamProg, this.poolProg, this.dawnProg, this.shadeProg]) p.check();
    this.rectVao = gl.createVertexArray()!;
    this.pointVao = gl.createVertexArray()!;
    this.pointBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.points.byteLength, gl.DYNAMIC_DRAW);
    for (const [location, size, from] of [[0, 4, 0], [1, 4, 4], [2, 1, 8]]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, POINT_FLOATS * 4, from * 4);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(this.rectVao);
    gl.enable(gl.BLEND);
    gl.clearColor(NIGHT[0] / 255, NIGHT[1] / 255, NIGHT[2] / 255, 1);
  }

  /** What draws the stage on a canvas; null without WebGL2 (the canvas stays empty). */
  static create(canvas: HTMLCanvasElement): StageGl | null {
    try {
      const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      return gl ? new StageGl(canvas, gl) : null;
    } catch (e) {
      console.warn('The credits go on without their city:', e);
      return null;
    }
  }

  /** The window's size, and canvas pixels per CSS pixel. */
  resize(w: number, h: number, k: number): void {
    this.k = k;
    this.canvas.width = Math.max(1, Math.round(w * k));
    this.canvas.height = Math.max(1, Math.round(h * k));
  }

  /** Puts a picture (premultiplied) on the graphics card, as `name`, with its smaller versions. */
  load(name: string, bitmap: ImageBitmap): void {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.pictures.set(name, t);
  }

  /** A new frame: the night. */
  begin(): void {
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  /** Makes a program the one to draw with, over what is there (or with another blending). */
  private use(p: Program, from = this.gl.ONE as number, to = this.gl.ONE_MINUS_SRC_ALPHA as number): Program {
    this.flush();
    this.gl.blendFunc(from, to);
    p.use();
    p.f2('u_size', this.canvas.width, this.canvas.height);
    return p;
  }

  /** Draws a rectangle with the program in use. */
  private rect(p: Program, x: number, y: number, w: number, h: number): void {
    p.f4('u_rect', x * this.k, y * this.k, w * this.k, h * this.k);
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  private everywhere(p: Program): void {
    this.rect(p, 0, 0, this.canvas.width / this.k, this.canvas.height / this.k);
  }

  /** A picture (nothing while it is not loaded); a negative width mirrors it. */
  picture(name: string, x: number, y: number, w: number, h: number, opacity = 1, grade: Grade = []): void {
    const t = this.pictures.get(name);
    if (!t || opacity <= 0) return;
    const p = this.use(this.pictureProg);
    this.gl.bindTexture(this.gl.TEXTURE_2D, t);
    grade.forEach((g, i) => this.grades.set(gradeMatrix(g), i * 9));
    if (grade.length) this.gl.uniformMatrix3fv(p.loc('u_grade[0]'), false, this.grades);
    p.i('u_grades', grade.length);
    p.f('u_opacity', Math.min(1, opacity));
    this.rect(p, x, y, w, h);
  }

  private point(x: number, y: number, size: number, c: Rgb, a: number, spark: number): void {
    if (a <= 0) return;
    if (this.pointCount === MAX_POINTS) this.flush();
    const { points: d, k } = this;
    let i = this.pointCount++ * POINT_FLOATS;
    d[i++] = (x - size / 2) * k;
    d[i++] = (y - size / 2) * k;
    d[i++] = size * k;
    d[i++] = size * k;
    for (const v of c) d[i++] = v / 255;
    d[i++] = Math.min(1, a);
    d[i] = spark;
  }

  /** A star with its middle at (x, y). */
  star(x: number, y: number, size: number, color: Rgb, a: number): void {
    this.point(x, y, size, color, a, 0);
  }

  /** A spark with its middle at (x, y). */
  spark(x: number, y: number, size: number, color: Rgb, a: number): void {
    this.point(x, y, size, color, a, 1);
  }

  /** Draws the stars and sparks gathered so far (what is drawn next goes over them). */
  private flush(): void {
    const n = this.pointCount;
    if (!n) return;
    this.pointCount = 0;
    const gl = this.gl;
    this.use(this.pointProg);
    gl.bindVertexArray(this.pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.points, 0, n * POINT_FLOATS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(this.rectVao);
  }

  /** A beam from (x, y) towards `angle`, `len` long, opening `spread` to each side; its strength at three places along it. */
  beam(x: number, y: number, angle: number, len: number, spread: number, color: Rgb, stops: [[number, number], [number, number], [number, number]]): void {
    const p = this.use(this.beamProg), k = this.k;
    p.f2('u_from', x * k, y * k);
    p.f2('u_dir', Math.cos(angle), Math.sin(angle));
    p.f('u_len', len * k);
    p.f('u_spread', spread);
    this.gl.uniform3f(p.loc('u_color'), color[0] / 255, color[1] / 255, color[2] / 255);
    this.gl.uniform2fv(p.loc('u_stops[0]'), stops.flat());
    const xs = [x, x + Math.cos(angle - spread) * len, x + Math.cos(angle + spread) * len];
    const ys = [y, y + Math.sin(angle - spread) * len, y + Math.sin(angle + spread) * len];
    const x0 = Math.min(...xs) - 1, y0 = Math.min(...ys) - 1;
    this.rect(p, x0, y0, Math.max(...xs) + 1 - x0, Math.max(...ys) + 1 - y0);
  }

  /** A round light around (x, y): its color and strength in the middle, those at `mid` of its radius, then to nothing. */
  pool(x: number, y: number, r: number, inner: [Rgb, number], outer: [Rgb, number], mid: number): void {
    const p = this.use(this.poolProg);
    p.f4('u_inner', inner[0][0] / 255, inner[0][1] / 255, inner[0][2] / 255, inner[1]);
    p.f4('u_outer', outer[0][0] / 255, outer[0][1] / 255, outer[0][2] / 255, outer[1]);
    p.f('u_mid', mid);
    this.rect(p, x - r, y - r, r * 2, r * 2);
  }

  /** The dawn's glow over what is there, up from the skyline (CSS pixels from the top). */
  dawn(skyline: number, opacity: number): void {
    if (opacity <= 0) return;
    // (the screen blend mode)
    const p = this.use(this.dawnProg, this.gl.ONE_MINUS_DST_COLOR, this.gl.ONE);
    p.f('u_base', skyline * this.k);
    p.f('u_opacity', opacity);
    this.everywhere(p);
  }

  /** The frame's end: the veil over it (0..1), and its corners darkened. */
  finish(veil: number): void {
    // (the multiply blend mode)
    const p = this.use(this.shadeProg, this.gl.ZERO, this.gl.SRC_COLOR);
    p.f('u_veil', Math.min(1, veil));
    this.everywhere(p);
  }

  /** Lets the graphics card have its memory back now, not whenever the page is tidied up. */
  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
