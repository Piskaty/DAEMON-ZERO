import { glState } from '../render/glState';
import type { Vec } from './space';
import type { Rect, WindowProjection } from './visibility';

// Keep a 1/16-frame border on each side so a fast turn can uncover
// reflected detail. Grow the target by the same amount as the frustum
// to preserve the original quarter-resolution pixel footprint.
export const mirrorExtent = 1.125;
export const mirrorScale = 1 / mirrorExtent;

export function mirrorScissor(out: Rect, rect: Rect, width: number, height: number) {
  // Screen-clipped bounds may extend through the entire border.
  const project = (v: number) => .5 + (v - .5) * mirrorScale;
  out[0] = rect[0] === 0 ? 0 : Math.floor(project(rect[0]) * width);
  out[1] = rect[1] === 0 ? 0 : Math.floor(project(rect[1]) * height);
  out[2] = (rect[2] === 1 ? width : Math.ceil(project(rect[2]) * width)) - out[0];
  out[3] = (rect[3] === 1 ? height : Math.ceil(project(rect[3]) * height)) - out[1];
  return out;
}

// Only reuse a one-frame-old planar camera on a continuous, fast rotation.
// 0 refreshes both, 1 holds the floor and 2 holds the writing surface.
export class MirrorMotion {
  readonly previousBasis = new Float32Array(9);
  private basis = new Float32Array(9);
  private eye: Vec = [NaN, NaN, NaN];
  private origin: Vec = [NaN, NaN, NaN];
  private time = -1;
  private hold = 0;
  private eligible = false;

  advance(p: WindowProjection, eye: Vec, time: number, bothVisible: boolean, cut: boolean, origin = eye) {
    const dt = time - this.time;
    const m = this.basis;
    const angle = 1 - (p.look[0] * m[2]! + p.look[1] * m[5]! + p.look[2] * m[8]!);
    const turning = dt > 0 && dt < .05 && angle > .5 * dt * dt && angle < .001;
    // Breathing moves the final lens by tens of microns per frame. Allow
    // that only on a planted base. Walking, sway on impact and leaning still
    // require fresh parallax, even at the same yaw speed.
    const stationary = origin[0] === this.origin[0] && origin[1] === this.origin[1] && origin[2] === this.origin[2] &&
      (eye[0] - this.eye[0]) ** 2 + (eye[1] - this.eye[1]) ** 2 + (eye[2] - this.eye[2]) ** 2 < .0003 ** 2;
    const canHold = this.eligible && bothVisible && !cut && stationary && turning;
    this.hold = canHold ? (this.hold === 1 ? 2 : 1) : 0;
    this.eligible = bothVisible;
    this.time = time;
    if (canHold) this.previousBasis.set(m);
    for (let i = 0; i < 3; i++) {
      this.eye[i] = eye[i]!;
      this.origin[i] = origin[i]!;
      m[i * 3] = p.right[i]!;
      m[i * 3 + 1] = p.up[i]!;
      m[i * 3 + 2] = p.look[i]!;
    }
    return this.hold;
  }
}

// The source mip is the only accessible sampler level during each draw.
// A diagonal, slightly elongated five-tap down filter has unit DC gain.
export const reflectionFilter = `#version 300 es
precision highp float;
uniform sampler2D floorImage, deskImage;
uniform vec2 pitch;
uniform bvec2 updatePlanes;
in vec2 uv;
layout(location=0) out vec4 boards;
layout(location=1) out vec4 desk;
vec4 kawase(sampler2D source){
 vec2 a=pitch*vec2(.65,.83), b=vec2(-a.x,a.y);
 vec4 diag=textureLod(source,uv+a,0.)+textureLod(source,uv-a,0.)
          +textureLod(source,uv+b,0.)+textureLod(source,uv-b,0.);
 return .375*textureLod(source,uv,0.)+.15625*diag;
}
void main(){
 if(updatePlanes.x)boards=kawase(floorImage);
 if(updatePlanes.y)desk=kawase(deskImage);
}`;

type GL = WebGL2RenderingContext;
export class ReflectionPyramid {
  private state = glState(this.g);
  private levels = [this.g.createFramebuffer()!, this.g.createFramebuffer()!, this.g.createFramebuffer()!];
  private views = [this.g.createFramebuffer()!, this.g.createFramebuffer()!];
  private depth = this.g.createRenderbuffer()!;
  private pitch = this.g.getUniformLocation(this.program, 'pitch');
  private update = this.g.getUniformLocation(this.program, 'updatePlanes');
  private w = 0;
  private h = 0;
  private both = [this.g.COLOR_ATTACHMENT0, this.g.COLOR_ATTACHMENT1];
  private floorOnly = [this.g.COLOR_ATTACHMENT0, this.g.NONE];
  private deskOnly = [this.g.NONE, this.g.COLOR_ATTACHMENT1];
  floor!: WebGLTexture;
  desk!: WebGLTexture;

