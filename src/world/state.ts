import { clamp, range, random, desk, type Vec } from './space';

export const locations = {
  counter: [-3.414, 0.943, 0.43] as Vec,
  desk: desk(-0.728, 0.803, 0.135),
  sill: [-0.66, 0.573, -2.808] as Vec,
  hand: [0, -6, 0] as Vec,
};
export type Place = keyof typeof locations;
export type Order = 'homes' | 'rail';
export type Phase =
  'idle' | 'compare' | 'armed' | 'wave' | 'dark' | 'recover' | 'held' | 'restored' | 'retained';
export const stations = ['Deck  /  Night tapes', 'WNY  /  Upstairs', 'Metro East  /  Dispatch', 'Off'];
export const antialiasModes = ['off', 'fxaa', 'high'] as const;
export type Antialias = (typeof antialiasModes)[number];
export const blindPositions = ['OPEN', 'HALF', 'CLOSED'] as const;

export function adjustBlinds(s: Flat, direction = 1) {
  const index = (Math.round(s.blinds * 2) + direction + blindPositions.length) % blindPositions.length;
  s.blinds = index / 2;
  return blindPositions[index]!;
}

export function adjustLight(s: Flat, direction: number) {
  s.roomLight = clamp(s.roomLight + direction * 10, 0, 100);
}

export function apartment() {
  return {
    time: 0,
    // The first service is already rolling into Metro East at 02:14.
    rail: 4.8,
    seed: 417,
    lamp: true,
    roomLight: 100,
    blinds: 0,
    radio: 0,
    phones: false,
    cup: 'counter' as Place,
    ring: 'counter' as Place,
    ringAt: -200,
    brew: -1,
    stamp: '',
    sips: 0,
    cold: false,
    poured: -300,
    anchor: '',
    gap: '',
    sleep: false,
    delivery: '',
    output: 'screen',
    rule: '',
    dot: true,
    capture: true,
    economy: false,
    antialias: 'fxaa' as Antialias,
    sensitivity: 1,
    fov: 60,
    instant: false,
    platform: false,
    amber: false,
    order: 'homes' as Order,
    phase: 'idle' as Phase,
    elapsed: 0,
    pending: 0,
    morning: '',
    witness: false,
    used: false,
    clues: [] as string[],
  };
}
export type Flat = ReturnType<typeof apartment>;
export function normalizeFlat(raw: unknown) {
  const s = apartment();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  for (const k of [
    'lamp',
    'cold',
    'phones',
    'dot',
    'capture',
    'economy',
    'instant',
    'platform',
    'amber',
    'sleep',
    'witness',
    'used',
  ] as const)
    if (typeof r[k] === 'boolean') s[k] = r[k];
  const num = (k: keyof Flat, min: number, max: number) =>
    typeof r[k] === 'number' && Number.isFinite(r[k]) ? clamp(r[k], min, max) : (s[k] as number);
  for (const k of ['time', 'brew', 'poured', 'ringAt'] as const) s[k] = num(k, -300, 1e8);
  s.time = Math.max(0, s.time);
  s.rail = num('rail', 0, 63) % 63;
  s.seed = Math.floor(num('seed', 1, 99999));
  s.roomLight = Math.round(num('roomLight', 0, 100));
  if (antialiasModes.some((mode) => mode === r.antialias)) s.antialias = r.antialias as Antialias;
  s.blinds = num('blinds', 0, 1);
  s.radio = Math.floor(num('radio', 0, 3));
  s.sips = Math.floor(num('sips', 0, 4));
  s.elapsed = num('elapsed', 0, 90);
  s.pending = Math.floor(num('pending', 0, 18));
  s.fov = num('fov', 44, 82);
  s.sensitivity = num('sensitivity', 0.25, 3);
  for (const k of ['stamp', 'anchor', 'gap', 'rule'] as const)
    if (typeof r[k] === 'string') s[k] = r[k].slice(0, 200);
  for (const k of ['cup', 'ring'] as const)
    if (typeof r[k] === 'string' && Object.hasOwn(locations, r[k])) s[k] = r[k] as Place;
  if (r.order === 'rail') s.order = r.order;
  if (r.output === 'lamp' || r.output === 'pager') s.output = r.output;
  if (r.delivery === 'tape' || r.delivery === 'awake') s.delivery = r.delivery;
  if (r.morning === 'phase-zero' || r.morning === 'glass-house' || r.morning === 'sudo-su-0x00')
    s.morning = r.morning;
  const phases: Phase[] = ['compare', 'armed', 'wave', 'dark', 'recover', 'held', 'restored', 'retained'];
  if (phases.includes(r.phase as Phase)) s.phase = r.phase as Phase;
  if (Array.isArray(r.clues))
    s.clues = r.clues.filter((v): v is string => typeof v === 'string' && v.length <= 60).slice(0, 90);
  return s;
}
export function climate(seed: number, t: number) {
  const i = Math.floor(t / 71),
    f = range(t % 71, 36, 71);
  const sample = (k: number) => {
    const rng = random(seed + Math.imul(k, 2874931)),
      v = rng();
    return [
      v < 0.09 ? 0.035 : v > 0.93 ? 1 : 0.73 + rng() * 0.24,
      0.47 + rng() * 0.513,
      (rng() - 0.5) * 0.49,
    ] as Vec;
  };
  const a = sample(i),
    b = sample(i + 1);
  const rain = a[0] + (b[0] - a[0]) * f;
  return [
    rain,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
    Math.max(rain, 0.58 + (a[0] + (b[0] - a[0]) * range(t % 71, 50, 71)) * 0.39),
  ];
}
export function trains(t: number) {
  const p = t % 63;
  return p < 7 ? -28 * (1 - p / 7) ** 2 : p < 14 ? 0 : Math.min(68, 0.54 * (p - 14) ** 2);
}
export function lights(s: Flat) {
  if (s.phase === 'retained') return [1, 0, 1, 1];
  if (!['wave', 'dark', 'recover', 'held'].includes(s.phase)) return [1, 1, 1, 1];
  if (s.phase === 'wave') return [4, 5.7, 0.5, 7.36].map((t) => 1 - range(s.elapsed, t, t + 0.62));
  const k = s.phase === 'held' ? 1 : s.phase === 'recover' ? range(s.elapsed, 0, 5) : 0;
  return [s.order === 'rail' ? k : 0, s.order === 'homes' ? k : 0, 0, k];
}
export function advance(s: Flat, dt: number) {
  s.time += dt;
  // Hold the arriving service on the viaduct. Let it coast into the station before
  // stopping, then release the same carriages at the start of rail recovery.
  if (s.phase === 'wave') {
    if (s.rail < 7) s.rail = Math.min(7, s.rail + dt * 1.72);
    else if (s.rail > 14) s.rail = s.rail >= 24 ? 0 : s.rail + dt * 2.7;
    else s.rail = 13.45;
  } else if (lights(s)[0]! > 0) {
    if (s.phase === 'recover' && s.order === 'rail' && s.rail >= 7 && s.rail < 13.45) s.rail = 13.45;
    s.rail = (s.rail + dt) % 63;
  }
  if (s.phase === 'dark') s.elapsed = Math.min(90, s.elapsed + dt);
  if (s.phase === 'wave' || s.phase === 'recover') {
    s.elapsed += dt;
    if (s.phase === 'wave' && s.elapsed >= 8.25) {
      s.phase = 'dark';
      s.elapsed = 0;
      return true;
    }
    if (s.phase === 'recover' && s.elapsed >= 5) {
      s.phase = 'held';
      s.elapsed = 0;
      return true;
    }
  }
  return false;
}
