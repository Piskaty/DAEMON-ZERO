import { describe, expect, it } from 'vitest';
import { Atlas, Fx, M, Mesh, stride } from '../world/mesh';
import { lanternStand } from '../world/projector';
import { add, fan, fanAngle, pick, rotate, sub, type Vec } from '../world/space';
import { apartment, normalizeFlat } from '../world/state';
import { coffee, sip } from '../world/story';
import { airPeriod, bladeCount, breezeAt, fanRPM, shaftExposure, Ventilator } from '../world/ventilator';
import {
  airborneDust, coffeeSteam, fanRadius, rotorExposure, steamParcels, telltale, vaneSweep, vaneWidth,
} from '../world/ventilatorMesh';
import { targets } from '../world/walk';

const inJet = (distance: number, side = 0) => add(fan, rotate([side, -.117, distance], fanAngle));

describe('window fan', () => {
  it('sweeps the actual rolled brass edges without crossing the guard or aliasing a full turn', () => {
    const b = new Mesh(new Atlas(false));
    rotorExposure(b);
    const data = b.data, period = 2 * Math.PI / bladeCount;
    const exposure = fanRPM * bladeCount / 60 * shaftExposure;
    expect(exposure).toBeGreaterThan(.9);
    expect(exposure).toBeLessThan(1);
    expect(b.closed.length).toBeLessThan(900);
    let rim = 0;
    for (let i = 0; i < data.length; i += stride) {
      const world: Vec = [data[i]!, data[i + 1]!, data[i + 2]!];
      const [x, y, z] = rotate(sub(world, fan), -fanAngle);
      const u = data[i + 6]!, v = data[i + 7]!;
      const r = Math.hypot(x, y), width = Math.sin(u * period) * r;
      const t = Math.min(1, (r * Math.cos(u * period) - fanRadius(0)) / (fanRadius(1) - fanRadius(0)));
      const direction = v * period + vaneSweep(t);
      if (data[i + 11] !== M.Halo || data[i + 12] !== Fx.Fan) throw Error('Wrong exposure pass');
      if (!(u >= 0 && u < .5 && Math.abs(width - vaneWidth(t)) < 1e-7 &&
        Math.abs(Math.cos(direction) * r - x) + Math.abs(Math.sin(direction) * r - y) < 1e-7))
        throw Error('Blade profile and swept area diverged');
      if (!(z + width * .36 < .032 && z - width * .49 > -.024)) throw Error('Guard collision');
      rim = Math.max(rim, r);
    }
    expect(rim).toBeCloseTo(.15, 6);
  });

  it('can be reached independently of the adjacent glass, projector and sill', () => {
    const aim = (eye: Vec, point: Vec) => {
      const [x, y, z] = sub(point, eye);
      return pick({ eye, yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }, targets);
    };
    const eye: Vec = [-1.086, 1.52, -1.927];
    expect(aim(eye, fan)).toBe('fan');
    expect(aim(eye, [-1.185, .615, -2.626])).toBe('fan');
    expect(aim(eye, [-.66, .657, -2.77])).toBe('sill');
    expect(aim(eye, [-1.216, 1.467, -2.94])).toBe('window');
    expect(aim(eye, lanternStand)).toBe('projector');
    expect(aim([-1.086, 1.52, -.607], fan)).toBe('');
  });

  it.each([8, 30, 60, 120])('integrates blade position through power loss and restart at %i Hz', hz => {
    const rotor = new Ventilator();
    for (let i = 0; i < hz; i++) rotor.advance(1 / hz, false);
    const coast = Math.exp(-1 / 1.28);
    expect(rotor.speed).toBeCloseTo(coast, 9);
    expect(rotor.button).toBe(1);
    expect(rotor.travel).toBeCloseTo(1.28 * (1 - coast), 9);
    for (let i = 0; i < hz; i++) rotor.advance(1 / hz, true);
    expect(rotor.speed).toBeCloseTo(1 + (coast - 1) * Math.exp(-1 / .41), 9);
    const tau = Math.PI * 2;
    expect(rotor.angle).toBeCloseTo((-rotor.travel * tau * fanRPM / 60) % tau, 9);
    rotor.on = false;
    const angle = rotor.angle;
    rotor.advance(0, true);
    expect(rotor.angle).toBe(angle);
    rotor.advance(1, true);
    expect(rotor.button).toBeLessThan(.0001);
    expect(rotor.speed).toBeGreaterThan(.1);
    rotor.advance(120, true);
    expect(rotor.speed).toBeLessThan(.0001);
    rotor.on = true;
    rotor.advance(100, true);
    expect(rotor.travel).toBeLessThan(airPeriod);
    expect(rotor.angle).toBeGreaterThanOrEqual(-tau);
  });

  it('cools only the current pour, retaining the mechanical switch and extra cooling across saves', () => {
    expect(normalizeFlat({})).toMatchObject({ fanOn: true, windChill: 0 });
    expect(normalizeFlat({ fanOn: 2, windChill: NaN })).toMatchObject({ fanOn: true, windChill: 0 });
    expect(normalizeFlat({ windChill: 900 }).windChill).toBe(110);
    const rotor = new Ventilator(), s = apartment();
    expect(breezeAt(inJet(-.5))).toBe(0);
    expect(breezeAt(inJet(.35))).toBeGreaterThan(breezeAt(inJet(1)));
    expect(breezeAt(inJet(.35))).toBeGreaterThan(10 * breezeAt(inJet(.35, .57)));
    rotor.cool(10, s, inJet(.35));
    expect(s.windChill).toBe(0);
    coffee(s, 'counter', '02:17');
    s.time = 7;
    coffee(s, 'counter', '02:17');
    coffee(s, 'counter', '02:17');
    rotor.cool(32, s, inJet(.35));
    expect(s.windChill).toBeGreaterThan(18);
    expect(s.poured).toBe(7);
    s.time = 103;
    s.fanOn = false;
    const restored = normalizeFlat(s);
    expect(restored.fanOn).toBe(false);
    expect(sip(restored)).toBe('Stone cold.');
    while (s.sips) sip(s);
    coffee(s, 'counter', '02:18');
    coffee(s, 'counter', '02:18');
    s.time += 7;
    coffee(s, 'counter', '02:18');
    expect(s.windChill).toBe(0);
    expect(s.sips).toBe(4);
  });

  it('keeps every card centred when its corners are turned to the lens', () => {
    const b = new Mesh(new Atlas(false));
    airborneDust(b);
    const data = b.data;
    let moving = 0, projection = 0;
    for (let i = 0; i < data.length; i += stride * 4) {
      if (data[i + 11] !== M.Motes) throw Error('Wrong mote material');
      if (data[i + 12] === Fx.FanDust) {
        if (data[i + 1]! < 0) moving++;
        else projection++;
      }
      for (let j = 0; j < 2; j++) {
        const centre = data[i + j]! - .5 * data[i + j + 6]!;
        for (let q = 1; q < 4; q++) {
          const k = i + stride * q + j;
          if (Math.abs(data[k]! - .5 * data[k + 6]! - centre) > 1e-8) throw Error('Drifting particle centre');
        }
      }
    }
    expect(moving).toBeGreaterThan(100);
    expect(projection).toBeGreaterThan(300);
    expect(b.closed.length).toBeLessThan(1000);
    const props = new Mesh(new Atlas(false));
    telltale(props);
    coffeeSteam(props);
    expect(props.closed.length).toBeLessThan(150);
    const data2 = props.data;
    const sources = new Set<number>();
    for (let i = 0; i < data2.length; i += stride * 4) {
      if (data2[i + 11] !== M.Steam) continue;
      const tag = data2[i + 2]!;
      expect(Math.abs(tag)).toBeLessThan(1);
      expect(Math.abs(tag)).toBeGreaterThan(0);
      sources.add(tag);
      for (let k = 1; k < 4; k++) expect(data2[i + stride * k + 2]).toBe(tag);
    }
    expect(sources.size).toBe(steamParcels * 2);
    expect([...sources].filter(x => x > 0).length).toBe(steamParcels);
  });
});
