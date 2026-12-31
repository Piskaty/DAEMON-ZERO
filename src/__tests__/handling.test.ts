import { describe, expect, it } from 'vitest';
import { Body, floorHeight } from '../world/body';
import { carafePose, carafeTravel, carry, coffeeTiming, potInto, pourJet, transferred } from '../world/carry';
import { clothes } from '../world/clothes';
import { frameFloats, offset } from '../world/frameUniforms';
import { Atlas, Fx, Mesh, stride } from '../world/mesh';
import { WalkMotion } from '../world/motion';
import { PourMotion, Reach, stance, visibleServings } from '../world/reach';
import { RestTransition, WalkRoute } from '../world/route';
import { shadowActor } from '../world/shadowActor';
import { add, chair, desk, deskAngle, pick, range, rotate, seat, sub, type Pose, type Vec } from '../world/space';
import { targets } from '../world/walk';
import { apartment, locations, normalizeFlat } from '../world/state';
import { coffee, sip } from '../world/story';

function brew() {
  const s = apartment(), motion = new PourMotion();
  coffee(s, 'counter', '02:17');
  s.time = 7;
  const previous = s.poured;
  coffee(s, 'counter', '02:17');
  motion.begin(s.time, previous);
  return { s, motion, previous };
}

describe('counter interaction', () => {
  it('clears the brewer and mug rim on the outbound and return tracks', () => {
    const data = new Float32Array(8);
    let rim = Infinity, brewer = Infinity;
    for (const poured of [0, 1]) for (let i = 0; i <= 96; i++) {
      const pose = .13 + .87 * i / 96;
      potInto(data, 0, pose, 3, 1, poured);
      carafeTravel(data, 4, pose);
      const c = data[0]!, s = data[1]!;
      // Glass, base disc, shoulder, trim and top lid in carafe coordinates.
      for (const [radius, h] of [[.117, .981], [.12, 1], [.129, 1.053],
        [.105, 1.148], [.098, 1.18], [.082, 1.185]] as const) {
        for (let j = 0; j < 52; j++) {
          const a = j * Math.PI / 26;
          const dx = radius * Math.cos(a), dz = radius * Math.sin(a) - .124;
          const x = -3.551 + dx + data[4]!;
          const y = 1.18 + c * (h - 1.18) - s * dz + data[5]!;
          const z = .99 + s * (h - 1.18) + c * dz + data[6]!;
          rim = Math.min(rim, Math.max(Math.hypot(x + 3.414, z - .43) - .055, y - 1.069));
          brewer = Math.min(brewer, Math.max(Math.abs(x + 3.63) - .214, Math.abs(y - 1.339) - .0705,
            Math.abs(z - .865) - .177));
        }
      }
    }
    expect(rim).toBeGreaterThan(.011);
    expect(brewer).toBeGreaterThan(.004);
    expect(data[4]! - 3.551).toBeCloseTo(locations.counter[0], 5);
    expect(data[6]! + .99).toBeCloseTo(locations.counter[2], 5);
  });

  it('conserves the volume emitted through the rolled spout, including the narrowing ends', () => {
    const { launch, span, radius, onset, tail } = pourJet;
    const { start, first, last } = coffeeTiming;
    let mL = 0;
    for (let i = 0; i < 1000; i++) {
      const t = (i + .5) / 1000 * span;
      const r = radius * range(t, 0, onset) * range(span - t, 0, tail);
      mL += 1e6 * Math.PI * r * r * launch * span / 1000;
      expect(transferred(start + t)).toBeCloseTo(mL / 532, 2);
      expect(transferred(start + t, true)).toBeLessThanOrEqual(transferred(start + t));
    }
    expect(mL).toBeCloseTo(532, 4);
    for (const [t, depth] of [[first - start, .256], [last - start - span, .168]] as const) {
      expect(launch * t + 4.905 * t * t).toBeCloseTo(depth, 7);
    }
  });

  it.each([8, 30, 60, 144])('sounds one lift, pour and landing in that order at %i Hz', fps => {
    const { s, motion } = brew();
    const events: string[] = [];
    for (let i = 0; i < 4 * fps; i++) {
      const now = s.time + i / fps;
      motion.advance(now, cue => events.push(cue));
      expect(motion.pose(now)).toBeCloseTo(carafePose(i / fps), 8);
    }
    expect(events).toEqual(['lift', 'pour', 'pot']);
    expect(motion.active).toBe(false);
  });

  it('starts moving immediately and sets the pot back down if leaving before the first drop', () => {
    const { s, motion, previous } = brew();
    s.time += .472;
    motion.cancel(s);
    expect(motion.mobility(s.time)).toBeGreaterThan(0);
    expect(motion.pose(s.time)).toBeCloseTo(carafePose(.472));
    expect(motion.stream(s.time + .12)).toBe(0);
    expect(s.poured).toBe(previous);
    expect(s.sips).toBe(0);
    const events: string[] = [];
    motion.advance(s.time + .165, cue => events.push(cue));
    expect(motion.mobility(s.time + .39)).toBe(1);
    motion.advance(s.time + .46, cue => events.push(cue));
    expect(events).toEqual(['pot']);
    expect(motion.active).toBe(false);
    coffee(s, 'counter', '02:18');
    expect(s.sips).toBe(4);
  });

  it('retains the partial draw through walking away, saving and taking the last sip', () => {
    const { s, motion } = brew();
    s.time += 1.24;
    motion.cancel(s);
    const drawn = transferred(1.24);
    expect(s.drawn).toBeCloseTo(drawn);
    s.time += .2;
    motion.cancel(s);
    const saved = normalizeFlat(s);
    expect(visibleServings(saved, 0)).toBeCloseTo(drawn * 4);
    coffee(saved, 'counter', '02:18');
    expect(saved.sips).toBe(2);
    sip(saved);
    expect(visibleServings(saved, 0)).toBeCloseTo(drawn * 4 - 1);
    sip(saved);
    expect(visibleServings(saved, 0)).toBe(0);
    expect(normalizeFlat({ sips: 2 })).toMatchObject({ sips: 2, shortfall: 0, drawn: 1 });
  });
});

