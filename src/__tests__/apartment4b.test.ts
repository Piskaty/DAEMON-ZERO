import { describe, it, expect } from 'vitest';
import { GameEngine } from '../game/store';
import { computeGridMetrics, gridAtScale } from '../tui/grid';
import { normalizeSaveState } from '../game/saveState';
import {
  approach,
  bearings,
  direction,
  bounds,
  collide,
  desk,
  focus,
  forward,
  headset,
  restingChair,
  add,
  sub,
  pick,
  range,
  seat,
  speaker,
  start,
  tubeRect,
  tubeSize,
  type Pose,
  type Target,
  type Vec,
} from '../world/space';
import { targets } from '../world/walk';
import { Mesh, Fx, M, stride, type Atlas } from '../world/mesh';
import { advance, apartment, climate, lights, normalizeFlat, trains } from '../world/state';
import {
  civic,
  codaKey,
  coffee,
  delivery,
  hasCoda,
  home,
  memory,
  missing,
  order,
  sip,
  verified,
  witness,
} from '../world/story';

const startGame = (startMissionId = 'm01-shift-zero') =>
  new GameEngine({ persist: false, skipBoot: true, startMissionId });
const pose = (eye: Pose['eye']): Pose => ({ eye, yaw: 0, pitch: 0 });
describe('4B camera and room controls', () => {
  it('supersamples the CRT without shrinking text or lifting the device pixel ratio cap', () => {
    const w = tubeSize.width * 1000, h = tubeSize.height * 1000;
    const eco = gridAtScale(w, h, 2);
    const full = gridAtScale(w, h, 4);
    expect(eco).toMatchObject({ cols: 95, rows: 30, pixelW: 1330, pixelH: 864 });
    expect(full).toMatchObject({ cols: eco.cols, rows: eco.rows, pixelW: 2660, pixelH: 1728 });
    expect(computeGridMetrics(w, h, 4).dpr).toBe(2);
  });
  it('lines up from either approach, settles on the cushion and is reversible across the final frames', () => {
    for (const from of [start(), { ...start(), eye: desk(1.19, 1.52, 1.2), yaw: 6.25 }]) {
      expect(approach(from, 0)).toEqual(from);
      expect(approach(from, 1.23).eye).toEqual(seat().eye);
      const dest = approach(from, 2.05);
      expect(dest.eye).toEqual(focus().eye);
      expect(forward(dest)[2]).toBeCloseTo(forward(focus())[2]);
      let last = 0;
      for (let i = 10; i >= 0; i--) {
        const t = 2.05 - i / 60,
          rectification = range(t, 1.67, 2.05);
        expect(rectification).toBeGreaterThan(last);
        const a = approach(from, t),
          b = approach(from, t - 1 / 60);
        expect(Math.hypot(...a.eye.map((v, k) => v - b.eye[k]!))).toBeLessThan(0.017);
        last = rectification;
      }
      expect(last).toBe(1);
    }
  });
  it.each([
    [1280, 720],
    [1920, 1080],
    [440, 810],
    [2560, 1080],
  ])('maps the active tube to native pixels at %i by %i', (w, h) => {
    const scale = tubeRect(w / h);
    expect((scale[0]! / scale[1]!) * (tubeSize.width / tubeSize.height)).toBeCloseTo(w / h);
    for (const i of [0, 1])
      for (const uv of [0, 0.333, 1]) {
        const tube = (uv - 0.5) * scale[i]! + 0.5;
        const screen = (tube * 2 - 1) / scale[i]!;
        expect((screen + 1) / 2).toBeCloseTo(uv, 9);
      }
  });
  it('keeps the boot and the free end of the speaker lead attached as the cable bends', () => {
    const mesh = new Mesh({} as Atlas);
    mesh.fx = Fx.Lead;
    mesh.curve([0, 1, 0], [0.1, 0, 0.2], [0.4, 0, 0.5], 0.005, 0, M.Leather, 12);
    const sections = new Map<number, number>();
    for (let i = 0; i < mesh.data.length; i += stride) {
      const t = mesh.data[i + 7]!;
      sections.set(t, (sections.get(t) ?? 0) + 1);
    }
    expect([...sections.keys()]).toEqual(Array.from({ length: 13 }, (_, i) => i / 12));
    expect(sections.get(0)).toEqual(sections.get(1));
    expect(sections.get(0.5)).toEqual(2 * sections.get(0)!);
  });
  it('guides a player past the sill and blinds and takes the shortest turn after a full rotation', () => {
    const centre = pose([0.1, 1.52, -2.67]);
    expect(direction(start(), bearings[0]!.point)).toContain('pane');
    expect(direction(start(), bearings[4]!.point)).toContain('glass');
    expect(direction(centre, bearings[0]!.point)).toBe('Left · Down');
    expect(direction({ ...centre, yaw: Math.PI * 2 }, bearings[3]!.point)).toBe('Right · Up');
    expect(direction(centre, bearings[4]!.point)).toBe('Up');
  });
  it('picks either earcup over the armrest without stealing the seat or backrest action', () => {
    const aim = (eye: Vec, point: Vec) => {
      const [x, y, z] = sub(point, eye);
      return pick({ eye, yaw: Math.atan2(x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }, targets);
    };
    const side: Vec = [0.41, 1.52, -1.34];
    const rear: Vec = [1.54, 1.52, 0.04];
    expect(pick(seat(), targets)).toBe('terminal');
    for (const eye of [side, rear]) {
      for (const cup of [-0.103, 0.103]) {
        const centre = add(headset, [0, 0, cup]);
        expect(aim(eye, restingChair(...centre))).toBe('phones');
      }
      expect(aim(eye, restingChair(0, 0.52, 0.912))).toBe('sit');
      expect(aim(eye, restingChair(0, 0.74, 1.12))).toBe('sit');
    }
    // The front cup now sits on this sight line from the armrest side.
    const upperBack = restingChair(0, 0.92, 1.18);
    expect(aim(side, upperBack)).toBe('phones');
    expect(aim(rear, upperBack)).toBe('sit');
    expect(aim([0.842, 1.52, -0.425], [1.193, 1.005, -0.72])).toBe('phones');
  });
  it('picks the nearest visible interaction with finite reach and solid furniture', () => {
    const hit = (z: number, reach = 2): Target => ({
      ...bounds([0, 1.5, z], [0.2, 0.2, 0.2]),
      id: String(z),
      reach,
    });
    expect(pick(pose([0, 1.5, 0]), [hit(-1.5), hit(-1)])).toBe('-1');
    expect(pick(pose([0, 1.5, 0]), [hit(-1.5, 0.9)])).toBe('');
    expect(pick(pose([0, 1.5, 0]), [hit(1)])).toBe('');
    expect(
      pick(pose([-2.89, 0.8, -1]), [
        { ...bounds([-2.89, 0.8, -2.62], [0.1, 0.1, 0.1]), reach: 2, id: 'behind chair' },
      ]),
    ).toBe('');
    expect(pick(speaker(), targets)).toBe('plug');
    expect(pick({ eye: [-2.42, 1.5, 0.86], pitch: -0.25, yaw: -Math.PI / 2 }, targets)).toBe('maker');
    expect(collide([0, 1.5, -4])[2]).toBe(-2.67);
    expect(collide(desk(0.3, 1.52, 0.38))).not.toEqual(desk(0.3, 1.52, 0.38));
  });
});
describe('apartment memories and time', () => {
  it('migrates old v1 saves and bounds untrusted locations, timing, light choices and outputs', () => {
    expect(normalizeSaveState({ version: 1 }).apartment).toEqual(apartment());
    const s = normalizeFlat({
      phase: 'complete',
      morning: 'exec',
      time: Infinity,
      seed: -1,
      blinds: 4,
      cup: 'toString',
      radio: 9,
      ring: 'constructor',
      output: 'eval',
      sips: NaN,
      clues: [null, 'a', 'x'.repeat(200)],
      rail: 1234,
    });
    expect(s).toMatchObject({
      phase: 'idle',
      morning: '',
      time: 0,
      seed: 1,
      blinds: 1,
      cup: 'counter',
      radio: 3,
      ring: 'counter',
      output: 'screen',
      sips: 0,
      clues: ['a'],
      rail: 0,
    });
  });
  it('continues the same weather after reload without popping at a weather boundary', () => {
    const s = apartment();
    advance(s, 70.999);
    const a = climate(s.seed, s.time);
    const restored = normalizeFlat(JSON.parse(JSON.stringify(s)));
    expect(climate(restored.seed, restored.time)).toEqual(a);
    advance(restored, 0.003);
    climate(restored.seed, restored.time).forEach((v, i) => expect(v).toBeCloseTo(a[i]!, 5));
    expect(climate(s.seed, 146)).not.toEqual(a);
  });
  it('can walk away while brewing, carry and leave a cup, then find it cold after the gap', () => {
    const g = startGame('m06-clean-hands'),
      s = home(g.night);
    expect(coffee(s, 'counter', '01:17')).toContain('filter');
    advance(s, 5);
    expect(coffee(s, 'counter', '01:17')).toContain('Still');
    advance(s, 2);
    coffee(s, 'counter', '01:17');
    coffee(s, 'counter', '01:17');
    expect(sip(s)).toContain('Hot');
    coffee(s, 'sill', '01:17');
    s.radio = 2;
    s.blinds = 0.5;
    verified(g.night);
    const first = memory(s);
    expect(first).toContain('on the sill');
    g.loadMission('m08-race-window');
    s.radio = 3;
    verified(g.night);
    expect(s.anchor).toBe(first);
    expect(missing(g.night)).toContain('damp ring');
    expect(missing(g.night)).toContain('Dispatch');
    const restored = startGame();
    expect(restored.importSaveBase64(g.exportSaveBase64())).toBe(true);
    const copy = home(restored.night);
    expect(copy.cup).toBe('sill');
    expect(copy.cold).toBe(true);
    coffee(copy, 'sill', '04:17');
    expect(sip(copy)).toContain('cold');
  });
  it('does not make up a cup, a player action or a missing call', () => {
    const g = startGame();
    g.night.tick(18.12);
    const calls = g.comms.filter((m) => m.text.includes(g.night.call![1]));
    expect(calls).toHaveLength(1);
    g.night.tick(6);
    expect(g.comms.filter((m) => m.text === calls[0]!.text)).toHaveLength(1);
    g.loadMission('m08-race-window');
    verified(g.night);
    expect(missing(g.night)).not.toMatch(/mug|damp ring/i);
    expect(missing(startGame('m09-missing-hours').night)).toContain('03:11');
  });
  it.each([true, false])('keeps only the first delivery account, asleep = %s', (asleep) => {
    const g = startGame('m12-who-is-0x00');
    expect(delivery(g.night, asleep)).toBe('');
    g.missionCompleted = true;
    expect(delivery(g.night, asleep)).not.toBe('');
    expect(delivery(g.night, !asleep)).toBe('');
    expect(home(g.night).delivery).toBe(asleep ? 'tape' : 'awake');
  });
  it('shares watch costs, uses threshold edges, and rearms only after the rule clears', () => {
    const g = startGame('m06-clean-hands'),
      n = g.night,
      s = home(n),
      name = 'pulse.watch';
    const calls: string[] = [];
    n.onOutput = (name, test) => calls.push(name + String(test));
    n.routeMonitor(name);
    expect(s.rule).toBe('');
    n.archive(name, 'watch trace >= 30 every 2s');
    expect(n.monitor(name)).toBe(true);
    const budget = n.usage;
    for (const mode of ['lamp', 'pager', 'screen']) {
      n.routeMonitor(name);
      expect(s.output).toBe(mode);
      expect(n.usage).toEqual(budget);
    }
    g.applyTrace(35);
    n.tick(2.1);
    n.tick(2.1);
    expect(calls).toEqual([name + 'false']);
    g.defense.trace = 0;
    n.tick(2.1);
    g.applyTrace(35);
    n.tick(2.1);
    expect(calls).toHaveLength(2);
    expect(n.samples.get(name)?.history).toHaveLength(5);
  });
});
describe('Borrowed Light', () => {
  it('does not arm on starter code, evidence, replayed messages or a forged pending field', () => {
    const g = startGame('m15-containment-breach');
    const n = g.night,
      s = home(n);
    n.open('network');
    n.open('room');
    civic(n);
    expect(g.checkObjectivesProgress()).toBe(false);
    expect(order(s, '1')).toBe(false);
    s.pending = 15;
    s.phase = 'compare';
    expect(codaKey(n, '2')).toBe(false);
    const next = startGame();
    expect(next.importSaveBase64(g.exportSaveBase64())).toBe(true);
    expect(hasCoda(next.night)).toBe(false);
    expect(home(next.night).pending).toBe(0);
  });
  it('discards forged light groups and restores older completed landmarks without replaying them', () => {
    const raw = normalizeSaveState({
      version: 1,
      apartment: {
        phase: 'held',
        rule: 'forgotten.watch',
        witness: true,
        pending: 15,
        morning: 'glass-house',
      },
    });
    expect(raw.apartment).toMatchObject({ phase: 'idle', rule: '', witness: false, pending: 0, morning: '' });
    const old = normalizeSaveState({
      version: 1,
      completedMissions: { 'm01-shift-zero': { completed: true } },
    });
    expect(old.apartment).toMatchObject({ platform: true, pending: 0 });
  });
  it('keeps a launched line live while away and pauses it only with the manual open', () => {
    const g = startGame('m05-the-wire'),
      n = g.night,
      pulse = g.mission.packetScenario!.intervalMs;
    n.open('room');
    g.tick(pulse);
    expect(g.packetBus.totalTicks).toBe(0);
    n.launch();
    n.open('room');
    g.tick(pulse);
    expect(g.packetBus.totalTicks).toBe(1);
    g.modal = 'help';
    g.tick(pulse * 5);
    expect(g.packetBus.totalTicks).toBe(1);
    g.modal = 'none';
    g.tick(pulse);
    expect(g.packetBus.totalTicks).toBe(2);
  });
  it('lets the player keep the lease without a changeover', () => {
    const s = apartment();
    s.pending = 15;
    s.phase = 'compare';
    expect(order(s, '3')).toBe(true);
    advance(s, 40);
    expect(lights(s)).toEqual([1, 0, 1, 1]);
    expect(order(s, '1')).toBe(false);
  });
  it.each(['homes', 'rail'] as const)(
    'holds at full dark, restores %s first and carries a distinct lead into FORK',
    (first) => {
      const g = startGame('m15-containment-breach'),
        n = g.night,
        s = home(n);
      g.missionCompleted = true;
      g.modal = 'debrief';
      verified(n);
      const key = first === 'homes' ? '1' : '2';
      expect(codaKey(n, 'enter')).toBe(false);
      expect(codaKey(n, key)).toBe(true);
      expect(codaKey(n, 'escape')).toBe(true);
      expect(s.phase).toBe('compare');
      codaKey(n, key === '1' ? '2' : '1');
      codaKey(n, 'enter');
      advance(s, 0.48);
      expect(lights(s)).toEqual([1, 1, 1, 1]);
      advance(s, 1.2);
      expect(lights(s)).toEqual([1, 1, 0, 1]);
      for (let i = 0; i < 217; i++) advance(s, 1 / 60);
      expect(lights(s)).toEqual([0, 1, 0, 1]);
      for (let i = 0; i < 190; i++) advance(s, 1 / 60);
      expect(s.phase).toBe('dark');
      expect(lights(s)).toEqual([0, 0, 0, 0]);
      expect(coffee(s, 'counter', '04:17')).toContain('no power');
      const train = trains(s.rail);
      advance(s, 160);
      expect(trains(s.rail)).toBe(train);
      expect(s.phase).toBe('dark');
      expect(witness(n)).toContain('VACANT');
      civic(n);
      expect(s.clues.filter((x) => x.includes('11F'))).toHaveLength(1);
      codaKey(n, key);
      codaKey(n, 'enter');
      expect(codaKey(n, 'enter')).toBe(false);
      for (let i = 0; i < 301; i++) advance(s, 1 / 60);
      expect(s.phase).toBe('held');
      expect(lights(s)).toEqual(first === 'homes' ? [0, 1, 0, 1] : [1, 0, 0, 1]);
      expect(trains(s.rail) > train).toBe(first === 'rail');
      expect(codaKey(n, 'enter')).toBe(true);
      g.loadMission('m17-fork');
      expect(s.clues).toContain(first === 'homes' ? '11F • Witness' : 'Dispatch • Warning');
      verified(n);
      expect(lights(s)).toEqual([1, 1, 1, 1]);
    },
  );
});
