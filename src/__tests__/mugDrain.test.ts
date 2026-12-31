import { describe, expect, it } from 'vitest';
import { carry } from '../world/carry';
import { frameFloats, offset } from '../world/frameUniforms';
import { basinJet, drainAngle, drained, MugDrain } from '../world/mugDrain';
import { stance } from '../world/reach';
import { gravity, strike } from '../world/sink';
import { range, type Vec } from '../world/space';
import { apartment, normalizeFlat } from '../world/state';

const { lead, flight, lip, horizontal, launch, heading, rise, tail } = basinJet;
const pose = stance('basin', false);

function held(dose = 4) {
  const s = apartment();
  s.cup = 'hand';
  s.sips = Math.ceil(dose);
  s.shortfall = s.sips - dose;
  const drain = new MugDrain(), data = new Float32Array(frameFloats);
  const sounds: string[] = [];
  let previous = 0;
  function tick(time: number, water = 0) {
    const dt = time - previous;
    previous = s.time = time;
    const save = drain.advance(s, dt, water, cue => sounds.push(cue));
    const grip = carry(pose, s, 1, 0, 0, 0, false);
    drain.pose(grip, s);
    drain.write(data, s);
    return { save, ...grip };
  }
  return { s, drain, data, tick, sounds };
}

// Independent volume estimate. Integrate chord lengths in the vertical
// plane of the handle, clipping each column at the low edge of the rim.
function volumeMl(angle: number) {
  const n = 288, tilt = Math.tan(angle);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const h = (i + .5) * 112 / n;
    const radius = 41 + h / 16;
    for (let j = 0; j < n; j++) {
      const x = (j + .5) * 96 / n - 48;
      if (h + (x + 48) * tilt <= 112 && Math.abs(x) < radius)
        sum += 2 * Math.sqrt(radius * radius - x * x);
    }
  }
  return 112 * 96 * sum / (1e3 * n * n);
}

