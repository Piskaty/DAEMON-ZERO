import { clamp, range, desk, nextRandomSeed, type Vec, type Vec4 } from './space';

export const locations = {
  counter: [-3.414, 0.943, 0.43] as Vec,
  desk: desk(-0.728, 0.803, 0.135),
  sill: [-0.66, 0.573, -2.808] as Vec,
  hand: [0, -6, 0] as Vec,
};
export type Place = keyof typeof locations;
export interface CoffeeSpill {
  at: number;
  ml: number;
  from: Vec;
  to: Vec;
}
export type Order = 'homes' | 'rail';
export type Phase =
  'idle' | 'compare' | 'armed' | 'wave' | 'dark' | 'recover' | 'held' | 'restored' | 'retained';
export const stations = ['Deck  /  Night tapes', 'WNY  /  Upstairs', 'Metro East  /  Dispatch', 'Off'];
export const graphicsModes = ['eco', 'high', 'auto'] as const;
export type GraphicsMode = (typeof graphicsModes)[number];
export const antialiasModes = ['off', 'fxaa', 'high'] as const;
export type Antialias = (typeof antialiasModes)[number];
export const blindPositions = ['OPEN', 'HALF', 'CLOSED'] as const;

export function adjustGraphics(s: Flat, direction = 1) {
  const index = (graphicsModes.indexOf(s.graphics) + direction + graphicsModes.length) % graphicsModes.length;
  s.graphics = graphicsModes[index]!;
  return s.graphics;
}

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
    fanOn: true,
    roomLight: 100,
    blinds: 0,
    radio: 0,
    phones: false,
    catTrust: 0,
    cup: 'counter' as Place,
    ring: 'counter' as Place,
    ringAt: -200,
    brew: -1,
    stamp: '',
    // Photos are local binary objects. Keep just the album key in the save.
    album: '',
    framing: [0, 0, 1] as Vec,
    sips: 0,
    // Fraction of a pot drawn into the cup, and of a serving missing
    // from it. Old games always finished the pour before walking away.
    drawn: 1,
    shortfall: 0,
    spill: null as CoffeeSpill | null,
    basinFilm: 0,
    basinAt: -200,
    cold: false,
    windChill: 0,
    poured: -300,
    anchor: '',
    gap: '',
    sleep: false,
    delivery: '',
    output: 'screen',
    rule: '',
    dot: true,
    capture: true,
    graphics: 'auto' as GraphicsMode,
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
    'fanOn',
    'cold',
    'phones',
    'dot',
    'capture',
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
  // Older saves stored just the Eco toggle. Turning it off enabled adaptive scaling.
  s.graphics = graphicsModes.find((mode) => mode === r.graphics) ?? (r.economy === true ? 'eco' : 'auto');
  if (antialiasModes.some((mode) => mode === r.antialias)) s.antialias = r.antialias as Antialias;
  s.blinds = num('blinds', 0, 1);
  if (Array.isArray(r.framing) && r.framing.length === 3 && r.framing.every(Number.isFinite)) {
    const [x, y, scale] = r.framing;
    s.framing = [clamp(x, -.409, .409), clamp(y, -.54, .54), clamp(scale, .62, 1.18)];
  }
  s.radio = Math.floor(num('radio', 0, 3));
  s.sips = Math.floor(num('sips', 0, 4));
  s.windChill = num('windChill', 0, 110);
  s.drawn = num('drawn', 0, 1);
  s.shortfall = num('shortfall', 0, 1);
  s.basinFilm = num('basinFilm', 0, 1);
  s.basinAt = num('basinAt', -300, s.time);
  if (r.spill && typeof r.spill === 'object') {
    const { at, ml, from, to } = r.spill as Partial<CoffeeSpill>;
    const point = (p: unknown): p is Vec => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)
      && Math.abs(p[0]) < 4 && Math.abs(p[2]) < 3 && p[1] >= 0 && p[1] < 2;
    if (typeof at === 'number' && at >= 0 && at <= s.time && typeof ml === 'number' && ml > 0 && ml <= 18
        && point(from) && point(to) && to[1] < from[1]) {
      s.spill = { at, ml, from: [...from], to: [...to] };
    }
  }
  s.catTrust = Math.floor(num('catTrust', 0, 3));
  s.elapsed = num('elapsed', 0, 90);
  s.pending = Math.floor(num('pending', 0, 18));
  s.fov = num('fov', 44, 82);
  s.sensitivity = num('sensitivity', 0.25, 3);
  for (const k of ['stamp', 'anchor', 'gap', 'rule'] as const)
    if (typeof r[k] === 'string') s[k] = r[k].slice(0, 200);
  if (typeof r.album === 'string' && /^[a-z0-9-]{8,48}$/.test(r.album)) s.album = r.album;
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
  return climateInto([0, 0, 0, 0], seed, t);
}

