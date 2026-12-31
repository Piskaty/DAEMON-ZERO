import { offset, type Storm } from './frameUniforms';
import type { CatTouch } from './catTouch';
import { add, clamp, mix, range, type Pose, type Vec } from './space';

export const catBed: Vec = [-0.21, 0.57, -2.708];
// Atlas joint at the base of the skull, measured from the window seat.
export const catHead: Vec = [0.138, 0.086, 0.017];
export const headTravel: Vec = [0.003, 0.102, -0.009];
export const catCentre = `(vec3(${add(catBed, catHead).join(',')})+
  catPose.y*vec3(${headTravel.join(',')})+vec3(0.,.0016*catPose.x,.037*max(.0,catTurn.y)))`;
export const collar: Vec = [0.012, 0.056, -0.017];
// Optical frame in the unposed skull, in millimetres. Used for both
// the corneal surface and refraction down to the moving iris.
export const orbitRadius = 19.65;
export const orbitX = 19.89, orbitZ = 30.41, orbitSin = 0.404;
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
  readonly sound = new SoundReflex();
  private last = -Infinity;
  private seen = Infinity;
  private lost = -Infinity;
  private step = -Infinity;
  private weight = 0;
  private side = 0;
  private adapted = 0;
  private replied = false;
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

  advance(time: number, pose: Pose, storm: Storm, light: number, calm: boolean) {
    const dt = time - this.last;
    this.purr = false;
    if (calm || dt < 0 || dt > .32) {
      this.lost = this.step = -Infinity;
      this.seen = Infinity;
      this.adapted = light;
      this.sound.reset();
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
    const blink = range(age, 2.02, 2.37) - range(age, 2.53, 3.1)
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
  const pet = !calm && touch?.active ? touch : undefined;
  const respond = pet?.attention ?? 0, press = pet?.pressure ?? 0;
  const offered = (pet?.offer ?? 0) * respond;
  const reaching = pet?.lift ?? 0;
  const sound = encounter?.sound;
  const head = (sound?.head ?? 0) * (1 - respond);
  const eyes = (sound?.eyes ?? 0) * (1 - respond);
  const meeting = Math.max(encounter?.meeting ?? 0, respond, head);
  const nod = (encounter?.nod ?? 0) * (1 - respond);
  const gaze = Math.max(encounter?.gaze ?? 0, respond, eyes);
  const turn = mix(encounter?.turn ?? 0, sound?.turn ?? 0, head / Math.max(.001, meeting));
  const tilt = mix(encounter?.tilt ?? 0, sound?.tilt ?? 0, head / Math.max(.001, meeting));
  const lift = mix(approach * 0.87 + departure, replyHeight - .07 * nod, meeting)
    + .048 * respond + .097 * press + .045 * reaching;
  const startle = range(rail, 14.01, 14.17) - range(rail, 14.17, 14.59);
  const blink = 1 - range(rail, 16.25, 16.37) + range(rail, 16.37, 16.6);
  const glance = range(rail, 3.78, 4.18) - range(rail, 4.89, 5.41);
  const transitYaw = -0.16 + approach * (1.02 - 0.5 * range(train, -6.1, -0.4))
    - departure * (0.73 + 0.89 * range(train, 1, 15));
  const yaw = mix(mix(transitYaw, turn, meeting) + .133 * press, .537, offered);
  const pitch = mix(mix(0.174 - 0.254 * lift + 0.082 * approach * glance + 0.032 * departure,
    tilt + .098 * nod, meeting) - .124 * press, .162 - .076 * reaching, offered);
  const knead = pet?.knead ?? 0;
  const left = mix(encounter?.pressLeft ?? 0, Math.max(knead, .55 * knead), respond);
  const right = mix(encounter?.pressRight ?? 0, Math.max(-knead, -.55 * knead), respond);
  const roll = mix(-0.152 + 0.137 * lift + 0.106 * approach * glance - 0.046 * departure,
    .064 - .096 * nod - .03 * yaw + .026 * (right - left), meeting) + .258 * press - .162 * reaching;
  // The head moves first. The shoulder blades catch up as the weight
  // shifts between forepaws. Travel is measured against the rail clock
  // so restoring a save does not introduce a frame of lag or a pop.
  const settleIn = range(train, -17.8, -8.45) * (1 - range(rail, 4.89, 6.98)) * attention;
  const settleOut = range(rail, 14.41, 15.76) * (1 - range(train, 16, 36)) * outbound;
  const shoulder = .15 * lift + .22 * mix(.87 * settleIn + settleOut,
    replyHeight - .042 * nod, Math.max(encounter?.shoulders ?? 0, respond, .78 * head)) + .033 * press;
  const i = offset.catPose, j = offset.catTurn, a = offset.catAim, r = offset.catRig;
  // Short inhalation, soft pause at the bottom of the longer exhalation.
  const wave = 0.5 + 0.5 * Math.sin(time * 1.71 + 0.158 * Math.sin(time * 0.77));
  data[i] = calm ? 0 : wave * wave * (1.34 - 0.34 * wave) * (1 - 0.76 * lift);
  data[i + 1] = lift;
  data[i + 2] = mix(range(lift, .043, .74) * blink, .92, gaze) *
    (encounter?.eyelids ?? 1) * (1 - (pet?.close ?? 0));
  data[i + 3] = clamp((attention * startle +
    lift * Math.sin(rail * 4.37) * (1 - range(rail, 16.9, 19.2))) * (1 - meeting) +
    (encounter?.swish ?? 0) + (pet?.flick ?? 0), -1, 1);
  data[j] = Math.cos(yaw);
  data[j + 1] = Math.sin(yaw);
  data[j + 2] = Math.cos(pitch);
  data[j + 3] = Math.sin(pitch);
  data[a] = Math.min(.61, -.088 + (encounter?.left ?? 0) + .53 * press + .226 * (pet?.pinna ?? 0) + (1 - meeting) *
    (.36 * cueIn - .16 * cueOut + .071 * listen * Math.sin(rail * 4.61 + .4)));
  data[a + 1] = Math.min(.61, .017 + (encounter?.right ?? 0) + (1 - meeting) *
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
  data[r] = Math.cos(roll);
  data[r + 1] = Math.sin(roll);
  data[r + 2] = Math.cos(shoulder);
  data[r + 3] = Math.sin(shoulder);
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
}
