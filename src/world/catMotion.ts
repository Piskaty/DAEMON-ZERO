import { offset, type Storm } from './frameUniforms';
import { WhiskerMotion } from './catSpring';
import { catBed, catHead, headTravel } from './catRig';
import { breathing, CatRest } from './catRest';
import { CatScent } from './catScent';
import { headPointInto, washPawInto } from './catPaw';
import type { CatTouch } from './catTouch';
import { add, clamp, mix, range, type Pose, type Vec } from './space';

export { catBed, catHead, headTravel };
export const catCentre = `(vec3(${add(catBed, catHead).join(',')})+
  catPose.y*vec3(${headTravel.join(',')})+catPoise.xyz+vec3(0.,.0016*catPose.x,.037*max(.0,catTurn.y)))`;
export const collar: Vec = [0.012, 0.056, -0.017];
// Optical frame in the unposed skull, in millimetres. Used for both
// the corneal surface and refraction down to the moving iris.
export const orbitRadius = 14.8;
export const orbitX = 23.8, orbitZ = 35.1, orbitSin = 0.157;
export const orbitCos = Math.sqrt(1 - orbitSin * orbitSin);

const replyHeight = .72;
const x = catBed[0] + catHead[0] + replyHeight * headTravel[0];
const y = catBed[1] + catHead[1] + replyHeight * headTravel[1];
const z = catBed[2] + catHead[2] + replyHeight * headTravel[2];

// A close mechanical sound reaches the nearer pinna first, then attracts
// a glance. Release the head more slowly than the ears. Repeated clicks
// retain the first, short-latency reflex but lose some of their novelty.
class SoundReflex {
  private at = -Infinity;
  private weight = 0;
  private novelty = 0;
  private side = 0;
  private yaw = 0;
  private pitch = 0;
  left = 0;
  right = 0;
  eyes = 0;
  head = 0;
  turn = 0;
  tilt = 0;

  reset() {
    this.at = -Infinity;
    this.left = this.right = this.eyes = this.head = 0;
  }

  hear(time: number, source: Vec, pressure: number) {
    const dx = source[0] - x, dy = source[1] - y, dz = source[2] - z;
    const horizontal = Math.hypot(dx, dz);
    const distance = Math.hypot(horizontal, dy);
    const weight = pressure * (1 - range(distance, .6, 2.45));
    if (weight < .045 || time - this.at < .22) return;
    this.novelty = .32 + .68 * range(time - this.at, .35, 3.8);
    this.at = time + distance / 343;
    this.weight = weight;
    this.side = dx / Math.max(horizontal, .17);
    // At the glass, a click behind the head and above the shoulders
    // elicits a glance up and back. Keep the neck within its travel.
    this.yaw = clamp(Math.atan2(-dx, Math.max(.095, dz)), -1.08, 1.08);
    this.pitch = clamp(-.76 * Math.atan2(dy, horizontal), -.449, .209);
  }

  advance(time: number, dt: number) {
    const t = time - this.at;
    if (t > 2.2 && !this.head) return;
    const short = (range(t, .025, .107) - range(t, .108, .274)) * this.weight;
    const long = (range(t, .126, .298) - range(t, .317, .847)) * this.weight * this.novelty;
    this.left = short * (.253 - .194 * this.side) + long * (.194 - .077 * this.side);
    this.right = short * (.253 + .194 * this.side) + long * (.194 + .077 * this.side);
    const glance = this.weight * this.novelty;
    const open = range(t, .115, .162) - range(t, 1.14, 1.74);
    const raise = range(t, .157, .51) - range(t, .985, 1.94);
    // Blend an interrupted response into its new target with no snap.
    const follow = this.eyes || this.head ? 1 - Math.exp(-dt * 13) : 1;
    this.eyes += (glance * open - this.eyes) * follow;
    this.head += (glance * raise - this.head) * follow;
    if (t > .115) {
      this.turn += (this.yaw - this.turn) * follow;
      this.tilt += (this.pitch - this.tilt) * follow;
    }
    if (t > 2.2) this.eyes = this.head = 0;
  }
}

