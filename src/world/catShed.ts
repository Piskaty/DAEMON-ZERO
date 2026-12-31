import { headPointInto } from './catPaw';
import { catBed } from './catRig';
import { Fx } from './mesh';
import { random, type Vec } from './space';

// Five connected spans capture a long guard hair curling against the
// wood. Reuse the same 36-byte records and covered strips as whiskers.
export const guideStride = 36;
const spans = 5, hairBytes = spans * guideStride;
const settled = 32, drifting = 18;

export class ShedCoat {
  private readonly storage = new ArrayBuffer((settled + drifting) * hairBytes);
  readonly bytes = new Uint8Array(this.storage);
  private readonly f = new Float32Array(this.storage);
  private readonly s = new Int8Array(this.storage);
  private readonly uv = new Uint16Array(this.storage);
  private written = 0;
  private last = -Infinity;
  private origin: Vec = [0, 0, 0];

  constructor() {
    const rng = random(7128);
    for (let i = 0; i < settled; i++) {
      // The well-used edges of the sleeping patch and the narrow strip
      // between the feet collect more hair than the exposed board.
      const x = i < 10 ? -.458 - .086 * rng() : i < 26 ? -.078 + .193 * rng() : -.204 + .111 * rng();
      const z = i < 10 ? -2.639 - .136 * rng() : i < 26 ? -2.637 - .091 * rng() : -2.637 - .016 * rng();
      this.write(i, [x, catBed[1], z], 0, 0, 0, rng);
    }
  }

  get count() {
    return spans * (settled + Math.min(this.written, drifting));
  }

  private write(i: number, p: Vec, time: number, dx: number, dz: number, rng: () => number) {
    const angle = rng() * 6.283185;
    const curve = rng() * 2 - 1;
    const tone = rng(), speed = rng(), size = rng();
    for (let j = 0; j < spans; j++) {
      const at = i * hairBytes + j * guideStride;
      this.f.set(p, at / 4);
      this.f[at / 4 + 3] = dx;
      this.f[at / 4 + 4] = time;
      this.f[at / 4 + 5] = dz;
      this.s[at + 24] = Math.round(Math.cos(angle) * 127);
      this.s[at + 25] = Math.round(Math.sin(angle) * 127);
      this.s[at + 26] = Math.round(curve * 127);
      this.bytes[at + 28] = Math.round(tone * 255);
      this.bytes[at + 29] = Math.round(speed * 255);
      this.bytes[at + 30] = Math.round(size * 255);
      this.bytes[at + 31] = Fx.None;
      this.uv[at / 2 + 16] = Math.round(j * 65535 / spans);
      this.uv[at / 2 + 17] = Math.round((j + 1) * 65535 / spans);
    }
  }

  // Append only on physical contact. Even during an interrupted gesture
  // there is no per-frame CPU simulation or streaming of the main coat.
  release(now: number, data: Float32Array, stroke: boolean, wash: boolean, calm: boolean) {
    if (now < this.last) {
      this.last = -Infinity;
      this.written = 0;
    }
    if (calm || !(stroke || wash) || now - this.last < .21) return;
    this.last = now;
    const rng = random((4721 + Math.round(now * 1531)) >>> 0);
    const start = settled + this.written % drifting;
    const amount = wash ? 1 : 2;
    for (let i = start; i < Math.min(settled + drifting, start + amount); i++) {
      const y = wash ? -.006 : .027;
      headPointInto(this.origin, data, -.052, y + .011 * rng(), wash ? .054 : .033);
      const dx = (rng() - .28) * .072;
      const dz = .017 + .052 * rng();
      this.write(i, this.origin, now, dx, dz, rng);
      this.written++;
    }
    return this.bytes.subarray(start * hairBytes, (start + amount) * hairBytes);
  }
}

// Analytic descent with linear drag. As the hair approaches terminal
// speed, let it roll about its own axis. Flatten each end in turn on
// contact with the board. A strand carried beyond the lip keeps falling.
export const looseStrand = `
vec3 shedPoint(float t,vec3 C,float height,float age){
 vec2 strand=normalize(axis.xy);
 float resume=1.-exp(-age*9.3);
 vec2 breeze=guide.xz*resume;
 float tilt=smoothstep(.0,.017,height);
 float spin=tilt*age*(3.92+2.7*C.r);
 strand=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*strand;
 vec2 across=vec2(-strand.y,strand.x);
 float wave=t*(1.-t);
 float bow=wave*(.63*axis.z+.116*(t-.5));
 float len=.0068+.0168*C.b;
 vec2 xz=root.xz+breeze+len*((t-.5)*strand+bow*across);
 xz+=.008*tilt*vec2(sin(age*7.1),-.77*sin(age*11.))*resume;
 float lift=len*(.55*(t-.5)*sin(9.2*age+axis.z*5.)+.16*wave);
 float h=max(.0,height+tilt*lift)+.00013+.00051*wave;
 if(root.z+guide.z> -2.624)h=height+lift;
 return vec3(xz.x,nest.y+h,xz.y);
}
`;
export const drawLooseStrand = `
 if(fx==${Fx.None}){
   float age=max(.0,time-guide.y);
   float speed=.232+.19*C.g;
   float tau=speed/9.81;
   float height=root.y-nest.y;
   if(height>.0)height-=speed*(age-tau*(1.-exp(-age/tau)));
   bool lost=root.z+guide.z> -2.624&&height<-.36;
   if(corner.z>1.5||lost){
     colour=vec4(0.); section=vec4(0.); gl_Position=vec4(0.,0.,2.,1.); return;
   }
   vec3 a=shedPoint(coord.x,C,height,age);
   vec3 b=shedPoint(coord.y,C,height,age);
   vec3 start=projectStrand(a),end=projectStrand(b);
   float t=corner.z<.5?corner.y:step(.0,corner.x);
   float edge=corner.x==.0?(corner.z<.5?1.:-1.):corner.x;
   float u=mix(coord.x,coord.y,t);
   vec2 along=normalize((end.xy*start.z-start.xy*end.z)*view+vec2(.0000001));
   vec2 normal=vec2(-along.y,along.x);
   vec3 q=mix(start,end,t);
   float radius=(.000022+.000032*C.g)*.5*view.y*lens.y/max(.034,q.z);
   radius*=.21+.79*smoothstep(.0,.34,min(u,1.-u));
   float width=radius+.91;
   q.xy+=(normal*(edge*width)+along*(t-.5)*.24)*(2.*q.z)/view;
   gl_Position=vec4(q.xy+q.z*sampleOffset,1.00035*q.z-.069,q.z);
   section=vec4(edge*width,radius,u,-1.);
   vec3 tone=mix(vec3(.593,.297,.151),vec3(.997,.854,.692),C.r);
   vec3 light=roomLight*vec3(.81,.55,.31)+vec3(.047,.088,.127);
   light+=windowTint.rgb*(.93-.66*slats)+vec3(.61,.72,.83)*(storm.x+dawn*.69)*(1.-.91*slats);
   float alpha=smoothstep(-.36,-.18,height)*smoothstep(.0,.51,groomLevel);
   colour=vec4(tone*sqrt(light),alpha*.93);
   return;
 }`;
