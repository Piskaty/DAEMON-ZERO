import { dot, type Pose, type Vec } from './space';
import { cameraBasis } from './visibility';

// A rotated grid. Each successive pair straddles the pixel centre and the
// eight offsets sum to zero. Movement uses the regular, unshifted FXAA view.
const pattern = [-3, 1, 3, -1, 1, 3, -1, -3, -2, -1, 2, 1, -1, 2, 1, -2];

// Current clip x/y, 1 and inverse view depth map to the previous clip
// x/y/w. The two nominal camera matrices exclude subpixel sample offsets.
// Keep the controller pose separate so any intentional input drops history.
const axes = (): [Vec, Vec, Vec] => [[0, 0, 0], [0, 0, 0], [0, 0, 0]];

export class StillSamples {
  private x = NaN;
  private y = NaN;
  private z = NaN;
  private pitch = NaN;
  private yaw = NaN;
  private lens = NaN;
  private w = 0;
  private h = 0;
  private index = 0;
  private time = -1;
  private prior: Pose = { eye: [0, 0, 0], yaw: 0, pitch: 0 };
  private from = axes();
  private to = axes();
  private delta: Vec = [0, 0, 0];
  readonly reprojection = new Float32Array(16);
  count = 0;
  dx = 0;
  dy = 0;

  private project(p: Pose, fx: number, fy: number) {
    const [look, right, up] = this.from;
    cameraBasis(this.prior, look, right, up);
    cameraBasis(p, ...this.to);
    const m = this.reprojection;
    for (let i = 0; i < 4; i++) {
      const axis = i === 3 ? this.delta : this.to[(i + 1) % 3]!;
      const scale = i === 0 ? 1 / fx : i === 1 ? 1 / fy : 1;
      m[4 * i] = dot(right, axis) * fx * scale;
      m[4 * i + 1] = dot(up, axis) * fy * scale;
      m[4 * i + 2] = dot(look, axis) * scale;
    }
    m[15] = 1;
  }

  advance(eligible: boolean, p: Pose, w: number, h: number, lens: number, time: number, base = p) {
    const d = this.delta, prior = this.prior;
    d[0] = p.eye[0] - prior.eye[0];
    d[1] = p.eye[1] - prior.eye[1];
    d[2] = p.eye[2] - prior.eye[2];
    const drift = Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) +
      Math.abs(p.pitch - prior.pitch) + Math.abs(p.yaw - prior.yaw);
    const same = eligible && this.w === w && this.h === h && this.lens === lens &&
      this.x === base.eye[0] && this.y === base.eye[1] && this.z === base.eye[2] &&
      this.pitch === base.pitch && this.yaw === base.yaw && drift < .005 &&
      time >= this.time && time - this.time < 0.15;
    this.reprojection[15] = 0;
    if (same && drift > 0) this.project(p, lens * h / w, lens);
    prior.eye[0] = p.eye[0];
    prior.eye[1] = p.eye[1];
    prior.eye[2] = p.eye[2];
    prior.yaw = p.yaw;
    prior.pitch = p.pitch;
    this.x = base.eye[0];
    this.y = base.eye[1];
    this.z = base.eye[2];
    this.yaw = base.yaw;
    this.pitch = base.pitch;
    this.lens = lens;
    this.w = eligible ? w : 0;
    this.h = h;
    this.time = time;
    if (!same) {
      this.index = this.count = this.dx = this.dy = 0;
      return;
    }
    this.count = Math.min(8, this.count + 1);
    this.dx = pattern[this.index]! / (4 * w);
    this.dy = pattern[this.index + 1]! / (4 * h);
    this.index = (this.index + 2) % pattern.length;
  }
}

// The train, water and moving lights animate even with a stationary camera.
// Limit the previous signal to the current neighbourhood before combining
// samples. The native terminal and the HUD never enter this history.
export const resolve = `#version 300 es
precision highp float;
uniform sampler2D currentImage, previousImage;
uniform highp sampler2D depth;
uniform mat4 reprojection;
uniform float retention;
in vec2 uv;
out vec4 frag;
void main(){
 vec4 now=textureLod(currentImage,uv,0.);
 if(now.a<.5 || retention==0.){frag=now;return;}
 vec2 historyUV=uv;
 if(reprojection[3].w>.5){
   float inverseZ=(1.000175-textureLod(depth,uv,0.).r)/.0345;
   vec3 q=(reprojection*vec4(uv*2.-1.,1.,inverseZ)).xyz;
   historyUV=.5+.5*q.xy/q.z;
   if(any(greaterThan(abs(historyUV-.5),vec2(.5)))){frag=now;return;}
 }
 vec3 prior=textureLod(previousImage,historyUV,0.).rgb;
 vec3 a=textureLodOffset(currentImage,uv,0.,ivec2(-1,0)).rgb;
 vec3 b=textureLodOffset(currentImage,uv,0.,ivec2(1,0)).rgb;
 vec3 c=textureLodOffset(currentImage,uv,0.,ivec2(0,-1)).rgb;
 vec3 d=textureLodOffset(currentImage,uv,0.,ivec2(0,1)).rgb;
 vec3 lo=min(now.rgb,min(min(a,b),min(c,d)));
 vec3 hi=max(now.rgb,max(max(a,b),max(c,d)));
 vec3 history=clamp(prior,lo-.012,hi+.012);
 float error=dot(abs(prior-history),vec3(.27,.58,.15));
 float keep=retention*(1.-smoothstep(.01,.13,error));
 frag=vec4(mix(now.rgb,history,keep),now.a);
}`;