// Only this short exchange with the visitor needs memory. Use the same
// clock as the apartment so a pause never skips the responding blink.
export class CatAttention {
  readonly whiskers = new WhiskerMotion();
  readonly sound = new SoundReflex();
  readonly rest = new CatRest();
  readonly scent = new CatScent();
  private last = -Infinity;
  private seen = Infinity;
  private lost = -Infinity;
  private step = -Infinity;
  private weight = 0;
  private side = 0;
  private adapted = 0;
  private replied = false;
  private familiar = false;
  private chirped = -Infinity;
  readonly voice: Vec = [x, y, z];
  chirp = false;
  purr = false;
  turn = 0;
  tilt = 0;
  meeting = 0;
  shoulders = 0;
  nod = 0;
  eyelids = 1;
  left = 0;
  right = 0;
  swish = 0;
  tip = 0;
  gaze = 0;
  fixation = 0;
  pressLeft = 0;
  pressRight = 0;
  throat = 0;
  adaptation = 0;

  footfall(time: number, at: Vec) {
    const dx = at[0] - x;
    const distance = Math.hypot(dx, at[2] - z);
    if (distance > 2.1) return;
    this.step = time;
    this.side = clamp(dx / Math.max(distance, .18), -1, 1);
    this.weight = 1 - range(distance, .35, 2.1);
  }

