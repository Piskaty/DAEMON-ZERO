import { stationPrint, validContact } from './contactPrint';

export type Pathway = 'direct' | 'relay' | 'witness';
export type Disposition = 'listening' | 'pursuit' | 'decoy' | 'predict' | 'inside';
export interface Program {
  name: string;
  source: string;
  op: number;
}
export interface Pin {
  id: string;
  label: string;
  body: string;
  op: number;
  photo?: boolean;
  contact?: string;
}
export interface Run {
  op: number;
  route: Pathway;
  peak: number;
  seconds: number;
  actions: number;
  burned: boolean;
}
export interface Journal {
  known: string[];
  pins: Pin[];
  links: [string, string][];
  programs: Program[];
  monitors: string[];
  runs: Run[];
  choices: Record<string, string>;
}
export function blankJournal(): Journal {
  return { known: [], pins: [], links: [], programs: [], monitors: [], runs: [], choices: {} };
}

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const integer = (v: unknown, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0;
export const programName = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}\.(ts|sh|sieve|watch)$/;
export const metrics = ['trace', 'packets', 'leaks', 'streak', 'evidence', 'seconds'] as const;
export const capacity = { cpu: 4, ram: 8 };

export function parseWatch(source: string) {
  const match =
    /^watch (trace|packets|leaks|streak|evidence|seconds) (>=|<=|==) (\d{1,5}) every ([1-9]|10)s$/.exec(
      source.trim(),
    );
  if (!match) return null;
  const [, metric, compare, value, period] = match;
  return {
    metric: metric as (typeof metrics)[number],
    period: Number(period),
    cpu: Number(period) === 1 ? 2 : 1,
    ram: metric === 'leaks' || metric === 'packets' ? 4 : 2,
    matches: (actual: number) =>
      compare === '>='
        ? actual >= Number(value)
        : compare === '<='
          ? actual <= Number(value)
          : actual === Number(value),
  };
}

export function normalizeJournal(raw: unknown): Journal {
  const out = blankJournal();
  if (!object(raw)) return out;
  for (const host of list(raw.known)) {
    if (typeof host === 'string' && /^[a-z0-9.-]{1,60}$/.test(host) && !out.known.includes(host))
      out.known.push(host);
    if (out.known.length >= 100) break;
  }
  for (const p of list(raw.pins)) {
    if (
      object(p) &&
      typeof p.id === 'string' &&
      /^[a-zA-Z0-9._:-]{1,95}$/.test(p.id) &&
      typeof p.label === 'string' &&
      typeof p.body === 'string' &&
      !out.pins.some((a) => a.id === p.id)
    )
      out.pins.push({
        id: p.id,
        label: p.label.slice(0, 90),
        body: p.body.slice(0, 1200),
        op: integer(p.op, 999),
        photo: p.photo === true,
        ...(p.id === stationPrint && validContact(p.contact) && { contact: p.contact }),
      });
    if (out.pins.length >= 180) break;
  }
  for (const l of list(raw.links)) {
    if (
      Array.isArray(l) &&
      !out.links.some((pair) => pair.includes(l[0]) && pair.includes(l[1])) &&
      l[0] !== l[1] &&
      out.pins.some((p) => p.id === l[0]) &&
      out.pins.some((p) => p.id === l[1])
    )
      out.links.push([l[0], l[1]]);
    if (out.links.length >= 256) break;
  }
  let size = 0;
  for (const p of list(raw.programs)) {
    if (
      !object(p) ||
      typeof p.name !== 'string' ||
      !programName.test(p.name) ||
      typeof p.source !== 'string' ||
      p.source.length > 64000 ||
      size + p.source.length > 900000 ||
      out.programs.some((a) => a.name === p.name)
    )
      continue;
    size += p.source.length;
    out.programs.push({ name: p.name, source: p.source, op: integer(p.op, 999) });
    if (out.programs.length >= 100) break;
  }
  // Imported saves can only resume the bounded meter language, never executable buffers.
  const ramLimit = capacity.ram + (object(raw.choices) && raw.choices.door === 'open' ? 2 : 0);
  let cpu = 0,
    ram = 0;
  for (const name of list(raw.monitors)) {
    if (typeof name !== 'string' || !name.endsWith('.watch') || out.monitors.includes(name)) continue;
    const rule = parseWatch(out.programs.find((p) => p.name === name)?.source ?? '');
    if (!rule || cpu + rule.cpu > capacity.cpu || ram + rule.ram > ramLimit) continue;
    cpu += rule.cpu;
    ram += rule.ram;
    out.monitors.push(name);
  }
  for (const r of list(raw.runs).slice(-12)) {
    if (
      !object(r) ||
      !integer(r.op, 18) ||
      (r.route !== 'direct' && r.route !== 'relay' && r.route !== 'witness')
    )
      continue;
    out.runs.push({
      op: integer(r.op, 18),
      route: r.route,
      peak: integer(r.peak, 100),
      seconds: integer(r.seconds, 86400),
      actions: integer(r.actions, 9999),
      burned: r.burned === true,
    });
  }
  if (object(raw.choices))
    for (const [key, value] of Object.entries(raw.choices)) {
      if (
        /^(signal|door|phone[0-9]{1,2}|drawer|clock|echo)$/.test(key) &&
        typeof value === 'string' &&
        value.length < 64
      )
        out.choices[key] = value;
    }
  return out;
}

export function profile(runs: Run[]): Disposition {
  const last = runs.at(-1),
    prev = runs.at(-2);
  if (!last) return 'listening';
  if (last.burned || last.peak >= 50 || (last.seconds < 45 && last.peak >= 18)) return 'pursuit';
  if (prev && prev.route === last.route) return 'predict';
  if (last.peak < 8 && last.seconds >= 100) return 'inside';
  if (last.actions >= 6 || last.seconds >= 60) return 'decoy';
  return 'listening';
}

export const reactions: Record<Disposition, string> = {
  listening: 'I’m listening. Let’s see who picks up.',
  pursuit: 'Last time you lit up my entire board. My team’s already here.',
  predict: 'Same route twice. Want to try for three?',
  decoy: 'You read every scrap I leave you. Here’s one more.',
  inside: 'Nobody outside knows our shifts this well. Pull the staff roster.',
};
