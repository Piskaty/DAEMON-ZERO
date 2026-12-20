type GL = WebGL2RenderingContext;
const contexts = new WeakMap<GL, GLStateCache>();

export function glState(gl: GL) {
  let state = contexts.get(gl);
  if (!state) contexts.set(gl, state = new GLStateCache(gl));
  return state;
}

// All users of a context (including resource creation and resize) go through
// the same cache. Unknown bindings differ from an explicit null binding.
export class GLStateCache {
  private program?: WebGLProgram | null;
  private vao?: WebGLVertexArrayObject | null;
  private framebuffer?: WebGLFramebuffer | null;
  private array?: WebGLBuffer | null;
  private uniform?: WebGLBuffer | null;
  private elements?: WebGLBuffer | null;
  private unit = 0;
  private tex2D = new Array<WebGLTexture | null>(16);
  private tex3D = new Array<WebGLTexture | null>(16);
  private layers = new Array<WebGLTexture | null>(16);
  private view = new Int32Array(4).fill(-1);
  private clip = new Int32Array(4).fill(-1);
  private color = new Float64Array(4).fill(NaN);
  private flags = new Map<number, boolean>();
  private writeDepth?: boolean;
  private depth = -1;
  private face = -1;
  private src = -1;
  private dst = -1;
  private equation = -1;
  private draws = 0;

  constructor(private gl: GL) {}

  beginFrame() { this.draws = 0; }
  get drawCount() { return this.draws; }
  endFrame() { return this.draws; }

  useProgram(program: WebGLProgram | null) {
    if (program !== this.program) this.gl.useProgram(this.program = program);
  }
  bindVertexArray(vao: WebGLVertexArrayObject | null) {
    if (vao === this.vao) return;
    this.gl.bindVertexArray(this.vao = vao);
    // ELEMENT_ARRAY_BUFFER is stored in the VAO, ARRAY_BUFFER is global.
    this.elements = undefined;
  }
  bindFramebuffer(target: number, fb: WebGLFramebuffer | null) {
    if (target !== this.gl.FRAMEBUFFER) {
      this.framebuffer = undefined;
      this.gl.bindFramebuffer(target, fb);
    } else if (this.framebuffer !== fb) this.gl.bindFramebuffer(target, this.framebuffer = fb);
  }
  bindBuffer(target: number, buffer: WebGLBuffer | null) {
    const gl = this.gl;
    if (target === gl.ARRAY_BUFFER) {
      if (this.array === buffer) return;
      this.array = buffer;
    } else if (target === gl.ELEMENT_ARRAY_BUFFER) {
      if (this.elements === buffer) return;
      this.elements = buffer;
    } else if (target === gl.UNIFORM_BUFFER) {
      if (this.uniform === buffer) return;
      this.uniform = buffer;
    }
    gl.bindBuffer(target, buffer);
  }
  activeTexture(slot: number) {
    const unit = slot - this.gl.TEXTURE0;
    if (unit === this.unit) return;
    this.unit = unit;
    this.gl.activeTexture(slot);
  }
  bindTexture(target: number, tex: WebGLTexture | null) {
    const gl = this.gl;
    const cache = target === gl.TEXTURE_2D ? this.tex2D : target === gl.TEXTURE_3D ? this.tex3D :
      target === gl.TEXTURE_2D_ARRAY ? this.layers : undefined;
    if (cache) {
      if (cache[this.unit] === tex) return;
      cache[this.unit] = tex;
    }
    gl.bindTexture(target, tex);
  }
  // Sampling does not require changing the active upload unit on a cache hit.
  sample(unit: number, tex: WebGLTexture) {
    if (this.tex2D[unit] === tex) return;
    this.activeTexture(this.gl.TEXTURE0 + unit);
    this.bindTexture(this.gl.TEXTURE_2D, tex);
  }
  viewport(x: number, y: number, w: number, h: number) {
    if (changed(this.view, x, y, w, h)) this.gl.viewport(x, y, w, h);
  }
  scissor(x: number, y: number, w: number, h: number) {
    if (changed(this.clip, x, y, w, h)) this.gl.scissor(x, y, w, h);
  }
  clearColor(r: number, g: number, b: number, a: number) {
    if (changed(this.color, r, g, b, a)) this.gl.clearColor(r, g, b, a);
  }
  enable(cap: number) {
    if (this.flags.get(cap) === true) return;
    this.flags.set(cap, true);
    this.gl.enable(cap);
  }
  disable(cap: number) {
    if (this.flags.get(cap) === false) return;
    this.flags.set(cap, false);
    this.gl.disable(cap);
  }
  depthMask(write: boolean) {
    if (this.writeDepth !== write) this.gl.depthMask(this.writeDepth = write);
  }
  depthFunc(func: number) {
    if (this.depth !== func) this.gl.depthFunc(this.depth = func);
  }
  frontFace(mode: number) {
    if (this.face !== mode) this.gl.frontFace(this.face = mode);
  }
  blendFunc(src: number, dst: number) {
    if (src !== this.src || dst !== this.dst) this.gl.blendFunc(this.src = src, this.dst = dst);
  }
  blendEquation(mode: number) {
    if (this.equation !== mode) this.gl.blendEquation(this.equation = mode);
  }
  drawArrays(mode: number, first: number, count: number) {
    this.draws++;
    this.gl.drawArrays(mode, first, count);
  }
  drawElements(mode: number, count: number, type: number, offset: number) {
    this.draws++;
    this.gl.drawElements(mode, count, type, offset);
  }
  drawArraysInstanced(mode: number, first: number, count: number, instances: number) {
    this.draws++;
    this.gl.drawArraysInstanced(mode, first, count, instances);
  }
  drawElementsInstanced(mode: number, count: number, type: number, offset: number, instances: number) {
    this.draws++;
    this.gl.drawElementsInstanced(mode, count, type, offset, instances);
  }
}

function changed(v: Int32Array | Float64Array, a: number, b: number, c: number, d: number) {
  if (v[0] === a && v[1] === b && v[2] === c && v[3] === d) return false;
  v[0] = a;
  v[1] = b;
  v[2] = c;
  v[3] = d;
  return true;
}