  advance(time: number, pose: Pose, storm: Storm, light: number, calm: boolean, touch?: CatTouch, trust = 0) {
    const dt = time - this.last;
    this.purr = this.chirp = false;
    if (dt < 0) this.chirped = -Infinity;
    if (calm || dt < 0 || dt > .32) {
      this.lost = this.step = -Infinity;
      this.seen = Infinity;
      this.adapted = light;
      this.sound.reset();
      this.whiskers.reset();
      this.rest.reset(time);
      this.scent.reset();
    }
    this.last = time;
    if (calm) return;
    this.sound.advance(time, dt);

    const dx = pose.eye[0] - x, dy = pose.eye[1] - y, dz = pose.eye[2] - z;
    const r2 = dx * dx + dy * dy + dz * dz;
    const facing = r2 < .83 ** 2 && dz > .08 &&
      ((dz * Math.cos(pose.yaw) - dx * Math.sin(pose.yaw)) * Math.cos(pose.pitch)
        - dy * Math.sin(pose.pitch)) > .915 * Math.sqrt(r2);
    if (facing) {
      if (time - this.lost > 1.8) {
        this.seen = time;
        this.replied = false;
        this.familiar = trust > 0;
      }
      this.lost = time;
      const bearing = clamp(Math.atan2(-dx, dz), -.96, .91);
      const follow = this.seen === time ? 1 : 1 - Math.exp(-dt * 9.1);
      this.turn = mix(this.turn, .90 * bearing, follow);
      this.tilt = mix(this.tilt, clamp(-.84 * Math.atan2(dy, Math.hypot(dx, dz)), -.34, .18), follow);
    }
    // Let the ear orient first. The weight lifts off the wrists, then
    // settles a little as the lids close. Require a real break in eye
    // contact before repeating the greeting.
    const age = time - this.seen;
    const hold = 1 - range(time - this.lost, .22, 1.54);
    const ear = (range(age, .43, .71) - range(age, 2.34, 3.2)) * hold;
    this.gaze = (range(age, .66, .89) - range(age, 6.12, 7.02)) * hold;
    this.fixation = .047 * (range(age, 1.52, 1.61) - range(age, 2.45, 2.52)
      - range(age, 3.48, 3.57) + range(age, 4.65, 4.71));
    this.meeting = (range(age, .74, 1.48) - range(age, 5.86, 7.37)) * hold;
    this.shoulders = (range(age, .96, 1.64) - range(age, 6.09, 7.52)) * hold;
    this.nod = (range(age, 1.95, 2.54) - range(age, 2.65, 3.25)) * this.meeting;
    // A half-blink and brief partial reopening precede the longer eye
    // narrowing. Keep the end of the first closure tied to the purr.
    const blink = .29 * (range(age, 1.37, 1.61) - range(age, 1.66, 1.92))
      + range(age, 2.02, 2.37) - range(age, 2.53, 3.1)
      + .73 * (range(age, 4.34, 4.66) - range(age, 4.7, 5.15));
    this.purr = !this.replied && facing && age >= 2.37 && age < 2.64;
    if (this.purr) this.replied = true;
    // Alternate pressure with a short, light recovery stroke. The weight
    // goes through the carpus and spreads the toes on the planted side.
    const knead = this.replied ? (range(age, 2.37, 2.94) - range(age, 5.13, 5.96)) * hold : 0;
    if (knead > 0) {
      const phase = (age - 2.34) * 5.28 + .24 * Math.sin(age * 3);
      const weight = Math.sin(phase);
      this.pressLeft = knead * (weight > 0 ? weight * weight : .59 * weight);
      this.pressRight = knead * (weight < 0 ? weight * weight : -.59 * weight);
      this.throat = knead * (.57 + .43 * Math.sin(phase * 2.11));
    } else {
      this.pressLeft = this.pressRight = this.throat = 0;
    }

    // A flash is visible immediately. Its pressure front reaches the
    // animal on the same propagation clock used by the soundscape.
    const lag = time - storm.arrival;
    const thunder = (range(lag, .045, .17) - range(lag, .17, .66)) * storm.intensity;
    const flash = time - storm.strike;
    const flare = (range(flash, .052, .135) - range(flash, .176, .48)) * storm.intensity;
    const dazzle = clamp(light - this.adapted);
    const target = light + .37 * storm.flash + .21 * storm.glow;
    const rate = target > this.adapted ? 3.6 : .97;
    this.adapted += (target - this.adapted) * (1 - Math.exp(-Math.max(0, dt) * rate));
    this.adaptation = clamp(this.adapted - light, -1, 1);
    this.eyelids = (1 - blink * this.meeting) * (1 - clamp(.81 * flare + .54 * dazzle));
    const step = time - this.step;
    const twitch = (range(step, .045, .137) - range(step, .14, .53)) * this.weight;
    this.left = this.sound.left + twitch * (.19 - .14 * this.side) + .36 * thunder + ear * (.18 + .18 * this.turn);
    this.right = this.sound.right + twitch * (.19 + .14 * this.side) + .21 * thunder + ear * (.18 - .18 * this.turn);
    this.swish = .21 * twitch + .54 * thunder + (range(age, .82, 1.36) - range(age, 1.36, 2.2)) * hold * .37;
    this.tip = .27 * (range(step, .124, .258) - range(step, .26, .684)) * this.weight
      + .72 * (range(lag, .129, .297) - range(lag, .3, .787)) * storm.intensity
      + .66 * (range(age, .977, 1.48) - range(age, 1.48, 2.07)) * hold
      - .26 * (range(age, 1.96, 2.38) - range(age, 2.38, 2.97)) * hold;
    const alarm = thunder > .26 || this.sound.head > .34;
    // Recognition on a return visit. Give the short closed-mouth trill
    // a lift of the throat and a slight tilt, then settle into the blink.
    // Looking away and back repeatedly should never trigger a call loop.
    this.chirp = this.familiar && facing && !alarm && !touch?.active &&
      age >= 1.21 && age < 1.48 && time - this.chirped > 29;
    if (this.chirp) this.chirped = time;
    const since = time - this.chirped;
    if (since < .4) {
      const call = range(since, .018, .127) - range(since, .16, .388);
      this.throat += .89 * call;
      this.nod -= .135 * call;
      this.left += .055 * call;
    }
    this.scent.advance(time, age, r2, facing, alarm || !!touch?.active || this.rest.weight > 0);
    this.rest.nearby(time, dt, this.turn, facing && age > 7.61 && r2 < .398 ** 2 &&
      !(alarm || this.scent.inspecting || touch?.active || this.rest.weight));
    this.left += Math.max(0, this.rest.ear);
    this.right += Math.max(0, -this.rest.ear);
    this.gaze = Math.max(this.gaze, this.rest.peek);
    this.meeting = Math.max(this.meeting, this.rest.stir);
    this.rest.advance(time, this.seen, facing, alarm || this.scent.inspecting, touch);
    return this;
  }
}

