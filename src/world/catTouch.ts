import { catCentre } from './catMotion';
import { invitation, invitationFlex, raisedToe } from './catPaw';
import { Fx } from './mesh';
import { clamp, range, type Vec } from './space';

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
  private lastBrush = -Infinity;
  private reached = false;
  private settled = false;
  private canExtend = false;
  completed = -Infinity;
  returned = false;
  active = false;
  brush = false;
  remember = false;
  tap = false;
  land = false;
  extend = 0;
  stroke = 0;
  curl = 0;
  attention = 0;
  pressure = 0;
  nuzzle = 0;
  close = 0;
  knead = 0;
  flick = 0;
  offer = 0;
  lift = 0;
  bend = 0;
  squeeze = 0;
  pinna = 0;
  readonly fingertip: Vec = [0, 0, 0];

  private get duration() { return this.period * beats[this.strokes]!; }
  private get replies() { return !this.reduced && (this.strokes > 2 || this.familiar === 1); }

  get action() {
    if (!this.active) return 'Pet cat';
    if (!this.canExtend) return '';
    return this.strokes === 2 ? 'Offer a finger' : 'Another stroke';
  }

  // The disturbed guard hairs outlast the hand. A pause in the game
  // clock also pauses recovery, even once the player has turned away.
  comb(now: number) {
    const age = now - this.lastBrush;
    return age < 0 || this.reduced ? 0 : 1 - range(age, .21, 3.38);
  }

  begin(now: number, trust: number, reduced: boolean) {
    if (this.active && (this.replies || now - this.start < this.delay + this.duration + .5)) {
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
    this.reached = this.settled = this.canExtend = false;
    this.tap = this.land = false;
    this.leave = Infinity;
    return true;
  }

  cancel() {
    this.completed = -Infinity;
    this.returned = false;
    this.active = this.brush = this.remember = false;
    this.tap = this.land = false;
    this.offer = this.lift = this.bend = this.squeeze = this.pinna = 0;
    this.extend = this.pressure = this.nuzzle = this.attention = this.close = this.flick = this.knead = this.stroke = this.curl = 0;
  }

  release(now: number) {
    if (this.active) this.leave = Math.min(now, this.leave);
  }

  advance(now: number, looking: boolean, reduced: boolean) {
    this.brush = this.remember = false;
    this.tap = this.land = false;
    if (!this.active) return;
    if (!looking) this.release(now);
    const age = now - this.start;
    const after = age - this.delay;
    const end = after - this.duration;
    const depart = now - this.leave;
    const pace = 1 + .1 * this.familiar;
    const finish = this.replies ? 2.34 * pace : 1.04 + .62 * this.familiar;
    if (age < 0 || reduced !== this.reduced || depart >= .34 || end > finish) {
      // When looking away immediately after contact, even a slow frame
      // can skip the last centimetre of the paw's return to the sill.
      const landed = !reduced && this.reached && !this.settled && age >= 0;
      const completed = !reduced && this.leave === Infinity && end > finish;
      this.cancel();
      if (completed) {
        this.completed = this.start + this.delay + this.duration + finish;
        this.returned = this.replies;
      }
      this.land = landed;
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
    this.canExtend = this.leave === Infinity && this.strokes < beats.length - 1 && end < -.28;
    const retreat = this.replies ? 1.48 * pace : 0;
    this.extend = range(age, 0, this.delay * .83) * (1 - range(end - retreat, -.115, .495)) * withdraw;
    this.attention = range(age, .035, this.delay * .7) *
      (1 - range(end, .036 + retreat, finish)) * withdraw;
    this.stroke = end > 0 ? 0 : range(t, .02, .651) - range(t, .693, 1);
    this.pressure = first * (1 - range(end, -.278, -.026)) *
      (.68 + .32 * this.stroke) * withdraw;
    // Let the cheek follow the pad a little after first contact. The
    // longer second stroke earns a firmer, more sustained push back.
    const effort = contact === 1 ? 1 : .63 + .16 * this.familiar;
    this.nuzzle = effort * this.pressure * (range(t, .173, .67) - range(t, .711, 1));
    if (this.pressure > .2) this.lastBrush = now;
    this.close = (range(after, -.061, .197) - range(end, -.071, .584)) * withdraw;
    this.knead = first * Math.sin(after * 5.85 + .21 * Math.sin(3.2 * after)) *
      (1 - range(end, -.197, .488)) * withdraw;
    this.curl = .19 + .47 * (1 - this.extend) + .21 * this.pressure + .12 * this.stroke + .056 * this.knead;
    this.flick = .38 * (range(after, .06, .48) - range(after, .48, 1.1)) * withdraw;
    if (this.replies && end > -.087) this.respond(end / pace, withdraw);
  }

  private respond(t: number, withdraw: number) {
    // The hand stops just ahead of the muzzle. The cat notices first,
    // braces its far foot, then lifts the wrist and taps from below.
    const rise = range(t, .293, .921), drop = range(t, 1.206, 1.871);
    const load = range(t, .047, .357) - range(t, 1.32, 1.954);
    const touch = range(t, .839, .932) - range(t, 1.169, 1.247);
    const rebound = range(t, .911, 1.016) - range(t, 1.016, 1.161);
    const flick = range(t, .246, .619) - range(t, .619, .899);
    this.offer = range(t, -.087, .54);
    this.lift = (rise - drop - .029 * rebound) * withdraw;
    this.bend = invitationFlex * this.lift - (.486 * flick + .048 * touch) * withdraw;
    this.squeeze = touch * withdraw;
    this.pinna = (range(t, .964, 1.073) - range(t, 1.073, 1.403)) * withdraw;
    this.knead -= .48 * load * withdraw;
    this.close += .168 * (range(t, .972, 1.115) - range(t, 1.115, 1.379)) * withdraw;
    this.curl += (.28 * this.offer + .139 * touch) * this.extend;
    this.flick += .49 * (range(t, .157, .671) - range(t, .67, 1.604)) * withdraw;
    if (t >= .91 && !this.reached && this.leave === Infinity) {
      this.reached = this.tap = true;
    }
    if (this.reached && !this.settled && this.lift < .031) {
      this.settled = this.land = true;
    }
    const contact = this.squeeze ? raisedToe(this.lift, this.bend) : invitation;
    const pad = this.fingertip;
    pad[0] = invitation[0] + (contact[0] - invitation[0]) * this.squeeze;
    pad[1] = invitation[1] + .006 * (1 - rise) + (contact[1] - invitation[1]) * this.squeeze;
    pad[2] = invitation[2] + (contact[2] - invitation[2]) * this.squeeze;
  }
}

// Centre of the distal index pad on the actual skull surface in catFace.ts.
// Both contact shading and the articulated hand use this moving point.
export const petPad = 'mix(vec3(-.046,.021,.024),vec3(-.035,.033,.022),catTouch.x)';
// Share the finger's actual pose with the whisker contact solver.
export const petFinger = `
   vec3 touch=${petPad};
   touch.xy=mat2(catRig.xy,-catRig.y,catRig.x)*touch.xy;
   touch.yz=mat2(catTurn.zw,-catTurn.w,catTurn.z)*touch.yz;
   touch.xz=mat2(catTurn.xy,-catTurn.y,catTurn.x)*touch.xz;
   touch+=${catCentre};
   vec3 side=cameraRight,petForward=vec3(side.z,0.,-side.x);
   float lift=1.-catTouch.y;
   touch+=(-.021*side-.015*petForward+vec3(0.,.019,0.))*lift*lift;
   float offer=catReach.w;
   touch=mix(touch,catOffer.xyz,offer);
   touch+=vec3(-.106,.013,.012)*offer*(1.-offer);
   vec3 start=cameraEye-.304*side+.145*petForward-vec3(0.,.371,0.);
   float reachHand=catTouch.w;
   vec3 pad=mix(start,touch,reachHand);
   pad.y+=.241*reachHand*(1.-reachHand);
   vec3 invite=mix(petForward*.42+side*.88+vec3(0.,.137,0.),
                   vec3(.765,.11,-.66),.4);
   invite=mix(invite,vec3(.95,.215,.37),.76*smoothstep(.075,.63,side.z));
   vec3 along=normalize(mix(petForward*(.764-.117*catTouch.x)+side*.692+vec3(0.,.265+.101*catTouch.y,0.),
        invite,offer));`;
export const petVertex = `
 if(catTouch.w>0.){
   ${petFinger}
   vec3 widthDir=normalize(cross(along,vec3(0.,1.,0.)));
   mat3 palm=mat3(widthDir,along,cross(widthDir,along));
   float curl=catTouch.z;
   vec3 index=vec3(.0286,.168,.0016-.0008*offer);
   vec3 unused=vec3(0.);
   curlJoint(index,unused,vec2(.1323,.011),.647*curl);
   curlJoint(index,unused,vec2(.093,.0167),.364*curl);
   if(fx==${Fx.WindowHand}){
     if(uv.x>.5 && uv.x<4.5){
       float root=uv.x<1.5?.093:(uv.x<2.5?.094:(uv.x<3.5?.091:.085));
       float span=uv.x<1.5?.082:(uv.x<2.5?.089:(uv.x<3.5?.083:.068));
       float at=(P.y-root)/span;
       float bend=curl+.091*(uv.x-1.);
       float tuck=uv.x>1.5?offer:.0;
       bend+=tuck*(.67+.116*(uv.x-2.));
       if(tuck>.0)curlJoint(P,N,vec2(root+.737*span,.0091),.52*tuck*smoothstep(.625,.844,at));
       curlJoint(P,N,vec2(root+.479*span,.011),(.647+.183*tuck)*bend*smoothstep(.34,.614,at));
       curlJoint(P,N,vec2(root,.0167),(.364+.116*tuck)*bend*smoothstep(-.072,.144,at));
     }else if(uv.x>4.5){
       float opposition=(.227+.43*curl+.073*catTouch.x)*smoothstep(.037,.069,P.y);
       mat2 oppose=fingerBend(opposition);
       P.xz=vec2(.031,.029)+oppose*(P.xz-vec2(.031,.029));
       N.xz=oppose*N.xz;
       curlJoint(P,N,vec2(.071,.011),(.098+.42*curl)*smoothstep(.064,.079,P.y));
     }
     // Opposition pulls the thumb under the palm. Ease both sides of
     // the web towards the same moving mound after rotating the joint.
     if(P.y<.079&&P.x>.016){
       float web=smoothstep(.016,.031,P.x)*(1.-smoothstep(.044,.058,P.x))*
                 smoothstep(.014,.028,P.y)*(1.-smoothstep(.057,.079,P.y));
       vec3 mound=vec3(23.*(P.x-.014),.286,61.*(P.z+.349*P.y-.043));
       N=normalize(mix(N,normalize(mound),web*.936));
     }
     P=pad+palm*(P-index);
     N=palm*N;
   }else{
     vec3 elbowL=cameraEye-.414*side+.122*petForward-vec3(0.,.185,0.);
     dressWindowCuff(pad+palm*(vec3(0.,0.,.046)-index),elbowL,P,N);
   }
 }
`;
