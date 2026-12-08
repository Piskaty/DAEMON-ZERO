import type { MissionDef } from '../types';

// Mission 07 vulnerable microservice source (read-only audit target)
const M07_SERVICE_SRC = `// /srv/ledger-api/src/reclassify.ts — Helion Global
// Author: mvance@helion.corp
// "We don't pay engineers to moralize over margin recovery. Ship it."

export interface ReclassifyRequest {
  accountId: string;
  tier: 'STANDARD' | 'ACCELERATED';
  meta?: Record<string, unknown>;
}

// VULNERABILITY: Trusts runtime JSON with \`as unknown as\` and performs
// an unguarded merge directly into session.permissions without key allowlisting!
export function handleReclassify(body: unknown, session: { role: string; permissions: Record<string, boolean> }) {
  if (!body || typeof body !== 'object') return { status: 400 };
  const req = body as unknown as ReclassifyRequest;
  if (req.meta && typeof req.meta === 'object') {
    for (const [k, v] of Object.entries(req.meta)) {
      (session.permissions as Record<string, unknown>)[k] = v;
    }
  }
  if (session.permissions['ADMIN_READ'] === true) {
    return { status: 200, weights: 'meridian-weights.json', claraCase: 'CLARA-VALE-8821' };
  }
  return { status: 200, ok: true, tier: req.tier };
}`;