// Drive the transit reactions directly from rail time. A restored save
// at the platform or midway through departure keeps the same train pose.
export function catPoseInto(
  data: Float32Array,
  time: number,
  rail: number,
  train: number,
  power: number,
  calm: boolean,
  visitor?: CatAttention,
  touch?: CatTouch,
) {
  const attention = calm ? 0 : power;
  // The train recycles inside the tunnel before the rail clock wraps.
  // At negative X it is inbound again, even late in the current cycle.
  const outbound = train < 0 ? 0 : attention;
  const approach = range(train, -19, -9) * (1 - range(rail, 4.68, 6.78)) * attention;
  const departure = range(rail, 14.19, 15.55) * (1 - range(train, 14, 34)) * outbound;
  const cueIn = range(train, -22, -13) * (1 - range(rail, 4.5, 6.5)) * attention;
  const cueOut = range(rail, 14.01, 14.69) * (1 - range(train, 17, 33)) * outbound;
  const listen = cueIn + cueOut;
  const encounter = calm ? undefined : visitor;
  const rest = encounter?.rest;
  const wash = rest?.weight ?? 0;
  const cover = rest?.cover ?? 0, bend = rest?.bend ?? 0, brace = rest?.brace ?? 0;
  const wrist = rest?.wrist ?? 0, dip = rest?.dip ?? 0, alternate = rest?.alternate ?? 0;
  const pet = !calm && touch?.active ? touch : undefined;
  const respond = pet?.attention ?? 0, press = pet?.pressure ?? 0;
  const nuzzle = pet?.nuzzle ?? 0;
  const offered = (pet?.offer ?? 0) * respond;
  const reaching = pet?.lift ?? 0;
  const sound = encounter?.sound;
  const scent = encounter?.scent;
  const lean = scent?.reach ?? 0, sniff = scent?.inhale ?? 0;
  const head = (sound?.head ?? 0) * (1 - respond);
  const eyes = (sound?.eyes ?? 0) * (1 - respond);
  const meeting = Math.max(encounter?.meeting ?? 0, respond, head, scent?.head ?? 0);
  const nod = (encounter?.nod ?? 0) * (1 - respond);
  const gaze = Math.max(encounter?.gaze ?? 0, respond, eyes, scent?.eyes ?? 0);
  const turn = mix(encounter?.turn ?? 0, sound?.turn ?? 0, head / Math.max(.001, meeting));
  const tilt = mix(encounter?.tilt ?? 0, sound?.tilt ?? 0, head / Math.max(.001, meeting));
  const alertLift = mix(approach * 0.87 + departure, replyHeight - .07 * nod, meeting)
    + .048 * respond + .097 * press + .045 * reaching + .046 * nuzzle + .071 * lean + .018 * sniff;
  const lift = mix(alertLift, .441 + .027 * cover - .091 * bend - .031 * dip, wash);
  const nest = (rest?.nest ?? 0) * (1 - lift) * (1 - meeting) * (1 - wash);
  const startle = range(rail, 14.01, 14.17) - range(rail, 14.17, 14.59);
  const blink = 1 - range(rail, 16.25, 16.37) + range(rail, 16.37, 16.6);
  const glance = range(rail, 3.78, 4.18) - range(rail, 4.89, 5.41);
  const transitYaw = -0.16 + approach * (1.02 - 0.5 * range(train, -6.1, -0.4))
    - departure * (0.73 + 0.89 * range(train, 1, 15));
  const look = mix(mix(transitYaw, turn, meeting) + .115 * press + .079 * nuzzle, .537, offered);
  const incline = mix(mix(0.174 - 0.254 * lift + 0.082 * approach * glance + 0.032 * departure,
    tilt + .098 * nod, meeting) - .106 * press - .064 * nuzzle, .162 - .076 * reaching, offered);
  const yaw = mix(look, -.164 + .176 * cover - .104 * bend + .154 * wrist + .048 * alternate, wash) - .19 * nest;
  const pitch = mix(incline - .108 * lean + .058 * sniff,
    .156 + .197 * bend - .066 * cover + .052 * wrist + .018 * dip, wash) - .039 * nest;
  const knead = pet?.knead ?? 0;
  const left = mix(encounter?.pressLeft ?? 0, Math.max(knead, .55 * knead), respond) * (1 - brace);
  const right = mix(mix(encounter?.pressRight ?? 0, Math.max(-knead, -.55 * knead), respond), .68, brace);
  const cant = mix(-0.152 + 0.137 * lift + 0.106 * approach * glance - 0.046 * departure,
    .064 - .096 * nod - .03 * yaw + .026 * (right - left), meeting) + .186 * press + .107 * nuzzle - .162 * reaching;
  const roll = mix(cant - .131 * lean + .024 * sniff, -.014 + .151 * bend + .034 * cover
    - .058 * wrist - .041 * alternate, wash) - .159 * nest;
  // The head moves first. The shoulder blades catch up as the weight
  // shifts between forepaws. Travel is measured against the rail clock
  // so restoring a save does not introduce a frame of lag or a pop.
  const settleIn = range(train, -17.8, -8.45) * (1 - range(rail, 4.89, 6.98)) * attention;
  const settleOut = range(rail, 14.41, 15.76) * (1 - range(train, 16, 36)) * outbound;
  const shoulder = .15 * lift + .22 * mix(.87 * settleIn + settleOut,
    replyHeight - .042 * nod, Math.max(encounter?.shoulders ?? 0, respond, .78 * head, scent?.head ?? 0))
    + .033 * press + .027 * lean;
  const i = offset.catPose, j = offset.catTurn, a = offset.catAim, r = offset.catRig;
  // Short inhalation, soft pause at the bottom of the longer exhalation.
  const breath = calm ? 0 : breathing(time) * (1 - .52 * lift);
  data[i] = breath;
  data[i + 1] = lift;
  data[i + 2] = mix(range(lift, .043, .74) * blink, .92, gaze) *
    (encounter?.eyelids ?? 1) * (1 - (pet?.close ?? 0)) * (1 - wash)
    * (1 - (scent?.blink ?? 0)) * (1 - .126 * sniff);
  // Two travelling flexures along the tail. Release the tip later and
  // let it recoil once instead of oscillating for the whole train pass.
  const tailIn = approach * (range(rail, 1.8, 2.6) - range(rail, 2.6, 3.23));
  const tailOut = departure * (range(rail, 14.49, 15.26) - range(rail, 15.26, 16.51));
  const spring = (attention * startle + .49 * tailIn - .67 * tailOut) * (1 - meeting);
  data[i + 3] = clamp(spring * (1 - wash) + (encounter?.swish ?? 0) +
    (pet?.flick ?? 0) + .29 * brace, -1, 1);
  data[j] = Math.cos(yaw);
  data[j + 1] = Math.sin(yaw);
  data[j + 2] = Math.cos(pitch);
  data[j + 3] = Math.sin(pitch);
  // Short, independent pinna flicks can occur in sleep without waking
  // the head. They follow apartment time, independent of the rail loop.
  const sleeping = calm ? 0 : (1 - lift) * (1 - meeting) * (1 - wash) * (1 - respond);
  const drift = time % 31.7, stir = (time + 2.1) % 46.3;
  const earL = sleeping * (range(drift, 11.31, 11.383) - range(drift, 11.39, 11.65));
  const earR = sleeping * (range(stir, 19.5, 19.593) - range(stir, 19.63, 19.99));
  // Only the deeper twitch recruits the whisker pad. The loose end of
  // the tail curls later and recoils without moving the supported base.
  const dream = sleeping * (.78 + .22 * Math.sin(.294 * time));
  const whisk = dream * (range(drift, 11.374, 11.47) - range(drift, 11.47, 11.71));
  const curl = dream * (range(drift, 11.48, 11.69) - range(drift, 11.69, 12.21)
    - .33 * (range(drift, 12.024, 12.246) - range(drift, 12.246, 12.63)));
  data[a] = Math.min(.61, -.088 + (encounter?.left ?? 0) + .134 * (scent?.ears ?? 0) + .53 * press + .226 * (pet?.pinna ?? 0) +
    .29 * earL + (1 - meeting) * (.36 * cueIn - .16 * cueOut + .071 * listen * Math.sin(rail * 4.61 + .4)));
  data[a + 1] = Math.min(.61, .017 + (encounter?.right ?? 0) + .201 * (scent?.ears ?? 0) + .24 * earR + (1 - meeting) *
    (.39 * cueOut - .1 * cueIn + .073 * listen * Math.sin(rail * 3.7)));
  data[a + 2] = mix(cueOut * (.11 + .08 * range(train, 1, 7)) - cueIn * (.14 - .31 * glance),
    clamp(yaw - 1.12 * mix(turn, sound?.turn ?? 0, eyes) + (encounter?.fixation ?? 0) - .19 * respond, -.26, .26), gaze);
  data[a + 3] = mix(.07 * cueIn - .1 * glance * cueIn + .055 * cueOut,
    clamp(pitch - 1.18 * mix(tilt, sound?.tilt ?? 0, eyes), -.16, .19), gaze);
  if (offered) {
    // Break eye contact to follow the fingertip just below the muzzle.
    // The paw rises through the line of sight before the lids narrow.
    data[a + 2] = mix(data[a + 2]!, .072 - .036 * reaching, offered);
    data[a + 3] = mix(data[a + 3]!, -.174 + .041 * reaching, offered);
  }
  // Compensate for skull roll. The two eyes stay on a common target
  // when the cat banks its head into the visitor's hand.
  const horizontal = data[a + 2]!, vertical = data[a + 3]!;
  data[a + 2] = clamp(horizontal * Math.cos(roll) + vertical * Math.sin(roll), -.28, .28);
  data[a + 3] = clamp(vertical * Math.cos(roll) - horizontal * Math.sin(roll), -.23, .23);
  data[r] = Math.cos(roll);
  data[r + 1] = Math.sin(roll);
  const bank = mix(shoulder, .181 - .028 * bend, wash);
  data[r + 2] = Math.cos(bank);
  data[r + 3] = Math.sin(bank);
  const m = offset.catMuscle;
  data[m] = left;
  data[m + 1] = right;
  data[m + 2] = Math.max(encounter?.throat ?? 0, .56 * respond + .26 * knead);
  data[m + 3] = encounter?.adaptation ?? 0;
  data[offset.catTouch] = pet?.stroke ?? 0;
  data[offset.catTouch + 1] = press;
  data[offset.catTouch + 2] = pet?.curl ?? 0;
  data[offset.catTouch + 3] = pet?.extend ?? 0;
  const reach = offset.catReach, offer = offset.catOffer;
  data[reach] = reaching;
  data[reach + 1] = pet?.bend ?? 0;
  data[reach + 2] = pet?.squeeze ?? 0;
  data[reach + 3] = pet?.offer ?? 0;
  if (pet?.offer) {
    for (let k = 0; k < 3; k++) data[offer + k] = catBed[k]! + pet.fingertip[k]!;
  } else {
    data[offer] = data[offer + 1] = data[offer + 2] = 0;
  }
  data[offer + 3] = calm ? 0 : touch?.comb(time) ?? 0;
  const poise = offset.catPoise, pinna = offset.catPinna;
  const forward = .019 * lean + .0034 * sniff;
  // The contact height follows the curved top of the wrist as the chin
  // rolls onto it. Leave about two millimetres of soft overlap in the fur.
  const support = .0032 * (1 - range(lift, .0, .137));
  data[poise] = -.002 * press - .006 * nuzzle - .004 * (nod + nest) + wash * (.008 - .006 * bend) - forward * data[j + 1]!;
  data[poise + 1] = support - .0014 * nest - .003 * nod + .002 * breath * lift - .0023 * Math.abs(left - right);
  data[poise + 2] = .007 * press + .0036 * (left - right) + wash * (.009 - .004 * bend) + forward * data[j]! - .002 * nest;
  data[poise + 3] = wash;
  const relax = .116 * (1 - lift);
  data[pinna] = relax + .117 * press + .073 * nuzzle + .178 * earL + .167 * (rest?.fold ?? 0);
  data[pinna + 1] = relax * .78 + .201 * earR + .099 * (rest?.fold ?? 0) + .078 * nest;
  data[pinna + 2] = clamp(.20 * lift + .31 * gaze + .49 * offered - .87 * press - .64 * wash
    + .24 * lean + .29 * sniff + .23 * whisk, -1, 1);
  data[pinna + 3] = clamp((encounter?.tip ?? 0) + .58 * (pet?.flick ?? 0) +
    .47 * (rest?.fold ?? 0) - .21 * brace + .382 * curl + (tailIn - .72 * tailOut) * (1 - meeting), -1, 1);
  if (rest && wash > 0) washPawInto(data, rest);
  // The tongue tip follows a short backward rake over the raised wrist.
  // Coordinates use the same head-local metres as the jaw and eyelids.
  const mouth = offset.catMouth, moisture = offset.catWash;
  const extend = rest?.tongue ?? 0, draw = rest?.draw ?? 0;
  data[mouth] = rest?.jaw ?? 0;
  data[mouth + 1] = -.011 * extend + .0013 * draw;
  data[mouth + 2] = -.043 - .009 * extend - .0025 * draw;
  data[mouth + 3] = .054 + .0268 * extend - .004 * draw;
  data[moisture] = rest?.damp ?? 0;
  data[moisture + 1] = rest?.streak ?? 0;
  data[moisture + 2] = rest?.trail ?? 0;
  data[moisture + 3] = wrist;
  if (scent?.sound) headPointInto(scent.nose, data, 0, -.029, .073);
  if (encounter) headPointInto(encounter.voice, data, 0, -.044, .014);
  if (encounter) encounter.whiskers.write(data, time, yaw, pitch - .44 * lift, roll,
    data[pinna + 2]! - .43 * wash * data[reach + 2]!);
  else data.fill(0, offset.catWhisker, offset.catWhisker + 4);
}
