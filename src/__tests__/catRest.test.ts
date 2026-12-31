import { describe, expect, it } from 'vitest';
import { CatAttention, catPoseInto } from '../world/catMotion';
import { breathing } from '../world/catRest';
import { catBed, catHead, forelegSections, headTravel, joint } from '../world/catRig';
import { CatTouch } from '../world/catTouch';
import { frameFloats, offset as u, Storm } from '../world/frameUniforms';
import { watchCat } from '../world/sillCamera';
import { add, scale, sub, type Vec } from '../world/space';
import { trains } from '../world/state';

const watch = watchCat([-.09, 1.52, -1.92]);
const away = { ...watch, yaw: Math.PI };
function visit() {
  const cat = new CatAttention(), pet = new CatTouch(), storm = new Storm();
  storm.strike = 120;
  const data = new Float32Array(frameFloats);
  const xyz = (i: number): Vec => [data[i]!, data[i + 1]!, data[i + 2]!];
  const tick = (t: number, looking = true, calm = false, rail = 28, pose = watch) => {
    pet.advance(t, looking, calm);
    const visitor = cat.advance(t, looking ? pose : away, storm, 1, calm, pet);
    catPoseInto(data, t, rail, trains(rail), 1, calm, visitor, pet);
  };
  // Invert the shader's three skull rotations. A world-space path can
  // look reasonable front-on while missing the moving cheek by a lot.
  const relative = () => {
    const head = add(add(catBed, catHead), scale(headTravel, data[u.catPose + 1]!));
    const delta: Vec = [0, .0016 * data[u.catPose]!, .037 * Math.max(0, data[u.catTurn + 1]!)];
    const point = sub(sub(xyz(u.catOffer), head), add(xyz(u.catPoise), delta));
    const undo = (i: number, j: number, a: number) => {
      const x = point[i]!, y = point[j]!, c = data[a]!, s = data[a + 1]!;
      point[i] = c * x + s * y;
      point[j] = c * y - s * x;
    };
    undo(0, 2, u.catTurn);
    undo(1, 2, u.catTurn + 2);
    undo(0, 1, u.catRig);
    return scale(point, 1000);
  };
  return { cat, pet, tick, data, xyz, relative };
}

