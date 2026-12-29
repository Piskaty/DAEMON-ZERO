import { catCentre } from './catMotion';
import { Fx } from './mesh';
import { clamp, range } from './space';

// Dwell on the second stroke. Shorten the next pass when the player
// keeps offering the hand. Both the Foley and the pose follow these beats.
const beats = [0, 1, 2.139, 3.043, 4.017, 5.24];

// An offer, then two passes from the temple towards the brow. The animal
// closes the last few millimetres. Further presses during contact extend
// the exchange without jumping either the hand or the animal back to start.
export class CatTouch {
  private start = -Infinity;
  private delay = 0;
  private period = 0;
  private strokes = 2;
  private lastStroke = -1;
  private leave = Infinity;
  private familiar = 0;
  private reduced = false;
  active = false;
  brush = false;
  remember = false;
  extend = 0;
  stroke = 0;
  curl = 0;
  attention = 0;
  pressure = 0;
  close = 0;
  knead = 0;
  flick = 0;

  private get duration() { return this.period * beats[this.strokes]!; }

  begin(now: number, trust: number, reduced: boolean) {
    if (this.active && now - this.start < this.delay + this.duration + .5) {
      if (!reduced && this.leave === Infinity && this.strokes < beats.length - 1 &&
          now - this.start < this.delay + this.duration - .28) this.strokes++;
      return false;
    }
    this.familiar = clamp(trust / 3);
    this.delay = reduced ? 0 : .9 - .236 * this.familiar;
    this.period = 1.07 + .086 * this.familiar;
    this.start = now;
    this.strokes = 2;
    this.lastStroke = -1;
    this.active = true;
    this.reduced = reduced;
    this.leave = Infinity;
    return true;
  }

  cancel() {
    this.active = this.brush = this.remember = false;
    this.extend = this.pressure = this.attention = this.close = this.flick = this.knead = this.stroke = this.curl = 0;
  }

  release(now: number) {
    if (this.active) this.leave = Math.min(now, this.leave);
  }

  advance(now: number, looking: boolean, reduced: boolean) {
    this.brush = this.remember = false;
    if (!this.active) return;
    if (!looking) this.release(now);
    const age = now - this.start;
    const after = age - this.delay;
    const end = after - this.duration;
    const depart = now - this.leave;
    if (age < 0 || reduced !== this.reduced || depart >= .34 || end > 1.04 + .62 * this.familiar) {
      this.cancel();
      return;
    }
    const beat = after / this.period;
    let contact = -1;
    while (contact < this.strokes && beat >= beats[contact + 1]!) contact++;
    if (this.leave === Infinity && contact >= 0 && contact < this.strokes && contact > this.lastStroke) {
      this.lastStroke = contact;
      this.brush = !reduced || contact === 0;
      this.remember = contact === 0;
    }
    if (reduced) return;
    const t = contact < 0 || contact === this.strokes ? 0
      : (beat - beats[contact]!) / (beats[contact + 1]! - beats[contact]!);
    const withdraw = 1 - range(depart, 0, .34);
    const first = range(after, -.077, .154);
    this.extend = range(age, 0, this.delay * .83) * (1 - range(end, -.115, .495)) * withdraw;
    this.attention = range(age, .035, this.delay * .7) *
      (1 - range(end, .036, 1.04 + .62 * this.familiar)) * withdraw;
    this.stroke = end > 0 ? 0 : range(t, .02, .651) - range(t, .693, 1);
    this.pressure = first * (1 - range(end, -.278, -.026)) *
      (.68 + .32 * this.stroke) * withdraw;
    this.close = (range(after, -.061, .197) - range(end, -.071, .584)) * withdraw;
    this.knead = first * Math.sin(after * 5.85 + .21 * Math.sin(3.2 * after)) *
      (1 - range(end, -.197, .488)) * withdraw;
    this.curl = .19 + .47 * (1 - this.extend) + .21 * this.pressure + .12 * this.stroke + .056 * this.knead;
    this.flick = .38 * (range(after, .06, .48) - range(after, .48, 1.1)) * withdraw;
  }
}

// Centre of the distal index pad on the actual skull surface in catFace.ts.
// Both contact shading and the articulated hand use this moving point.
export const petPad = 'mix(vec3(-.046,.021,.024),vec3(-.035,.033,.022),catTouch.x)';
export const petVertex = `
 if(catTouch.w>0.){
   vec3 touch=${petPad};
   touch.xy=mat2(catRig.xy,-catRig.y,catRig.x)*touch.xy;
   touch.yz=mat2(catTurn.zw,-catTurn.w,catTurn.z)*touch.yz;
   touch.xz=mat2(catTurn.xy,-catTurn.y,catTurn.x)*touch.xz;
   touch+=${catCentre};
   vec3 side=cameraRight,petForward=vec3(side.z,0.,-side.x);
   float lift=1.-catTouch.y;
   touch+=(-.021*side-.015*petForward+vec3(0.,.019,0.))*lift*lift;
   vec3 start=cameraEye-.304*side+.145*petForward-vec3(0.,.371,0.);
   float reachHand=catTouch.w;
   vec3 pad=mix(start,touch,reachHand);
   pad.y+=.241*reachHand*(1.-reachHand);
   vec3 along=normalize(petForward*(.764-.117*catTouch.x)+side*.692+vec3(0.,.265+.101*catTouch.y,0.));
   vec3 widthDir=normalize(cross(along,vec3(0.,1.,0.)));
   mat3 palm=mat3(widthDir,along,cross(widthDir,along));
   float curl=catTouch.z;
   vec3 index=vec3(.0286,.168,.0016);
   vec3 unused=vec3(0.);
   curlJoint(index,unused,vec2(.1323,.011),.647*curl);
   curlJoint(index,unused,vec2(.093,.0167),.364*curl);
   if(fx==${Fx.WindowHand}){
     if(uv.x>.5 && uv.x<4.5){
       float root=uv.x<1.5?.093:(uv.x<2.5?.094:(uv.x<3.5?.091:.085));
       float span=uv.x<1.5?.082:(uv.x<2.5?.089:(uv.x<3.5?.083:.068));
       float at=(P.y-root)/span;
       float bend=curl+.091*(uv.x-1.);
       curlJoint(P,N,vec2(root+.479*span,.011),.647*bend*smoothstep(.34,.614,at));
       curlJoint(P,N,vec2(root,.0167),.364*bend*smoothstep(-.072,.144,at));
     }else if(uv.x>4.5){
       float opposition=(.227+.43*curl+.073*catTouch.x)*smoothstep(.037,.069,P.y);
       mat2 oppose=fingerBend(opposition);
       P.xz=vec2(.031,.029)+oppose*(P.xz-vec2(.031,.029));
       N.xz=oppose*N.xz;
       curlJoint(P,N,vec2(.071,.011),(.098+.42*curl)*smoothstep(.064,.079,P.y));
     }
     P=pad+palm*(P-index);
     N=palm*N;
   }else{
     vec3 elbowL=cameraEye-.414*side+.122*petForward-vec3(0.,.185,0.);
     dressWindowCuff(pad+palm*(vec3(0.,0.,.046)-index),elbowL,P,N);
   }
 }
`;