  constructor(private g: GL, private program: WebGLProgram) {}

  private createPlane(view: number) {
    const { g, state } = this;
    const texture = g.createTexture()!;
    state.bindTexture(g.TEXTURE_2D, texture);
    g.texStorage2D(g.TEXTURE_2D, 4, g.RGBA8, this.w, this.h);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, 3);
    this.bind(view);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, texture, 0);
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, this.depth);
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE)
      throw Error('Reflection camera incomplete');
    return texture;
  }

  resize(w: number, h: number) {
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    const { g, state } = this;
    if (this.floor) g.deleteTexture(this.floor);
    if (this.desk) g.deleteTexture(this.desk);
    g.bindRenderbuffer(g.RENDERBUFFER, this.depth);
    g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, w, h);
    g.bindRenderbuffer(g.RENDERBUFFER, null);
    state.activeTexture(g.TEXTURE5);
    this.floor = this.createPlane(0);
    this.desk = this.createPlane(1);
    for (let i = 0; i < this.levels.length; i++) {
      state.bindFramebuffer(g.FRAMEBUFFER, this.levels[i]!);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.floor, i + 1);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, this.desk, i + 1);
      if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE)
        throw Error('Reflection pyramid incomplete');
    }
  }

  bind(view: number) {
    this.state.bindFramebuffer(this.g.FRAMEBUFFER, this.views[view]!);
    this.state.viewport(0, 0, this.w, this.h);
  }

  private source(unit: number, mip: number, last = mip) {
    const { g, state } = this;
    state.activeTexture(g.TEXTURE0 + unit);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_BASE_LEVEL, mip);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, last);
  }

  filter(floor: boolean, desk: boolean) {
    if (!floor && !desk) return;
    const { g, state } = this;
    state.useProgram(this.program);
    state.disable(g.DEPTH_TEST);
    state.sample(11, floor ? this.floor : this.desk);
    state.sample(13, desk ? this.desk : this.floor);
    g.uniform2i(this.update, Number(floor), Number(desk));
    const mask = floor && desk ? this.both : floor ? this.floorOnly : this.deskOnly;
    for (let i = 1; i <= 3; i++) {
      const w = this.w >> i, h = this.h >> i;
      state.bindFramebuffer(g.FRAMEBUFFER, this.levels[i - 1]!);
      if (floor) this.source(11, i - 1);
      if (desk) this.source(13, i - 1);
      state.viewport(0, 0, w, h);
      g.drawBuffers(mask);
      g.uniform2f(this.pitch, 1 / w, 1 / h);
      state.drawArrays(g.TRIANGLES, 0, 3);
    }
    if (floor) this.source(11, 0, 3);
    if (desk) this.source(13, 0, 3);
    state.enable(g.DEPTH_TEST);
  }

  dispose() {
    for (const fb of this.levels) this.g.deleteFramebuffer(fb);
    for (const fb of this.views) this.g.deleteFramebuffer(fb);
    this.g.deleteRenderbuffer(this.depth);
    if (this.floor) this.g.deleteTexture(this.floor);
    if (this.desk) this.g.deleteTexture(this.desk);
  }
}

// Camera alpha encodes distance beyond the reflecting plane as d/(d+.5).
// Leave the first few millimetres sharp. LOD then grows with the projected
// footprint of the reflected cone. Both lookups replace existing wood taps.
export const planarLight = `
uniform mat3 priorCamera;
uniform int heldPlane;
vec3 planar(sampler2D image,vec3 bump,float rough,float nv,int plane,vec3 fallback){
 const float crop=${mirrorScale};
 vec2 st=.5+crop*(gl_FragCoord.xy/view-.5);
 float weight=1.;
 if(heldPlane==plane){
   // A point on a reflecting plane projects to the same pixel in its
   // virtual camera. Use that identity to compensate the whole rotation.
   vec3 q=priorCamera*(P-eye);
   st=.5+.5*crop*lens*q.xy/max(.01,q.z);
   vec2 rim=min(st,1.-st);
   weight=smoothstep(.0,.006,min(rim.x,rim.y));
 }
 float travel=textureLod(image,st,0.).a;
 float grazing=1.-nv;
 vec2 slope=vec2(dot(bump,rightV),dot(bump,upV));
 vec2 warp=clamp(slope,vec2(-.21),vec2(.21))*travel*vec2(.034,.04+.037*grazing);
 float distance=.5*travel/max(.035,1.-travel);
 float radius=rough*rough*distance*(26.+13.*grazing);
 float lod=clamp(log2(1.+radius),0.,3.);
 vec3 colour=textureLod(image,st+warp*crop,lod).rgb;
 // Invert the scene shoulder with a rational fit. Diffuse mirrors
 // remain dark and hot bulbs recover radiance before Fresnel weighting.
 vec3 y=colour*colour;
 return mix(fallback,y*(1.28-.49*y)/(1.31-1.27*y),weight);
}
`;
