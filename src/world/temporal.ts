import type { Pose } from './space';

// A rotated grid. Each successive pair straddles the pixel centre and the
// eight offsets sum to zero. Movement uses the regular, unshifted FXAA view.
const pattern = [-3, 1, 3, -1, 1, 3, -1, -3, -2, -1, 2, 1, -1, 2, 1, -2];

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
  count = 0;
  dx = 0;
  dy = 0;

  advance(eligible: boolean, p: Pose, w: number, h: number, lens: number, time: number) {
    const same = eligible && this.w === w && this.h === h && this.lens === lens &&
      this.x === p.eye[0] && this.y === p.eye[1] && this.z === p.eye[2] &&
      this.pitch === p.pitch && this.yaw === p.yaw && time >= this.time && time - this.time < 0.15;
    this.x = p.eye[0];
    this.y = p.eye[1];
    this.z = p.eye[2];
    this.yaw = p.yaw;
    this.pitch = p.pitch;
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
uniform float retention;
in vec2 uv;
out vec4 frag;
void main(){
 vec4 now=textureLod(currentImage,uv,0.);
 if(now.a<.5 || retention==0.){frag=now;return;}
 vec3 prior=textureLod(previousImage,uv,0.).rgb;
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
