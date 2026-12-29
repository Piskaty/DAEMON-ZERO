import { glState } from '../render/glState';
import type { Vec } from './space';

export const probeCenter: Vec = [0, 1.44, -.29];
export const probeMin: Vec = [-4, 0, -3.012];
export const probeMax: Vec = [4, 3, 3];
// OpenGL cube addressing. Columns match the secondary cameras in frameHeader.
// In particular, increasing t points down on the four vertical faces.
function camera(forward: Vec, right: Vec, up: Vec) {
  return new Float32Array([...probeCenter, 1, ...forward, 0, ...right, 0, ...up, 0]);
}
export const cubeViews = [
  camera([1, 0, 0], [0, 0, -1], [0, -1, 0]),
  camera([-1, 0, 0], [0, 0, 1], [0, -1, 0]),
  camera([0, 1, 0], [1, 0, 0], [0, 0, 1]),
  camera([0, -1, 0], [1, 0, 0], [0, 0, -1]),
  camera([0, 0, 1], [1, 0, 0], [0, -1, 0]),
  camera([0, 0, -1], [-1, 0, 0], [0, -1, 0]),
];

// Capture into an inactive cube. Publish all six faces atomically so a
// moving blind or a lamp switch never opens a seam between two exposures.
const order = [5, 0, 1, 4, 2, 3];
export class ProbeSchedule {
  private key = -1;
  private next = 0;
  private active = false;
  get complete() { return this.next === order.length; }
  get nextDraws() { return this.active && !this.complete ? faceDraws(order[this.next]!) : 0; }

  update(room: number, task: number, blinds: number, power: number, dawn: number, flash: number) {
    // Smooth switches produce intermediate levels. Coalesce them, prioritizing
    // the most recent state. Direct lightning is evaluated even between bakes.
    const level = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 8);
    const key = level(room) | level(task) << 4 | level(blinds) << 8 |
      power << 12 | level(dawn) << 20 | level(flash) << 24;
    if (key !== this.key) {
      this.key = key;
      this.next = 0;
      this.active = true;
    }
  }

  take(budget: number) {
    if (!this.active || this.complete) return -1;
    const face = order[this.next]!;
    if (budget < faceDraws(face)) return -1;
    this.next++;
    return face;
  }
}

// Only +/-X and -Z intersect a window from the probe position.
export function faceDraws(face: number) { return face < 2 || face === 5 ? 2 : 1; }

const size = 128;
export class RoomProbe {
  private state = glState(this.g);
  private framebuffer = this.g.createFramebuffer()!;
  private depth = this.g.createRenderbuffer()!;
  private cubes = [this.g.createTexture()!, this.g.createTexture()!];
  private writing = 1;
  readonly schedule = new ProbeSchedule();

  constructor(private g: WebGL2RenderingContext) {
    const { state } = this;
    state.bindFramebuffer(g.FRAMEBUFFER, this.framebuffer);
    g.bindRenderbuffer(g.RENDERBUFFER, this.depth);
    g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, size, size);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, this.depth);
    g.bindRenderbuffer(g.RENDERBUFFER, null);
    state.activeTexture(g.TEXTURE5);
    for (const texture of this.cubes) {
      g.bindTexture(g.TEXTURE_CUBE_MAP, texture);
      g.texStorage2D(g.TEXTURE_CUBE_MAP, 4, g.RGBA8, size, size);
      g.texParameteri(g.TEXTURE_CUBE_MAP, g.TEXTURE_MAX_LEVEL, 3);
      g.texParameteri(g.TEXTURE_CUBE_MAP, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
      for (const wrap of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R])
        g.texParameteri(g.TEXTURE_CUBE_MAP, wrap, g.CLAMP_TO_EDGE);
    }
    this.attach(0);
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE)
      throw Error('Room probe framebuffer incomplete');
    g.bindTexture(g.TEXTURE_CUBE_MAP, this.cubes[0]!);
    state.bindFramebuffer(g.FRAMEBUFFER, null);
    state.activeTexture(g.TEXTURE0);
  }

  private attach(face: number) {
    const { g } = this;
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0,
      g.TEXTURE_CUBE_MAP_POSITIVE_X + face, this.cubes[this.writing]!, 0);
  }

  capture(budget: number, draw: (face: number, camera: Float32Array) => void) {
    const { g, state, schedule } = this;
    for (let face = schedule.take(budget); face >= 0; face = schedule.take(budget)) {
      state.bindFramebuffer(g.FRAMEBUFFER, this.framebuffer);
      state.viewport(0, 0, size, size);
      this.attach(face);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      draw(face, cubeViews[face]!);
      budget -= faceDraws(face);
      if (!schedule.complete) continue;
      state.activeTexture(g.TEXTURE5);
      g.bindTexture(g.TEXTURE_CUBE_MAP, this.cubes[this.writing]!);
      // Three normalized low-pass reductions, on publication only.
      g.generateMipmap(g.TEXTURE_CUBE_MAP);
      this.writing ^= 1;
    }
  }

  dispose() {
    this.g.deleteFramebuffer(this.framebuffer);
    this.g.deleteRenderbuffer(this.depth);
    for (const cube of this.cubes) this.g.deleteTexture(cube);
  }
}

export const probeLighting = `
uniform samplerCube roomImage;
vec3 boxProject(vec3 p,vec3 ray){
 const vec3 lo=vec3(${probeMin.join(',')});
 const vec3 hi=vec3(${probeMax.join(',')});
 vec3 o=clamp(p,lo+.001,hi-.001);
 vec3 d=mix(o-lo,hi-o,step(vec3(0.),ray))/max(vec3(.00001),abs(ray));
 return o+min(d.x,min(d.y,d.z))*ray-vec3(${probeCenter.join(',')});
}
vec3 roomRadiance(vec3 p,vec3 ray,float rough){
 vec3 c=textureLod(roomImage,boxProject(p,ray),min(3.,rough*5.2)).rgb;
 // Undo the same shoulder as the two planar cameras.
 vec3 y=c*c;
 return y*(1.28-.49*y)/(1.31-1.27*y);
}
`;