describe('the cat settling back at the sill', () => {
  it('lets the whiskers and tail follow a sleeping ear flick without waking the head', () => {
    const { tick, data } = visit();
    tick(11.38, false);
    const ear = data[u.catPinna]!;
    expect(data[u.catPinna + 3]).toBe(0);
    tick(11.48, false);
    expect(data[u.catPinna + 2]).toBeGreaterThan(.1);
    tick(11.69, false);
    expect(data[u.catPinna + 3]).toBeGreaterThan(.15);
    expect(data[u.catPinna]).toBeLessThan(ear);
    expect(data[u.catPose + 1]).toBe(0);
    expect(data[u.catPose + 2]).toBe(0);
    tick(11.69, false, true);
    expect(data[u.catPinna + 3]).toBe(0);
  });

  it('breathes more slowly out than in without a jump between breaths', () => {
    let up = 0, down = 0, breaths = 0, peak = 0, previous = breathing(0);
    for (let k = 1; k < 3600; k++) {
      const value = breathing(k / 60);
      if (value > .52 && previous <= .52) breaths++;
      if (value > previous) up++;
      if (value < previous) down++;
      peak = Math.max(peak, Math.abs(value - previous));
      previous = value;
    }
    expect(breaths).toBeGreaterThanOrEqual(18);
    expect(breaths).toBeLessThanOrEqual(20);
    expect(down / up).toBeGreaterThan(1.3);
    expect(peak).toBeLessThan(.028);
  });

  it.each([8, 24, 60, 144])('braces, washes the closed eye once, then lands softly at %i Hz', fps => {
    const { cat, pet, tick, data, xyz, relative } = visit();
    pet.begin(0, 0, false);
    const sill = add(catBed, joint(forelegSections[0][8]));
    let prev = sill, speed = 0, brushes = 0, lands = 0, atBrow = 0, atCheek = 0;
    let first = 0, second = 0, licks = 0;
    for (let k = 0; k < 14 * fps; k++) {
      const t = k / fps;
      tick(t, true, false, 10.8 + t);
      if (t < 1.97) first = Math.max(first, pet.nuzzle);
      else second = Math.max(second, pet.nuzzle);
      if (cat.rest.brush) {
        expect(data[u.catReach + 2]).toBeGreaterThan(.03);
        expect(cat.rest.damp).toBeGreaterThan(.9);
        expect(cat.rest.jaw).toBe(0);
        brushes++;
      }
      if (cat.rest.lick) {
        expect(cat.rest.lift).toBe(1);
        expect(data[u.catMouth]).toBeGreaterThan(.14);
        expect(data[u.catMouth + 3]).toBeGreaterThan(.075);
        licks++;
      }
      if (cat.rest.land) {
        expect(data[u.catReach]).toBeLessThan(.027);
        lands++;
      }
      if (cat.rest.weight <= 0) continue;
      expect(pet.active).toBe(false);
      expect(data[u.catReach + 3]).toBe(0);
      const target = xyz(u.catOffer);
      speed = Math.max(speed, Math.hypot(...sub(target, prev)) * fps);
      prev = target;
      if (cat.rest.lift === 1) {
        expect(data[u.catPose + 2]).toBe(0);
        expect(data[u.catMuscle + 1]).toBeGreaterThan(.62);
        const [x, y, z] = relative();
        expect(x).toBeGreaterThan(-31);
        if (cat.rest.wrist === 1) {
          expect(x).toBeCloseTo(-11 + 3 * cat.rest.draw, 2);
          expect(y).toBeCloseTo(-57.4 + 3 * cat.rest.draw, 2);
        } else if (cat.rest.wrist === 0) {
          expect(x).toBeLessThan(-26);
          if (y < -20 && z > 81) atCheek++;
        }
        if (y > 6 && z > 66 && z < 70 && cat.rest.fold > .9) atBrow++;
      }
      tick(t, true, false, 10.8 + t);
      expect(cat.rest.brush || cat.rest.land || cat.rest.lick).toBe(false);
    }
    expect([licks, brushes, lands]).toEqual([1, 1, 1]);
    expect(Math.min(atBrow, atCheek)).toBeGreaterThan(0);
    expect(second - first).toBeGreaterThan(.23);
    expect(speed).toBeLessThan(.47);
    expect(Math.hypot(...sub(prev, sill))).toBeLessThan(.0001);
    expect(cat.rest.weight).toBe(0);
  });

  it('takes its time with a quiet visitor, but never repeats the gesture on a loop', () => {
    const { cat, tick } = visit();
    let brushes = 0, lands = 0;
    for (let k = 0; k < 310; k++) {
      tick(k / 10);
      if (k < 84) expect(cat.rest.weight).toBe(0);
      if (cat.rest.brush) brushes++;
      if (cat.rest.land) lands++;
    }
    expect([brushes, lands]).toEqual([1, 1]);
  });

  it.each([12, 60, 144])('wets the toes once and wipes twice after an offered hand at %i Hz', fps => {
    const { tick, data, cat, pet } = visit();
    pet.begin(0, 0, false);
    let licks = 0, lands = 0, streak = 0;
    const brushes: number[] = [];
    for (let k = 0; k < fps * 24; k++) {
      const t = k / fps;
      if (k === fps) pet.begin(t, 1, false);
      tick(t, t < 12);
      if (cat.rest.lick) licks++;
      if (cat.rest.brush) {
        expect(licks).toBe(1);
        expect(lands).toBe(0);
        brushes.push(t);
      }
      if (cat.rest.land) lands++;
      if (brushes.length === 2 && !lands) {
        expect(data[u.catWash + 1]).toBeGreaterThan(.85);
        expect(data[u.catWash + 2]).toBeGreaterThan(.98);
      }
      if (k === fps * 13) {
        streak = data[u.catWash + 1]!;
        expect(data[u.catWash]).toBeGreaterThan(streak);
        expect(data[u.catWash]).toBeLessThan(1);
      }
    }
    expect([licks, brushes.length, lands]).toEqual([1, 2, 1]);
    expect(brushes[1]! - brushes[0]!).toBeGreaterThan(1.28);
    expect(brushes[1]! - brushes[0]!).toBeLessThan(1.57);
    expect(streak).toBeGreaterThan(.21);
    expect(data[u.catWash]).toBe(0);
    expect(data[u.catWash + 1]).toBe(0);
    expect(data[u.catTurn + 1]).toBeLessThan(-.3);
    expect(data[u.catRig + 1]).toBeLessThan(-.29);
  });

  it('can interrupt a lick without catching the tongue between the lips', () => {
    const { tick, data, cat, pet } = visit();
    pet.begin(0, 0, false);
    let at = Infinity, brushes = 0;
    for (let k = 0; k <= 6 * 120; k++) {
      const t = k / 120;
      tick(t);
      if (cat.rest.lick) {
        at = t;
        expect(pet.begin(t, 1, false)).toBe(true);
      }
      if (cat.rest.brush) brushes++;
      if (t - at >= .06 && t - at <= .094) {
        expect(cat.rest.jaw).toBeGreaterThan(.14);
        expect(cat.rest.tongue).toBeLessThan(.57);
      }
      if (t - at > .124) expect(data[u.catMouth + 3]).toBeCloseTo(.054);
      if (t - at > .21) expect(data[u.catMouth]).toBe(0);
      if (t - at > .34) expect(cat.rest.weight).toBe(0);
    }
    expect(at).toBeLessThan(5.21);
    expect(brushes).toBe(0);
    expect(data[u.catWash]).toBeGreaterThan(.9);
    expect(data[u.catWash + 1]).toBe(0);
    tick(6.01, true, true);
    expect([...data.slice(u.catWash, u.catWash + 4)]).toEqual([0, 0, 0, 0]);
  });

  it.each([-1, 1])('notices a sideways shift toward side %i after settling, then sleeps again', side => {
    const { tick, cat, data } = visit();
    let lids = 0, lift = 0, turn = 0, purrs = 0;
    for (let k = 0; k < 18 * 60; k++) {
      const t = k / 60;
      const angle = side * Math.min(.61, .91 * Math.max(0, t - 13));
      const eye: Vec = [-.072 - .26 * Math.sin(angle), .779, -2.691 + .26 * Math.cos(angle)];
      const pose = { eye, pitch: -.34, yaw: angle };
      tick(t, true, false, 28, pose);
      if (cat.purr) purrs++;
      if (t < 13) continue;
      lids = Math.max(lids, data[u.catPose + 2]!);
      lift = Math.max(lift, data[u.catPose + 1]!);
      turn = Math.max(turn, side * cat.rest.ear);
      if (t > 15.5) expect(data[u.catPose + 2]).toBe(0);
    }
    expect(purrs).toBe(1);
    expect(turn).toBeGreaterThan(.27);
    expect(lids).toBeGreaterThan(.27);
    expect(lids).toBeLessThan(.55);
    expect(lift).toBeGreaterThan(.09);
    expect(lift).toBeLessThan(.15);
  });

  it.each([12, 60, 144])('leans in, takes two unequal sniffs and relaxes at %i Hz', fps => {
    const { cat, tick, data } = visit();
    const nose = { ...watch, eye: [-.113, .795, -2.451] as Vec };
    const sounds: number[] = [];
    let fan = 0, push = 0, first = 0, second = 0;
    for (let k = 0; k < 17 * fps; k++) {
      const t = k / fps;
      const position = t < 4 ? watch : nose;
      tick(t, true, false, 28, position);
      if (cat.scent.sound) sounds.push(cat.scent.sound);
      if (t < 4) expect(cat.scent.reach).toBe(0);
      if (t < 4.8) first = Math.max(first, cat.scent.inhale);
      else second = Math.max(second, cat.scent.inhale);
      fan = Math.max(fan, data[u.catPinna + 2]!);
      push = Math.max(push, data[u.catPoise + 2]!);
      tick(t, true, false, 28, position);
      expect(cat.scent.sound).toBe(0);
    }
    expect(sounds).toEqual([1, 2]);
    expect(first).toBeGreaterThan(second);
    expect(second).toBeGreaterThan(.56);
    expect(push).toBeGreaterThan(.018);
    expect(fan).toBeGreaterThan(.9);
    expect(cat.scent.reach).toBe(0);
  });

  it('lets contact take priority over a second sniff', () => {
    const { cat, pet, tick } = visit();
    const nose = { ...watch, eye: [-.113, .795, -2.451] as Vec };
    const sounds: number[] = [];
    for (let k = 0; k < 360; k++) {
      const t = k / 60;
      if (k === 280) pet.begin(t, 0, false);
      tick(t, true, false, 28, t < 4 ? watch : nose);
      if (cat.scent.sound) sounds.push(cat.scent.sound);
    }
    expect(sounds).toEqual([1]);
    expect(pet.pressure).toBeGreaterThan(0);
    expect(cat.scent.head).toBe(0);
  });

  it('retracts before the next hand reaches the cheek and never replays a cut or muted gesture', () => {
    const { cat, pet, tick, data } = visit();
    for (let k = 0; k <= 630; k++) tick(k / 60);
    expect(cat.rest.contact).toBe(1);
    expect(pet.begin(10.5, 1, false)).toBe(true);
    let lands = 0;
    for (let k = 0; k <= 60; k++) {
      tick(10.5 + k / 60);
      if (cat.rest.land) lands++;
      if (data[u.catReach]! > .03) expect(pet.extend).toBeLessThan(.55);
      if (k >= 20) expect(cat.rest.weight).toBe(0);
    }
    expect(lands).toBe(1);
    tick(11.52, false);
    tick(11.75, false);
    tick(11.96, false);
    expect(pet.completed).toBe(-Infinity);
    tick(19);
    expect(cat.rest.weight).toBe(0);
    for (let k = 0; k < 106; k++) tick(19 + k * .1);
    expect(cat.rest.contact).toBe(1);
    tick(29.51, true, true);
    expect(cat.rest.weight).toBe(0);
    expect(data[u.catReach]).toBe(0);
    expect(cat.rest.brush || cat.rest.land).toBe(false);
    tick(2);
    expect(cat.rest.weight).toBe(0);
  });
});