// Use the same LCG and conditional sequence as space.random. Blend the
// adjacent weather samples directly into the four output channels.
export function climateInto(out: Vec4, seed: number, t: number) {
  const i = Math.floor(t / 71);
  const f = range(t % 71, 36, 71);
  const wet = range(t % 71, 50, 71);
  for (let k = 0; k < 2; k++) {
    let state = nextRandomSeed(seed + Math.imul(i + k, 2874931));
    const v = state / 4294967296;
    const rain = v < 0.09 ? 0.035 : v > 0.93 ? 1 : 0.73 + ((state = nextRandomSeed(state)) / 4294967296) * 0.24;
    const smog = 0.47 + ((state = nextRandomSeed(state)) / 4294967296) * 0.513;
    const wind = (nextRandomSeed(state) / 4294967296 - 0.5) * 0.49;
    if (k === 0) {
      out[0] = rain;
      out[1] = smog;
      out[2] = wind;
    } else {
      out[3] = 0.58 + (out[0] + (rain - out[0]) * wet) * 0.39;
      out[0] += (rain - out[0]) * f;
      out[1] += (smog - out[1]) * f;
      out[2] += (wind - out[2]) * f;
      out[3] = Math.max(out[0], out[3]);
    }
  }
  return out;
}
// Hold the brake just short of door release while a new player reads
// the title. Start inherits exactly that pose even after a long wait.
// Never move a saved service or the campaign clock in the menu.
export function previewRail(s: Flat, seconds: number) {
  if (s.time === 0 && s.phase === 'idle' && !s.used) return Math.min(7.08, s.rail + seconds);
  return (s.rail + seconds) % 63;
}
export function trains(t: number) {
  const p = t % 63;
  // Both ends of the line are enclosed from 47 m out. Recycle a whole
  // train inside the sheds and coast up to the start of the braking curve
  // at its entry speed. The service clock wraps without a jump in view.
  if (p >= 58) return -68 + (p - 58) * 8;
  return p < 7 ? -28 * (1 - p / 7) ** 2 : p < 14 ? 0 : Math.min(68, 0.54 * (p - 14) ** 2);
}
export function lights(s: Flat) {
  return lightsInto([0, 0, 0, 0], s);
}
export function lightsInto(out: Vec4, s: Flat) {
  if (s.phase === 'wave') {
    out[0] = 1 - range(s.elapsed, 4, 4.62);
    out[1] = 1 - range(s.elapsed, 5.7, 6.32);
    out[2] = 1 - range(s.elapsed, 0.5, 1.12);
    out[3] = 1 - range(s.elapsed, 7.36, 7.98);
  } else if (s.phase === 'held' || s.phase === 'recover' || s.phase === 'dark') {
    const k = s.phase === 'held' ? 1 : s.phase === 'recover' ? range(s.elapsed, 0, 5) : 0;
    out[0] = s.order === 'rail' ? k : 0;
    out[1] = s.order === 'homes' ? k : 0;
    out[2] = 0;
    out[3] = k;
  } else {
    out[0] = out[2] = out[3] = 1;
    out[1] = s.phase === 'retained' ? 0 : 1;
  }
  return out;
}
const currentPower: Vec4 = [0, 0, 0, 0];
export function advance(s: Flat, dt: number) {
  s.time += dt;
  // Hold the arriving service on the viaduct. Let it coast into the station before
  // stopping, then release the same carriages at the start of rail recovery.
  if (s.phase === 'wave') {
    if (s.rail < 7) s.rail = Math.min(7, s.rail + dt * 1.72);
    else if (s.rail > 14) s.rail = s.rail >= 24 ? 0 : s.rail + dt * 2.7;
    else s.rail = 13.45;
  } else if (lightsInto(currentPower, s)[0] > 0) {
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