describe('reach and weight', () => {
  it('keeps the depth-only silhouette separate from the primary clothes and under 1100 quads', () => {
    const b = new Mesh(new Atlas(false));
    b.at([-3, 1, .6], Math.PI / 2);
    shadowActor(b);
    const vertices = b.data;
    expect(vertices.length / (stride * 4)).toBeLessThan(1100);
    expect(vertices.every(Number.isFinite)).toBe(true);
    const groups = new Set<number>();
    let nose = 0, crown = 0, jaw = 0, temple = 0, shoulder = 0, hand = 0;
    for (let i = 0; i < vertices.length; i += stride) {
      const fx = vertices[i + 12]!, x = vertices[i]!, y = vertices[i + 1]!, z = vertices[i + 2]!;
      groups.add(fx);
      if (fx === Fx.Outline) {
        crown = Math.max(y, crown);
        jaw = Math.min(y, jaw);
        nose = Math.min(z, nose);
        temple = Math.max(Math.abs(x), temple);
      }
      if (fx === Fx.ShadowBody) shoulder = Math.max(shoulder, Math.abs(x));
      if (fx === Fx.ShadowL || fx === Fx.ShadowR) hand = Math.min(hand, y);
    }
    expect(groups).toEqual(new Set([Fx.Outline, Fx.ShadowL, Fx.ShadowR, Fx.ShadowBody]));
    expect(crown - jaw).toBeGreaterThan(.232);
    expect(crown - jaw).toBeLessThan(.269);
    expect(nose).toBeLessThan(-.021);
    expect(temple).toBeGreaterThan(.087);
    expect(shoulder).toBeGreaterThan(.21);
    expect(hand).toBeLessThan(-.761);
  });

  it('plants the actual sole at the audible contact and keeps it there during support', () => {
    const body = new Body(), motion = new WalkMotion();
    const input = { strafe: 0, forward: 1, turn: 0, tilt: 0, hurry: false };
    let pose: Pose = { eye: [0, 1.52, 1.2], yaw: 0, pitch: -1.42 };
    let planted: number[] = [];
    body.advance(pose, 0, 0, .76, 1, false);
    for (let i = 0; i < 110; i++) {
      pose = motion.advance(pose, input, 1 / 60, true, false, (at, side) => {
        body.plant(at, side);
        planted = [at[0], floorHeight(at), at[2]];
      });
      body.advance(pose, 1 / 60, 0, motion.stepPhase, motion.support, false);
      if (planted.length) expect((motion.support < 0 ? body.left : body.right).slice(0, 3)).toEqual(planted);
      expect(body.left[1]).toBeGreaterThanOrEqual(.001);
      expect(body.right[1]).toBeGreaterThanOrEqual(.001);
    }
    expect(planted).toHaveLength(3);
  });

  it('keeps the lap on the cushion through a turn and hides the skeleton on an independent camera cut', () => {
    const body = new Body(), data = new Float32Array(frameFloats);
    const pose = seat();
    body.advance(pose, 0, 1.23, .5, 1, false);
    body.write(data, pose);
    const hip = [...body.base], right = [...body.right];
    expect(data[offset.bodyBase + 1]).toBeCloseTo(.557);
    const looking = { ...pose, yaw: pose.yaw - 1.3 };
    body.advance(looking, .08, 1.23, .5, 1, false);
    expect(body.base).toEqual(hip);
    expect(body.right).toEqual(right);
    body.write(data, chair());
    expect(data[offset.bodyBase + 1]).toBe(0);
    expect(data[offset.bodyGait + 3]).toBe(0);
  });

  it('fits both legs, the shirt and resting arm into one opaque cloth and skin submission', () => {
    const mesh = new Mesh(new Atlas(false));
    clothes(mesh);
    expect(mesh.data.length / (stride * 4)).toBeLessThan(5600);
    expect(mesh.data.every(Number.isFinite)).toBe(true);
    const groups = new Set<number>();
    for (let i = 0; i < mesh.data.length; i += stride * 4) groups.add(mesh.data[i + 12]!);
    expect(groups).toEqual(new Set([Fx.TrouserLeft, Fx.TrouserRight, Fx.Pullover, Fx.RestHand, Fx.RestCuff]));
  });

  it('approaches within an arm length of every handle, including a seated reach', () => {
    for (const at of ['desk', 'sill', 'counter'] as const) for (const resting of [false, true]) {
      const pose = stance(at, resting);
      const yaw = at === 'desk' ? deskAngle : at === 'sill' ? 0 : -Math.PI / 2;
      const wrist = add(locations[at], rotate([.14, .051, .081], yaw));
      const shoulder = add(pose.eye, rotate([.194, -.177, .068], pose.yaw));
      expect(Math.hypot(...sub(wrist, shoulder))).toBeLessThan(.69);
    }
  });

  it('starts by moving the feet if the handle is at the far end of the use ray', () => {
    const from: Pose = { eye: [-2.07, 1.52, .38], yaw: -1.87, pitch: -.23 };
    const approach = new Reach(from, 'counter', false);
    let p = from;
    for (let i = 0; i < 120; i++) {
      const before = p;
      p = approach.advance(1 / 120, p);
      expect(Math.hypot(...sub(p.eye, before.eye)) * 120).toBeLessThan(2.61);
    }
    expect(approach.progress).toBe(1);
    expect(p.eye).toEqual(stance('counter', false).eye);
  });

  it('keeps the hip clear of the table and the mug above the lap and blanket at all gaze angles', () => {
    const s = apartment();
    s.cup = 'hand';
    s.sips = 4;
    for (const chairTime of [0, 1.23]) for (let i = -18; i <= 18; i++) {
      const p: Pose = chairTime ? seat() : { eye: [-3.117, 1.014, 1.873], yaw: .874, pitch: .115 };
      p.pitch = -1.42;
      p.yaw += i * Math.PI / 18;
      const { mug } = carry(p, s, 1, 0, chairTime, 0, false);
      expect(mug[1]).toBeGreaterThan(.67);
      if (chairTime) expect(Math.hypot(...sub(mug, p.eye))).toBeLessThan(.574);
    }
  });

  it('lets the seated and standing hand reach the coaster past the phone and lamp', () => {
    for (const eye of [seat().eye, chair().eye, stance('desk', false).eye, stance('desk', true).eye]) {
      const aim = (point: Vec, turn = 0, tilt = 0) => {
        const [x, y, z] = sub(point, eye);
        return pick({ eye, yaw: Math.atan2(x, -z) + turn, pitch: Math.atan2(y, Math.hypot(x, z)) + tilt }, targets);
      };
      expect(aim(locations.desk)).toBe('desk');
      expect(aim(desk(-.728, .928, .135))).toBe('desk');
      expect(aim(desk(-.96, 1.225, .032))).toBe('lamp');
      expect(aim(desk(-.62, 1.415, .237))).toBe('lamp');
      for (const dx of [-.03, 0, .03]) for (const dy of [-.03, 0, .03]) {
        expect(aim(desk(-.728, .866, .135), dx, dy)).toBe('desk');
        expect(aim(desk(-.553, .829, .347), dx, dy)).toBe('phone');
      }
    }
    expect(pick(seat(), targets)).toBe('terminal');
  });

  it('takes the mug and chair through weight transfer before walking to bed', () => {
    const s = apartment(), bed: Pose = { eye: [-3.117, 1.195, 1.873], yaw: .874, pitch: .115 };
    s.cup = 'hand';
    s.sips = 4;
    for (const dt of [1 / 24, 1 / 60, 1 / 144]) for (const pitch of [-1.42, .4]) {
      let p = { ...seat(), pitch };
      const move = new RestTransition(p, bed, false, 1.23);
      let mug = carry(p, s, 1, 0, move.chairTime, 0, false).mug, peak = 0, stood = false;
      for (let time = 0; time < 5 && move.progress < 1; time += dt) {
        const before = mug;
        p = move.advance(dt, false);
        mug = carry(p, s, 1, 0, move.chairTime, 0, false).mug;
        peak = Math.max(peak, Math.hypot(...sub(mug, before)) / dt);
        if (move.progress > .25 && move.progress < .5 && p.eye[1] > 1.45) stood = true;
      }
      expect(stood).toBe(true);
      expect(peak).toBeLessThan(2.78);
      expect(p).toBe(bed);
      expect(move.chairTime).toBe(0);
    }
    const leaving = new RestTransition(seat(), bed, false, 1.23);
    const p = leaving.advance(.27, false), home = chair();
    const back = new RestTransition(p, home, true, leaving.chairTime);
    expect(Math.hypot(...sub(back.advance(.01, false).eye, p.eye))).toBeLessThan(.02);
    expect(back.advance(1.2, false)).toBe(home);
    expect(new RestTransition(seat(), bed, false, 1.23).advance(.01, true)).toBe(bed);
  });

  it('does not break into a sprint en route to the desk', () => {
    const from = stance('counter', false);
    const route = new WalkRoute(from, chair());
    let previous = from.eye;
    for (let i = 0; i < 600; i++) {
      const pose: Pose = { ...from, eye: [...from.eye] };
      route.place(pose, range(i / 600, 0, 1));
      expect(Math.hypot(...sub(pose.eye, previous)) * 600 / route.duration).toBeLessThan(2.66);
      previous = pose.eye;
    }
  });
});
