// Small WebGL2 helpers.

/** KHR_parallel_shader_compile: whether the driver is done with a program (asking does not wait for it). */
const COMPLETION_STATUS_KHR = 0x91b1;

/**
 * A shader program. The constructor only hands it to the graphics driver, which compiles several at the same time;
 * asking for one's result waits for it, so programs made together are made first and checked afterwards (check(),
 * programsDone()).
 */
export class Program {
  readonly prog: WebGLProgram;
  private uniforms = new Map<string, WebGLUniformLocation | null>();
  private shaders: { sh: WebGLShader; name: string }[] = [];

  constructor(readonly gl: WebGL2RenderingContext, vs: string, fs: string, private readonly name: string) {
    const p = gl.createProgram()!;
    for (const [type, src, kind] of [[gl.VERTEX_SHADER, vs, 'vert'], [gl.FRAGMENT_SHADER, fs, 'frag']] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(p, sh);
      this.shaders.push({ sh, name: `${name}.${kind}` });
    }
    gl.linkProgram(p);
    this.prog = p;
  }

  /** Throws when the driver refused the program (waits for the driver if it is still at it). */
  check(): void {
    const gl = this.gl;
    for (const { sh, name } of this.shaders) {
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`Shader ${name} failed to compile:\n${gl.getShaderInfoLog(sh)}`);
    }
    if (!gl.getProgramParameter(this.prog, gl.LINK_STATUS)) {
      throw new Error(`Program ${this.name} failed to link:\n${gl.getProgramInfoLog(this.prog)}`);
    }
    for (const { sh } of this.shaders) gl.deleteShader(sh);
    this.shaders = [];
  }

  use(): void {
    this.gl.useProgram(this.prog);
  }

  loc(name: string): WebGLUniformLocation | null {
    if (!this.uniforms.has(name)) this.uniforms.set(name, this.gl.getUniformLocation(this.prog, name));
    return this.uniforms.get(name)!;
  }

  i(name: string, v: number): void {
    this.gl.uniform1i(this.loc(name), v);
  }
  u(name: string, v: number): void {
    this.gl.uniform1ui(this.loc(name), v);
  }
  f(name: string, v: number): void {
    this.gl.uniform1f(this.loc(name), v);
  }
  f2(name: string, a: number, b: number): void {
    this.gl.uniform2f(this.loc(name), a, b);
  }
  f4(name: string, a: number, b: number, c: number, d: number): void {
    this.gl.uniform4f(this.loc(name), a, b, c, d);
  }
}

/** Resolves once the driver is done with these programs, without holding up the page (at once where it cannot tell). */
export async function programsDone(gl: WebGL2RenderingContext, programs: Program[]): Promise<void> {
  if (!gl.getExtension('KHR_parallel_shader_compile')) return;
  for (const p of programs) {
    while (!gl.isContextLost() && !gl.getProgramParameter(p.prog, COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 8));
  }
}

export interface TexOpts {
  internalFormat: number;
  format: number;
  type: number;
  filter?: number;
  wrap?: number;
}

export function createTexture(gl: WebGL2RenderingContext, w: number, h: number, o: TexOpts, data: ArrayBufferView | null = null): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, o.internalFormat, w, h, 0, o.format, o.type, data);
  const filter = o.filter ?? gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, o.wrap ?? gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, o.wrap ?? gl.CLAMP_TO_EDGE);
  return t;
}

export class RenderTarget {
  fbo: WebGLFramebuffer;
  textures: WebGLTexture[];
  constructor(readonly gl: WebGL2RenderingContext, readonly w: number, readonly h: number, formats: TexOpts[]) {
    // (made in the middle of a pass, it leaves the pass's framebuffer and textures as they were: its own texture bound
    // on the active unit would replace one the pass reads, or make the pass read the target it draws into)
    const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    this.textures = formats.map((f, i) => {
      const t = createTexture(gl, w, h, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      return t;
    });
    gl.drawBuffers(formats.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Framebuffer incomplete: 0x${st.toString(16)}`);
    gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
    gl.bindTexture(gl.TEXTURE_2D, prevTex);
  }

  bind(): void {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.fbo);
    this.gl.viewport(0, 0, this.w, this.h);
  }

  dispose(): void {
    this.gl.deleteFramebuffer(this.fbo);
    for (const t of this.textures) this.gl.deleteTexture(t);
  }
}

/** Fullscreen triangle vertex shader producing `uv` in [0,1]. */
export const FULLSCREEN_VS = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