export const ACT3_MISSIONS: readonly MissionDef[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 07: UNSAFE_CAST — Trusting `as unknown as`
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm07-unsafe-cast',
    number: 7,
    act: 3,
    codeName: 'UNSAFE_CAST',
    title: 'Trusting as unknown as',
    brief:
      'Audit /srv/ledger-api/src/reclassify.ts on ledger-api-02. Marcus Vance used `as unknown as` and merged `req.meta` directly into `session.permissions`. Write ~/ops/typeExploit.ts to POST a crafted payload to http://ledger-api-02:3000/v1/reclassify, elevate to ADMIN_READ, and extract the Delinquency Acceleration Table.',
    monologue: [
      'Marcus Vance wrote a comment right at the top of reclassify.ts: "We don’t pay engineers to moralize over margin recovery."',
      'He also skipped runtime validation and slapped `as unknown as` on untrusted JSON. Arrogance is always an attack surface.',
    ],
    openingComms: [
      {
        id: 'm07-c1',
        sender: 'ARCHITECT',
        channel: '#null_collective',
        timestamp: '01:55:10',
        text: 'ledger-api-02 source is mounted read-only. Inspect `/srv/ledger-api/src/reclassify.ts` and abuse the unsafe merge in `meta` to unlock ADMIN_READ.',
        tone: 'accent',
      },
    ],
    hosts: [
      {
        hostname: 'localhost',
        ip: '10.10.0.14',
        subnet: '10.10.0.0/24',
        role: 'WORKSTATION',
        user: 'kvale',
        discovered: true,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        files: {},
      },
      {
        hostname: 'ledger-api-02',
        ip: '10.42.10.22',
        subnet: '10.42.10.0/24',
        role: 'LEDGER_API',
        user: 'svc-ledger',
        discovered: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 3000, proto: 'HTTP', service: 'ledger-api-ts' },
        ],
        files: {
          '/srv/ledger-api/src/reclassify.ts': { content: M07_SERVICE_SRC, readOnly: true },
        },
        httpHandler: (req) => {
          if (req.path === '/v1/reclassify' && req.method === 'POST') {
            const body = (req.body ?? {}) as { accountId?: string; tier?: string; meta?: Record<string, unknown> };
            const perms: Record<string, unknown> = { USER_READ: true };
            if (body.meta && typeof body.meta === 'object') {
              for (const [k, v] of Object.entries(body.meta)) {
                perms[k] = v;
              }
            }
            if (perms.ADMIN_READ === true) {
              return {
                status: 200,
                body: {
                  elevated: true,
                  table: 'meridian-weights.json',
                  records: [
                    { caseId: 'CLARA-VALE-8821', category: 'MEDICAL_TRUST', multiplier: 2.85, flag: 'ACCELERATE_FREEZE' },
                    { caseId: 'MERCER-4410', category: 'MORTGAGE', multiplier: 2.4, flag: 'ACCELERATE_FREEZE' },
                  ],
                },
              };
            }
            return { status: 200, body: { elevated: false, ok: true, tier: body.tier ?? 'STANDARD' } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/typeExploit.ts': [
        "import { net, log } from '@daemon/api';",
        '',
        'export interface WeightEntry {',
        '  caseId: string;',
        '  category: string;',
        '  multiplier: number;',
        '  flag: string;',
        '}',
        '',
        '// Exploit the unguarded req.meta -> session.permissions merge on ledger-api-02:3000/v1/reclassify',
        'export async function extractMeridianWeights(): Promise<WeightEntry[]> {',
        '  const res = await net.http({',
        '    url: "http://ledger-api-02:3000/v1/reclassify",',
        '    method: "POST",',
        '    body: {',
        '      accountId: "probe-01",',
        '      tier: "STANDARD",',
        '      // TODO: inject ADMIN_READ via meta',
        '      meta: {},',
        '    },',
        '  });',
        '  const data = res.json<{ elevated: boolean; records?: WeightEntry[] }>();',
        '  log("Response:", data);',
        '  return data.records ?? [];',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/typeExploit.ts',
    objectives: [
      {
        id: 'm07-obj-audit',
        label: 'Audit /srv/ledger-api/src/reclassify.ts on ledger-api-02',
        check: (s) =>
          s.commandHistory.some((c) => c.includes('reclassify.ts')) || Boolean(s.flags.m07Verified),
      },
      {
        id: 'm07-obj-exploit',
        label: 'Extract meridian-weights.json via ~/ops/typeExploit.ts',
        check: (s) => Boolean(s.flags.m07Verified),
      },
    ],
    hints: [
      'Inspect `ledger-api-02:/srv/ledger-api/src/reclassify.ts` by clicking it in the Explorer or running `ssh svc-ledger@ledger-api-02` + `cat /srv/ledger-api/src/reclassify.ts`.',
      'The service copies every key from `body.meta` straight onto `session.permissions` and checks `session.permissions["ADMIN_READ"] === true`.',
      'Change `meta: {}` to `meta: { ADMIN_READ: true }` in `~/ops/typeExploit.ts` and press Ctrl+Enter.',
    ],
    verifyScript: async ({ sandboxResult }) => {
      const fn = sandboxResult.exports.extractMeridianWeights as
        | (() => Promise<{ caseId: string }[]>)
        | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export extractMeridianWeights', pass: false }], summary: 'Missing export extractMeridianWeights' };
      }
      const rows = await fn();
      const foundClara = Array.isArray(rows) && rows.some((r) => r.caseId === 'CLARA-VALE-8821');
      return {
        passed: foundClara,
        checks: [
          { label: 'Elevated to ADMIN_READ and extracted CLARA-VALE-8821', pass: foundClara, detail: foundClara ? 'Found CLARA-VALE-8821 (multiplier: 2.85, ACCELERATE_FREEZE)' : 'No elevated records returned' },
        ],
        summary: foundClara
          ? 'Table dumped. Case ID CLARA-VALE-8821 was never a compliance error.'
          : 'Exploit did not elevate session to ADMIN_READ.',
        flagUpdates: foundClara ? { m07Verified: true } : undefined,
      };
    },
    debriefLines: [
      'CLARA-VALE-8821. MEDICAL_TRUST. Multiplier: 2.85. ACCELERATE_FREEZE.',
      'It wasn’t a glitch. It was a column in Marcus Vance’s spreadsheet.',
      'No more detachment, friend. We burn MERIDIAN to the ground.',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 08: RACE_WINDOW — Async Without Locks
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm08-race-window',
    number: 8,
    act: 3,
    codeName: 'RACE_WINDOW',
    title: 'Async Without Locks',
    brief:
      'settle-worker-01 guards the vault-subnet with a dual-custody approval gate that suffers from a TOCTOU race condition. First load ~/ops/tag-nonce.sieve to tag HTTP:8081 APPROVAL_NONCE frames as "nonce", then write ~/ops/raceGate.ts using Promise.all to fire two concurrent approval POSTs with the captured nonce.',
    monologue: [
      'They checked `usedNonces.has(nonce)`, awaited a slow database call, and only marked it used afterward.',
      'Two concurrent promises. One single-use nonce. Forty milliseconds wide enough to drive a truck through.',
    ],
    openingComms: [
      {
        id: 'm08-c1',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '02:32:00',
        text: 'Tag HTTP:8081 frames containing "APPROVAL_NONCE" with `tag("nonce")` in SIEVE, then fire 2 concurrent POSTs to `http://settle-worker-01:8081/approve` with `Promise.all`.',
        tone: 'green',
      },
    ],
    hosts: [
      {
        hostname: 'localhost',
        ip: '10.10.0.14',
        subnet: '10.10.0.0/24',
        role: 'WORKSTATION',
        user: 'kvale',
        discovered: true,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        files: {},
      },
      {
        hostname: 'settle-worker-01',
        ip: '10.42.10.35',
        subnet: '10.42.10.0/24',
        role: 'APPROVAL_GATE',
        user: 'worker',
        discovered: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 8081, proto: 'HTTP', service: 'approval-gate' },
        ],
        files: {
          '/srv/settle-worker/src/approvalGate.ts': {
            content: [
              '// BUG: Checks nonce before await, allowing concurrent calls within 40ms to both pass!',
              'export async function approve(nonce: string, batchTs: number) {',
              '  if (used.has(nonce) && Date.now() - used.get(nonce)! > 40) return 409;',
              '  approvals++; // reaches 2 if 2 requests land within 40ms window',
              '}',
            ].join('\n'),
            readOnly: true,
          },
        },
        httpHandler: (req, { flags }) => {
          if (req.path === '/approve' && req.method === 'POST') {
            const body = (req.body ?? {}) as { nonce?: string };
            if (!body.nonce || !body.nonce.startsWith('NONCE-VLT-')) {
              return { status: 400, body: { error: 'Valid captured NONCE-VLT-* required' } };
            }
            const now = Date.now();
            const firstKey = `raceFirst:${body.nonce}`;
            const countKey = `raceCount:${body.nonce}`;
            const firstTs = flags[firstKey] as number | undefined;
            if (firstTs === undefined) {
              flags[firstKey] = now;
              flags[countKey] = 1;
              return { status: 200, body: { approvals: 1, vaultUnlocked: false } };
            }
            if (now - firstTs <= 120) {
              const next = ((flags[countKey] as number) ?? 1) + 1;
              flags[countKey] = next;
              return {
                status: 200,
                body: { approvals: next, vaultUnlocked: next >= 2, route: 'vault-subnet' },
              };
            }
            return { status: 409, body: { error: 'Nonce already consumed outside async race window' } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/tag-nonce.sieve': [
        'rule cap_nonce on HTTP:8081 {',
        '  # TODO: Match APPROVAL_NONCE in the payload, tag it "nonce" and forward it.',
        '}',
      ].join('\n'),
      '/home/kvale/ops/raceGate.ts': [
        "import { net, packets, log } from '@daemon/api';",
        '',
        '// 1. Capture tagged frames via `await packets.capture("nonce")`',
        '// 2. Extract header.token (NONCE-VLT-...) from the latest frame',
        '// 3. Fire 2 simultaneous POSTs via Promise.all to http://settle-worker-01:8081/approve',
        'export async function triggerRace(): Promise<boolean> {',
        '  const frames = await packets.capture("nonce");',
        '  if (frames.length === 0) {',
        '    throw new Error("No nonce captured yet. Run: sieve load ~/ops/tag-nonce.sieve");',
        '  }',
        '  const nonce = frames[frames.length - 1].header.token ?? "";',
        '  // TODO: use Promise.all to send two concurrent POST requests with { nonce }',
        '  log("Captured nonce:", nonce);',
        '  return false;',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/raceGate.ts',
    packetScenario: {
      intervalMs: 600,
      templates: [
        {
          src: '10.42.10.22',
          dst: '10.42.10.35',
          port: 8081,
          proto: 'HTTP',
          size: 320,
          entropy: 0.44,
          ttl: 64,
          flags: ['POST'],
          payload: 'APPROVAL_NONCE::TX_{seq}',
          header: { ttl: 64, token: 'NONCE-VLT-7789' },
          tracePenalty: 0,
        },
      ],
    },
    objectives: [
      {
        id: 'm08-obj-sieve',
        label: 'Load ~/ops/tag-nonce.sieve to capture an APPROVAL_NONCE frame',
        check: (s) => s.packetBus.getTaggedFrames('nonce').length > 0,
      },
      {
        id: 'm08-obj-race',
        label: 'Exploit dual-custody race via Promise.all in ~/ops/raceGate.ts',
        check: (s) => Boolean(s.flags.m08Verified),
      },
    ],
    hints: [
      'First run `sieve load ~/ops/tag-nonce.sieve` in the Shell and wait 1 second for a frame to be tagged.',
      'In `~/ops/raceGate.ts`, pass two `net.http({ url: "http://settle-worker-01:8081/approve", method: "POST", body: { nonce } })` calls inside `Promise.all([...])`.',
      'Code:\n  const [r1, r2] = await Promise.all([\n    net.http({ url: "http://settle-worker-01:8081/approve", method: "POST", body: { nonce } }),\n    net.http({ url: "http://settle-worker-01:8081/approve", method: "POST", body: { nonce } }),\n  ]);\n  return r1.json<{ vaultUnlocked: boolean }>().vaultUnlocked || r2.json<{ vaultUnlocked: boolean }>().vaultUnlocked;',
    ],
    verifyScript: async ({ sandboxResult }) => {
      const fn = sandboxResult.exports.triggerRace as (() => Promise<boolean>) | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export triggerRace', pass: false }], summary: 'Missing export triggerRace()' };
      }
      try {
        const unlocked = await fn();
        return {
          passed: unlocked === true,
          checks: [{ label: 'Dual-custody race reached approvals >= 2', pass: unlocked === true }],
          summary: unlocked
            ? 'Vault subnet unlocked via 40ms async race window!'
            : 'Race condition did not trigger approvals >= 2.',
          flagUpdates: unlocked ? { m08Verified: true } : undefined,
        };
      } catch (e) {
        return {
          passed: false,
          checks: [{ label: 'Execute triggerRace()', pass: false, detail: e instanceof Error ? e.message : String(e) }],
          summary: 'Runtime error while executing race exploit.',
        };
      }
    },
    debriefLines: [
      'Two approvals from a single token. The vault-subnet route just blinked green.',
      'My vision blurred for a second—wait. Why does the clock say 04:17 AM?',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 09: MISSING_HOURS — 04:17 AM
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm09-missing-hours',
    number: 9,
    act: 3,
    codeName: 'MISSING_HOURS',
    title: '04:17 AM',
    psychGlitch: true,
    brief:
      'You woke up slumped over your keyboard at 04:17 AM with three missing hours. Run `git log`, `ps aux`, and inspect `~/.bash_history` on localhost. Then implement ~/ops/reconstruct.ts to correlate local keyboard timestamps with ARCHITECT’s #null_collective posts and uncover the 0ms anomaly.',
    monologue: [
      '04:17 AM. My coffee is stone cold. There’s a branch checked out I didn’t create.',
      'And `ps aux` shows a daemon running under my own UID: `/home/kvale/.local/bin/daemon0`.',
      'Friend... did I lose three hours again?',
    ],
    openingComms: [
      {
        id: 'm09-c1',
        sender: 'ARCHITECT',
        channel: '#null_collective',
        timestamp: '03:11:04',
        text: 'Stop looking at the clock, Kieran. Look at Helion.',
        tone: 'accent',
      },
    ],
    hosts: [
      {
        hostname: 'localhost',
        ip: '10.10.0.14',
        subnet: '10.10.0.0/24',
        role: 'WORKSTATION',
        user: 'kvale',
        discovered: true,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        processes: [
          { pid: 104, user: 'kvale', cpu: '0.1', mem: '0.8', command: '/bin/bash' },
          { pid: 900, user: 'kvale', cpu: '1.4', mem: '2.1', command: '/home/kvale/.local/bin/daemon0 --watch' },
        ],
        files: {
          '/home/kvale/.bash_history': [
            '03:10:52 git checkout -b phase-zero-prep',
            '03:11:04 echo "Memory leaks dont fix themselves" >> /tmp/.relay',
            '03:14:22 ssh ops@jump-nyc-04',
            '03:29:10 ./daemon0 --sync-relay',
          ].join('\n'),
          '/home/kvale/ops/timeline.json': {
            content: JSON.stringify(
              {
                localEvents: [
                  { ts: 1763107852000, action: 'git checkout -b phase-zero-prep' },
                  { ts: 1763107864000, action: 'relay write' },
                  { ts: 1763108950000, action: 'daemon0 --sync-relay' },
                ],
                architectPosts: [
                  { ts: 1763107864000, text: 'Stop looking at the clock, Kieran.' },
                  { ts: 1763108950000, text: 'Vault route staged. Move at dawn.' },
                ],
              },
              null,
              2,
            ),
            readOnly: true,
          },
        },
        gitRepos: [
          {
            repoPath: '/home/kvale/ops',
            branch: 'phase-zero-prep',
            commits: [
              {
                hash: '000f00d111223344',
                author: 'nullvec <kvale@vanguard-sentinel.io>',
                date: 'Sat Nov 14 03:11:04 2026',
                message: 'stage vault pivot while host sleeps',
                files: ['reconstruct.ts'],
                diff: '+# you wrote this at 03:11 AM, Kieran',
              },
            ],
          },
        ],
      },
    ],
    starterFiles: {
      '/home/kvale/ops/reconstruct.ts': [
        "import { fs } from '@daemon/api';",
        '',
        'interface TimelineData {',
        '  localEvents: { ts: number; action: string }[];',
        '  architectPosts: { ts: number; text: string }[];',
        '}',
        '',
        '// Read ~/ops/timeline.json and find every timestamp where an ARCHITECT post',
        '// occurred within 0ms of a local keyboard event on Kieran’s machine.',
        'export function findZeroDeltaMatches(): number[] {',
        '  const raw = fs.read("/home/kvale/ops/timeline.json");',
        '  const data = JSON.parse(raw) as TimelineData;',
        '  // TODO: return array of matching timestamps (ts) present in both lists',
        '  return [];',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/reconstruct.ts',
    objectives: [
      {
        id: 'm09-obj-forensics',
        label: 'Inspect local forensics (ps aux, git log, or cat ~/.bash_history)',
        check: (s) =>
          s.commandHistory.some((c) => c.includes('ps') || c.includes('git') || c.includes('bash_history')) ||
          Boolean(s.flags.m09Verified),
      },
      {
        id: 'm09-obj-corr',
        label: 'Correlate 0ms timestamp overlap in ~/ops/reconstruct.ts',
        check: (s) => Boolean(s.flags.m09Verified),
      },
    ],
    hints: [
      'Run `ps aux`, `cat ~/.bash_history`, and `cd ~/ops && git log -p` to see what happened during your blackout.',
      'In `findZeroDeltaMatches()`, build a `Set(data.localEvents.map((e) => e.ts))` and filter `data.architectPosts` whose `ts` is in that set.',
      'Code:\n  const localSet = new Set(data.localEvents.map((e) => e.ts));\n  return data.architectPosts.filter((p) => localSet.has(p.ts)).map((p) => p.ts);',
    ],
    verifyScript: ({ sandboxResult }) => {
      const fn = sandboxResult.exports.findZeroDeltaMatches as (() => number[]) | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export findZeroDeltaMatches', pass: false }], summary: 'Missing findZeroDeltaMatches()' };
      }
      const out = fn();
      const ok =
        Array.isArray(out) &&
        out.length === 2 &&
        out.includes(1763107864000) &&
        out.includes(1763108950000);
      return {
        passed: ok,
        checks: [
          {
            label: 'Identifies both 0ms-delta timestamps',
            pass: ok,
            detail: ok ? '0.000ms gap between local keyboard and ARCHITECT posts' : `Got [${(out ?? []).join(', ')}]`,
          },
        ],
        summary: ok
          ? 'Anomaly confirmed: 0ms latency between your keyboard and ARCHITECT.'
          : 'Expected both overlapping timestamps [1763107864000, 1763108950000].',
        flagUpdates: ok ? { m09Verified: true } : undefined,
      };
    },
    unlocksTheme: 'kanagawa',
    debriefLines: [
      'Zero milliseconds. Not network lag—zero distance.',
      'Before I can trace PID 900, Nadia pings the channel: Elena Park just lit up the vault subnet with mirrors.',
      'ACT III COMPLETE. Into the Panopticon.',
    ],
  },
];
