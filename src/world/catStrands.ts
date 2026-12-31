import type { GLStateCache } from '../render/glState';
import type { SceneData } from './build';
import { whiskerGuides } from './catFace';
import { strandThreshold } from './catWhisker';
import { guideStride, ShedCoat } from './catShed';
import { catBed } from './catRig';
import { Fx, M } from './mesh';
import type { Vec } from './space';

// A triangular guard clump has two distinct roots and one shared tip.
// Read the single-winding stream before the opaque batches duplicate its
// back face. The worker never transfers the children of these guides.
export { guideStride };
export function strandGuides({ vertices, indices, interior }: Pick<SceneData, 'vertices' | 'indices' | 'interior'>) {
  const b = new Uint8Array(vertices), f = new Float32Array(vertices);
  let count = 0;
  const guide = (i: number) => {
    if (indices[i + 2] !== indices[i + 5]) return false;
    const k = indices[i]! * 28;
    const fx = b[k + 27]!;
    if (b[k + 15] !== M.Fur || b[k + 26]! >= 250) return false;
    return fx === Fx.CatEye ? b[k + 25]! > 232 : fx >= Fx.CatBody && fx <= Fx.CatEar;
  };
  for (let i = 0; i < interior; i += 6) if (guide(i)) count++;
  const whiskers = count ? whiskerGuides() : [];
  const data = new ArrayBuffer((count + whiskers.length) * guideStride);
  const bytes = new Uint8Array(data), positions = new Float32Array(data), coords = new Uint16Array(data);
  let start = 0;
  for (let i = 0; i < interior; i += 6) {
    if (!guide(i)) continue;
    const left = indices[i]! * 7, right = indices[i + 1]! * 7, tip = indices[i + 2]! * 7;
    const at = start / 4;
    for (let k = 0; k < 3; k++) {
      const centre = .5 * (f[left + k]! + f[right + k]!);
      positions[at + k] = centre;
      positions[at + 3 + k] = f[tip + k]! - centre;
      bytes[start + 24 + k] = b[left * 4 + 12 + k]!;
      bytes[start + 28 + k] = b[left * 4 + 24 + k]!;
    }
    bytes[start + 31] = b[left * 4 + 27]!;
    for (let k = 0; k < 2; k++) {
      const c = .5 * (f[left + 4 + k]! + f[right + 4 + k]!);
      coords[start / 2 + 16 + k] = Math.round(Math.max(0, Math.min(1, c)) * 65535);
    }
    start += guideStride;
  }
  // The whiskers share the same draw. Use the spare bytes in the
  // normal and tint for their radii in two and one micrometre steps.
  for (const { p, delta, r, end, pigment, u, v } of whiskers) {
    positions.set(p, start / 4);
    positions.set(delta, start / 4 + 3);
    bytes[start + 24] = Math.min(127, Math.round(end * 500000));
    bytes[start + 28] = Math.min(255, Math.round(r * 1e6));
    bytes[start + 29] = 255;
    bytes[start + 30] = pigment;
    bytes[start + 31] = Fx.CatFace;
    coords[start / 2 + 16] = Math.round(u * 65535);
    coords[start / 2 + 17] = Math.round(v * 65535);
    start += guideStride;
  }
  return data;
}

const strands = 8;

// Fade extra fibres in with projected size. This also covers a zoomed
// view through the instant camera, where distance alone would lose hair.
export function strandLevel(eye: Vec, focalPixels: number, full: boolean) {
  const d = Math.hypot(eye[0] - catBed[0], eye[1] - catBed[1] - .095, eye[2] - catBed[2]);
  const level = (focalPixels / Math.max(.105, d) - strandThreshold) / 241;
  return Math.max(0, Math.min(strands, full ? level : Math.min(2, level * .4)));
}

export class StrandLayer {
  private shed = new ShedCoat();
  private roots = this.g.createBuffer()!;
  private children = this.g.createBuffer()!;
  private vao = this.g.createVertexArray()!;
  private level = this.g.getUniformLocation(this.program, 'groomLevel');
  readonly count: number;

  constructor(private g: WebGL2RenderingContext, private state: GLStateCache, private program: WebGLProgram, mesh: SceneData) {
    const data = strandGuides(mesh);
    this.count = data.byteLength / guideStride;
    state.bindVertexArray(this.vao);
    state.bindBuffer(g.ARRAY_BUFFER, this.roots);
    g.bufferData(g.ARRAY_BUFFER, data.byteLength + this.shed.bytes.byteLength, g.STATIC_DRAW);
    g.bufferSubData(g.ARRAY_BUFFER, 0, data);
    g.bufferSubData(g.ARRAY_BUFFER, data.byteLength, this.shed.bytes);
    const attr = (location: number, size: number, kind: number, offset: number, normalize = false) => {
      g.enableVertexAttribArray(location);
      g.vertexAttribPointer(location, size, kind, normalize, guideStride, offset);
      g.vertexAttribDivisor(location, 1);
    };
    attr(1, 3, g.FLOAT, 0);
    attr(2, 3, g.FLOAT, 12);
    attr(3, 3, g.BYTE, 24, true);
    attr(4, 4, g.UNSIGNED_BYTE, 28);
    attr(5, 2, g.UNSIGNED_SHORT, 32, true);
    state.bindBuffer(g.ARRAY_BUFFER, this.children);
    const corners = new Float32Array(strands * 9);
    for (let i = 0; i < strands; i++) corners.set([-1, 0, i, 1, 0, i, 0, 1, i], 9 * i);
    g.bufferData(g.ARRAY_BUFFER, corners, g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 3, g.FLOAT, false, 12, 0);
    state.bindVertexArray(null);
  }

  release(time: number, data: Float32Array, stroke: boolean, wash: boolean, calm: boolean) {
    const changed = this.shed.release(time, data, stroke, wash, calm);
    if (!changed) return;
    this.state.bindBuffer(this.g.ARRAY_BUFFER, this.roots);
    this.g.bufferSubData(this.g.ARRAY_BUFFER, this.count * guideStride + changed.byteOffset, changed);
  }

  draw(level: number) {
    const { state, g } = this;
    state.useProgram(this.program);
    state.bindVertexArray(this.vao);
    g.uniform1f(this.level, level);
    state.drawArraysInstanced(g.TRIANGLES, 0, 3 * Math.max(2, Math.ceil(level)), this.count + this.shed.count);
    state.bindVertexArray(null);
  }

  dispose() {
    this.g.deleteVertexArray(this.vao);
    this.g.deleteBuffer(this.roots);
    this.g.deleteBuffer(this.children);
  }
}