describe('emptying a cup over the sink', () => {
  it('lets a partially full cup tip farther before the first drop', () => {
    let last = Math.PI / 2;
    for (const dose of [.018, .22, .45, 1, 1.77, 2, 3.25, 4]) {
      const angle = drainAngle(dose);
      expect(angle).toBeLessThan(last);
      expect(Math.abs(volumeMl(angle) - dose * 133)).toBeLessThan(1.4);
      last = angle;
    }
  });

  it('keeps the low lip fixed and lands the moving stream where the tap strikes', () => {
    const { tick, s, drain, data } = held();
    expect(drain.begin(s, false)).toBe(true);
    for (let i = 0; i <= 144; i++) {
      const { mug, turn } = tick(lead + i / 120);
      const c = Math.cos(drain.roll), sn = Math.sin(drain.roll);
      const reach = .048 * c + .126 * sn;
      expect(mug[0] - reach * Math.cos(turn)).toBeCloseTo(lip[0], 6);
      expect(mug[1] + .126 * c - .048 * sn).toBeCloseTo(lip[1], 6);
      expect(mug[2] - reach * Math.sin(turn)).toBeCloseTo(lip[2], 6);
      expect(data[offset.mugDrain]).toBeCloseTo(drain.roll, 6);
    }
    expect(lip[0] - flight * horizontal * Math.cos(heading)).toBeCloseTo(strike[0], 6);
    expect(lip[1] - flight * (launch + .5 * gravity * flight)).toBeCloseTo(strike[1], 6);
    expect(lip[2] - flight * horizontal * Math.sin(heading)).toBeCloseTo(strike[2], 6);
  });

  it('sweeps the mug past the inverted dish, open bowl and tap without contact', () => {
    let clearance = Infinity;
    const fixtures = [
      [-3.503, -.592, 1.0346, .068, .065],
      [-3.696, -.603, 1.0266, .063, .057],
      [-3.615, -.337, 1.368, .022, .2],
    ] as const;
    for (const dose of [4, .75]) {
      const { s, drain, tick } = held(dose);
      drain.begin(s, false);
      for (let i = 0; i <= 144; i++) {
        const { mug, turn } = tick(i / 60);
        const c = Math.cos(drain.roll), sn = Math.sin(drain.roll);
        for (let j = 0; j <= 5; j++) for (let k = 0; k < 24; k++) {
          const a = k * Math.PI / 12, radius = .048 + .007 * j / 5;
          const x = radius * Math.cos(a), y = j * .126 / 5, z = radius * Math.sin(a);
          const u = c * x - sn * y;
          const p: Vec = [mug[0] + u * Math.cos(turn) - z * Math.sin(turn),
            mug[1] + c * y + sn * x, mug[2] + u * Math.sin(turn) + z * Math.cos(turn)];
          for (const [cx, cz, top, r, h] of fixtures) {
            const gap = Math.max(p[1] - top, top - h - p[1], Math.hypot(p[0] - cx, p[2] - cz) - r);
            clearance = Math.min(clearance, gap);
          }
        }
      }
    }
    expect(clearance).toBeGreaterThan(.009);
  });

  it.each([4, 2.71, 1, .035])('integrates the tapered jet back to %f servings', dose => {
    const { tick, drain, data, s } = held(dose);
    drain.begin(s, false);
    tick(0);
    const span = data[offset.basinWash + 3]!, rate = data[offset.mugDrain + 3]!;
    let ml = 0;
    for (let i = 0; i < 960; i++) {
      const t = (i + .5) * span / 960;
      ml += rate * range(t, 0, rise) * range(span - t, 0, tail) * 1e6 * span / 960;
      if (i % 120 === 119) expect(ml / (dose * 133)).toBeCloseTo(drained((i + 1) * span / 960, span), 5);
    }
    expect(ml).toBeCloseTo(dose * 133, 3);
  });

  it.each([8, 24, 60, 144])('keeps splash, cup, stream and sound in sequence at %i Hz', fps => {
    const { tick, sounds, s, drain, data } = held();
    drain.begin(s, false);
    let saves = 0;
    for (let i = 0; i < 3 * fps; i++) {
      const t = i / fps;
      if (tick(t).save) saves++;
      if (t <= lead) expect(s.sips - s.shortfall).toBe(4);
      if (t <= lead + flight) {
        expect(s.basinFilm).toBe(0);
        expect(sounds).toEqual([]);
      }
      if (t > lead && t < lead + 1.22 + flight)
        expect(data[offset.mugDrain + 1]).toBeCloseTo(t - lead, 5);
      if (t > lead + 1.22) expect(s.sips).toBe(0);
    }
    expect(saves).toBe(1);
    expect(sounds).toEqual(['tip']);
    expect(s.basinAt - lead - flight).toBeLessThanOrEqual(1 / fps);
    expect(drain.active || drain.airborne).toBe(false);
    expect(data.every(Number.isFinite)).toBe(true);
  });

  it.each([0, .07, .6, .69, 1.14, 1.83])('retains the exact amount after cancellation at %f s', cut => {
    const { s, drain, tick, data, sounds } = held();
    drain.begin(s, false);
    const start = tick(cut);
    drain.cancel(s);
    drain.cancel(s);
    expect(tick(cut).mug).toEqual(start.mug);
    expect(data.every(Number.isFinite)).toBe(true);
    const expected = 4 * (1 - drained(cut - lead, 1.22));
    expect(drain.begin(s, false)).toBe(false);
    tick(cut + flight - .001);
    if (cut > lead) expect(data[offset.mugDrain + 1]).toBeGreaterThan(0);
    tick(cut + flight + .001);
    expect(data[offset.mugDrain + 1]).toBe(-1);
    tick(cut + .45);
    expect(drain.active).toBe(false);
    const saved = normalizeFlat(s);
    expect(saved.sips - saved.shortfall).toBeCloseTo(expected, 7);
    expect(sounds).toEqual(cut <= lead ? [] : cut >= 1.83 ? ['tip'] : ['tip', 'stop']);
    expect(drain.begin(saved, false)).toBe(expected > 0);
  });

  it('uses the tap impact, including a later wash of a saved dry mark', () => {
    const { drain, tick, s, sounds } = held(1.31);
    drain.begin(s, false);
    tick(2.9);
    const restored = normalizeFlat(s);
    expect(restored.basinFilm).toBe(1);
    expect(sounds).toEqual(['tip']);
    const after = new MugDrain();
    let saves = 0;
    for (let i = 0; i < 180; i++) {
      restored.time = 100 + i / 60;
      if (after.advance(restored, 1 / 60, i < 24 ? 0 : .84, cue => sounds.push(cue))) saves++;
      if (i < 24) expect(restored.basinFilm).toBe(1);
    }
    expect(restored.basinFilm).toBe(0);
    expect(sounds).toEqual(['tip', 'wash']);
    expect(saves).toBe(1);
    expect(normalizeFlat({}).basinFilm).toBe(0);
  });

  it('dilutes the colour of the stream with running water and skips duplicate impacts', () => {
    const fractions: number[] = [];
    for (const hz of [8, 24, 60, 144]) {
      const { drain, tick, s, sounds } = held(.47);
      drain.begin(s, false);
      for (let i = 0; i <= 2 * hz; i++) tick(i / hz, .84);
      fractions.push(s.basinFilm);
      for (let i = 2 * hz + 1; i <= 5 * hz; i++) tick(i / hz, .84);
      expect(s.basinFilm).toBe(0);
      expect(sounds).toEqual(['tip']);
    }
    expect(Math.max(...fractions)).toBeLessThan(.16);
    expect(Math.min(...fractions)).toBeGreaterThan(.015);
    expect(Math.max(...fractions) - Math.min(...fractions)).toBeLessThan(.004);
  });

  it('suppresses roll and airborne drops for reduced motion and rejects an empty or unheld cup', () => {
    const { s, drain, tick, sounds } = held();
    s.cup = 'desk';
    expect(drain.begin(s, false)).toBe(false);
    s.cup = 'hand';
    expect(drain.begin(s, true)).toBe(true);
    const original = carry(pose, s, 1, 0, 0, 0, false);
    expect(tick(0).mug).toEqual(original.mug);
    expect(drain.active || drain.airborne).toBe(false);
    expect(drain.roll).toBe(0);
    expect(s.sips).toBe(0);
    expect(s.basinFilm).toBe(1);
    expect(sounds).toEqual(['tip']);
    expect(drain.begin(s, false)).toBe(false);
  });
});
