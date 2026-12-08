import type { MissionDef } from './types';
import { verifyJwt, parseJwt } from '../langs/cryptoUtils';

// Contract 1 Log Fixture (deterministic top-3 attackers)
const C1_LOG = [
  ...Array.from({ length: 18 }, (_, i) => `198.51.100.${(i % 4) + 1} - "POST /login" 401`),
  ...Array.from({ length: 14 }, (_, i) => `203.0.113.${(i % 3) + 1} - "GET /admin" 403`),
  ...Array.from({ length: 11 }, (_, i) => `192.0.2.${(i % 2) + 1} - "POST /token" 401`),
  ...Array.from({ length: 5 }, (_, i) => `10.10.0.${i + 1} - "GET /healthz" 200`),
].join('\n');

const C4_JWT_KEY = 'bounty-jwt-rotated-key-8842';

export const CONTRACT_MISSIONS: readonly MissionDef[] = [
  // Contract 1: Log Ninja (Bash)
  {
    id: 'c01-log-ninja',
    number: 101,
    act: 1,
    codeName: 'BOUNTY_01',
    title: 'Log Ninja (Bash)',
    isContract: true,
    brief:
      'Extract the top 3 attacking IP addresses (HTTP 401/403) from /var/log/access.log and write them (one per line) to ~/loot/top3.txt.',
    monologue: ['Clean pipelines beat slow GUIs every day of the week.'],
    openingComms: [
      {
        id: 'c01-m1',
        sender: '#bounties',
        channel: '#null_collective',
        timestamp: 'LIVE',
        text: 'Extract the 3 highest-frequency 401/403 attacking /24 prefixes or top IPs into ~/loot/top3.txt (must include 198.51.100, 203.0.113, and 192.0.2).',
        tone: 'cyan',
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
        files: {
          '/var/log/access.log': { content: C1_LOG, readOnly: true },
          '/home/kvale/loot/.keep': '',
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/extract.sh': [
        '#!/bin/bash',
        '# TODO: Filter HTTP 401/403 in /var/log/access.log and count /24 prefixes.',
        '# Write the three most frequent prefixes to ~/loot/top3.txt.',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/extract.sh',
    objectives: [
      {
        id: 'c01-o1',
        label: 'Write top-3 attacking prefixes to ~/loot/top3.txt',
        check: (s) => {
          const r = s.network.findHost('localhost')?.vfs.readFile('/home/kvale/loot/top3.txt');
          return Boolean(
            r?.ok &&
              r.content.includes('198.51.100') &&
              r.content.includes('203.0.113') &&
              r.content.includes('192.0.2'),
          );
        },
      },
    ],
    hints: [
      'Inspect `/var/log/access.log` with `head /var/log/access.log`.',
      'Group by /24 prefix with `cut -d . -f 1,2,3 | sort | uniq -c | sort -nr | head -n 3`.',
      'Redirect the sorted top three to ~/loot/top3.txt, save the script and run `bash ~/ops/extract.sh`.',
    ],
    debriefLines: ['Contract 01 cleared. Top 3 hostile /24 subnets isolated.'],
  },

  // Contract 2: Type Surgeon (TypeScript)
  {
    id: 'c02-type-surgeon',
    number: 102,
    act: 2,
    codeName: 'BOUNTY_02',
    title: 'Type Surgeon (TypeScript)',
    isContract: true,
    brief:
      'Fix ~/ops/authMiddleware.ts in strict TypeScript without using `any` or `as`. Safely narrow unknown token payloads and validate role membership.',
    monologue: ['Zero `any`. Zero unsafe casts. Just clean type guards.'],
    openingComms: [
      {
        id: 'c02-m1',
        sender: '#bounties',
        channel: '#null_collective',
        timestamp: 'LIVE',
        text: 'Repair parseSession(input: unknown) in ~/ops/authMiddleware.ts and verify.',
        tone: 'cyan',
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
    ],
    starterFiles: {
      '/home/kvale/ops/authMiddleware.ts': [
        'export interface ValidSession {',
        '  readonly userId: string;',
        '  readonly role: "admin" | "analyst";',
        '}',
        '',
        '// Return ValidSession if input is an object with string userId and role "admin"|"analyst", else null.',
        '// Must NOT use `any` or `as` type assertions!',
        'export function parseSession(input: unknown): ValidSession | null {',
        '  return null;',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/authMiddleware.ts',
    objectives: [
      {
        id: 'c02-o1',
        label: 'Fix parseSession() without `any` or `as` and pass ts-run --verify',
        check: (s) => Boolean(s.flags.c02Verified),
      },
    ],
    hints: [
      'Check `typeof input === "object" && input !== null && "userId" in input && "role" in input`.',
      'Narrow both properties: `typeof input.userId === "string" && (input.role === "admin" || input.role === "analyst")`.',
      'Return `{ userId: input.userId, role: input.role }` when valid, otherwise `null`.',
    ],
    verifyScript: ({ source, sandboxResult }) => {
      const fn = sandboxResult.exports.parseSession as ((x: unknown) => { userId: string; role: string } | null) | undefined;
      const clean = !/\bany\b|\bas\s+/.test(source);
      const ok =
        clean &&
        typeof fn === 'function' &&
        fn({ userId: 'k1', role: 'admin' })?.role === 'admin' &&
        fn({ userId: 'k2', role: 'analyst' })?.userId === 'k2' &&
        fn({ userId: 'k3', role: 'guest' }) === null &&
        fn(null) === null &&
        fn('bad') === null;
      return {
        passed: ok,
        checks: [
          { label: 'Zero `any` or `as` assertions', pass: clean },
          { label: 'Accurately validates & rejects runtime shapes', pass: ok },
        ],
        summary: ok ? 'Contract 02 cleared with strict type safety.' : 'Check runtime narrowing and avoid any/as.',
        flagUpdates: ok ? { c02Verified: true } : undefined,
      };
    },
    debriefLines: ['Contract 02 cleared. Strict runtime validation verified.'],
  },

  // Contract 3: Ghost Wire (SIEVE)
  {
    id: 'c03-ghost-wire',
    number: 103,
    act: 3,
    codeName: 'BOUNTY_03',
    title: 'Ghost Wire (SIEVE)',
    isContract: true,
    brief:
      'Hold 0% leaked trace over 6 consecutive packet ticks against dual-port IDS probes (UDP:9090 and TCP:9443) using ~/ops/ghost-wire.sieve.',
    monologue: ['Two probe ports. Zero tolerance for leaks.'],
    openingComms: [
      {
        id: 'c03-m1',
        sender: '#bounties',
        channel: '#null_collective',
        timestamp: 'LIVE',
        text: 'Spoof-drop UDP:9090 (0x4F2A) and TCP:9443 (0x9E01) probes via `sieve load ~/ops/ghost-wire.sieve`.',
        tone: 'cyan',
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
    ],
    starterFiles: {
      '/home/kvale/ops/ghost-wire.sieve': [
        'rule p1 on UDP:9090 {',
        '  # TODO: Match the audit probe and send the expected acknowledgment.',
        '}',
        '# TODO: Add a second rule for the TCP:9443 purge probe.',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/ghost-wire.sieve',
    packetScenario: {
      intervalMs: 600,
      templates: [
        {
          src: '10.42.99.1',
          dst: '10.10.0.14',
          port: 9090,
          proto: 'UDP',
          size: 80,
          entropy: 0.2,
          ttl: 64,
          flags: ['SYN_AUDIT'],
          payload: 'GHOST_CHECK_{seq}',
          isBlueTeamProbe: true,
          expectedSpoofAck: 0x4f2a,
          tracePenalty: 3,
        },
        {
          src: '10.42.99.2',
          dst: '10.10.0.14',
          port: 9443,
          proto: 'TCP',
          size: 100,
          entropy: 0.3,
          ttl: 64,
          flags: ['DEEP_PURGE'],
          payload: 'GHOST_PURGE_{seq}',
          isBlueTeamProbe: true,
          expectedSpoofAck: 0x9e01,
          tracePenalty: 3,
        },
      ],
    },
    objectives: [
      {
        id: 'c03-o1',
        label: 'Hold 6+ consecutive clean packet ticks with SIEVE active',
        check: (s) => s.packetBus.sieve.isActive() && s.packetBus.cleanStreak >= 6,
      },
    ],
    hints: [
      'Watch the alternating ports and flags in PACKETS. Each probe needs its own rule.',
      'Match SYN_AUDIT on UDP:9090 and DEEP_PURGE on TCP:9443. Each rule must acknowledge and drop its probe.',
      'Use ACK 0x4F2A for UDP and 0x9E01 for TCP. Load ~/ops/ghost-wire.sieve and watch the clean streak reach six.',
    ],
    debriefLines: ['Contract 03 cleared. Zero packet leaks.'],
  },

  // Contract 4: JWT Takedown
  {
    id: 'c04-jwt-takedown',
    number: 104,
    act: 4,
    codeName: 'BOUNTY_04',
    title: 'JWT Takedown (TS + Bash)',
    isContract: true,
    brief:
      'Audit /srv/bounty-api on bounty-box to find the rotated JWT key, then mint an admin token in ~/ops/bountyJwt.ts and call http://bounty-box:8080/flag.',
    monologue: ['Another repo, another leaked secret.'],
    openingComms: [
      {
        id: 'c04-m1',
        sender: '#bounties',
        channel: '#null_collective',
        timestamp: 'LIVE',
        text: 'Find the key on bounty-box:/srv/bounty-api/config.bak and claim http://bounty-box:8080/flag.',
        tone: 'cyan',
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
        hostname: 'bounty-box',
        ip: '10.77.0.4',
        subnet: '10.77.0.0/24',
        role: 'BOUNTY_TARGET',
        user: 'bounty',
        discovered: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 8080, proto: 'HTTP', service: 'bounty-api' },
        ],
        files: {
          '/srv/bounty-api/config.bak': { content: `JWT_KEY=${C4_JWT_KEY}`, readOnly: true },
        },
        httpHandler: (req) => {
          if (req.path === '/flag') {
            const tok = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
            if (verifyJwt(tok, C4_JWT_KEY) && parseJwt<{ role?: string }>(tok).payload.role === 'admin') {
              return { status: 200, body: { flag: 'FLAG{JWT_TAKEDOWN_OK}' } };
            }
            return { status: 401, body: { error: 'Admin JWT required' } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/bountyJwt.ts': [
        "import { crypto, net } from '@daemon/api';",
        '',
        'export async function claimFlag(): Promise<string> {',
        '  const key = "FIND_IN_CONFIG_BAK";',
        '  const tok = crypto.signJwt({ alg: "HS256", typ: "JWT" }, { role: "admin" }, key);',
        '  const res = await net.http({ url: "http://bounty-box:8080/flag", headers: { Authorization: `Bearer ${tok}` } });',
        '  return res.status === 200 ? res.json<{ flag: string }>().flag : "";',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/bountyJwt.ts',
    objectives: [
      { id: 'c04-o1', label: 'Claim FLAG{JWT_TAKEDOWN_OK} via ~/ops/bountyJwt.ts', check: (s) => Boolean(s.flags.c04Verified) },
    ],
    hints: [
      'SSH into `bounty@bounty-box` and `cat /srv/bounty-api/config.bak`.',
      'The key is `bounty-jwt-rotated-key-8842`.',
      'Set `const key = "bounty-jwt-rotated-key-8842";` and verify.',
    ],
    verifyScript: async ({ sandboxResult }) => {
      const fn = sandboxResult.exports.claimFlag as (() => Promise<string>) | undefined;
      const flag = typeof fn === 'function' ? await fn() : '';
      const ok = flag === 'FLAG{JWT_TAKEDOWN_OK}';
      return {
        passed: ok,
        checks: [{ label: 'Claimed admin bounty flag', pass: ok, detail: flag || 'Rejected' }],
        summary: ok ? 'Contract 04 cleared!' : 'JWT rejected.',
        flagUpdates: ok ? { c04Verified: true } : undefined,
      };
    },
    debriefLines: ['Contract 04 cleared. Flag captured.'],
  },

  // Contract 5: Async Storm
  {
    id: 'c05-async-storm',
    number: 105,
    act: 5,
    codeName: 'BOUNTY_05',
    title: 'Async Storm (TypeScript)',
    isContract: true,
    brief:
      'Implement a concurrency-limited async runner `runWithLimit(tasks, limit)` in ~/ops/asyncPool.ts that never exceeds `limit` concurrent promises and preserves output order.',
    monologue: ['Flooding a target triggers rate-limits. Disciplined concurrency wins.'],
    openingComms: [
      {
        id: 'c05-m1',
        sender: '#bounties',
        channel: '#null_collective',
        timestamp: 'LIVE',
        text: 'Complete runWithLimit<T>(tasks, maxConcurrent) in ~/ops/asyncPool.ts and verify.',
        tone: 'cyan',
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
    ],
    starterFiles: {
      '/home/kvale/ops/asyncPool.ts': [
        '// Execute all async tasks with at most `limit` running at once, returning results in input order.',
        'export async function runWithLimit<T>(',
        '  tasks: readonly (() => Promise<T>)[],',
        '  limit: number,',
        '): Promise<T[]> {',
        '  const results: T[] = new Array(tasks.length);',
        '  // TODO: spawn `Math.min(limit, tasks.length)` workers pulling next index',
        '  return results;',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/asyncPool.ts',
    objectives: [
      { id: 'c05-o1', label: 'Pass concurrency & ordering tests in ~/ops/asyncPool.ts', check: (s) => Boolean(s.flags.c05Verified) },
    ],
    hints: [
      'Maintain a shared `let nextIdx = 0;` counter and spawn `Math.min(limit, tasks.length)` async worker loops.',
      'Each worker does `while (nextIdx < tasks.length) { const i = nextIdx++; results[i] = await tasks[i](); }`.',
      'Await `Promise.all(workers)` and return `results`.',
    ],
    verifyScript: async ({ sandboxResult }) => {
      const fn = sandboxResult.exports.runWithLimit as
        | (<T>(tasks: readonly (() => Promise<T>)[], limit: number) => Promise<T[]>)
        | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export runWithLimit', pass: false }], summary: 'Missing runWithLimit()' };
      }
      let active = 0;
      let peak = 0;
      const tasks = Array.from({ length: 8 }, (_, idx) => async () => {
        active++;
        if (active > peak) peak = active;
        await new Promise((r) => setTimeout(r, 8));
        active--;
        return idx * 10;
      });
      const out = await fn(tasks, 3);
      const orderOk = out.length === 8 && out.every((v, i) => v === i * 10);
      const limitOk = peak > 0 && peak <= 3;
      return {
        passed: orderOk && limitOk,
        checks: [
          { label: `Peak concurrency <= 3 (measured: ${peak})`, pass: limitOk },
          { label: 'Preserves exact result order [0..70]', pass: orderOk },
        ],
        summary: orderOk && limitOk ? 'Contract 05 cleared!' : 'Pool failed concurrency or order assertion.',
        flagUpdates: orderOk && limitOk ? { c05Verified: true } : undefined,
      };
    },
    debriefLines: ['Contract 05 cleared. Concurrency pool verified.'],
  },

  // Contract 6: Zero-Trust Audit (All 3)
  {
    id: 'c06-zero-trust',
    number: 106,
    act: 6,
    codeName: 'BOUNTY_06',
    title: 'Zero-Trust Audit (All 3)',
    isContract: true,
    brief:
      'Mini end-to-end breach: Load ~/ops/audit.sieve to deflect UDP:9090 probes, read zt-core:/etc/zt.token, and run ~/ops/ztBreach.ts to authenticate against http://zt-core:8080/audit.',
    monologue: ['Bash, SIEVE, and TypeScript working as one instrument.'],
    openingComms: [
      {
        id: 'c06-m1',
        sender: '#bounties',
        channel: '#null_collective',
        timestamp: 'LIVE',
        text: 'Load ~/ops/audit.sieve, inspect zt-core:/etc/zt.token, and verify ~/ops/ztBreach.ts.',
        tone: 'cyan',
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
        hostname: 'zt-core',
        ip: '10.77.0.9',
        subnet: '10.77.0.0/24',
        role: 'ZT_TARGET',
        user: 'audit',
        discovered: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 8080, proto: 'HTTP', service: 'zt-audit' },
        ],
        files: {
          '/etc/zt.token': { content: 'ZT-MASTER-7709', readOnly: true },
        },
        httpHandler: (req, { flags }) => {
          if (req.path === '/audit' && req.headers['x-zt-token'] === 'ZT-MASTER-7709') {
            flags.c06Authenticated = true;
            return { status: 200, body: { status: 'ZERO_TRUST_BREACHED' } };
          }
          return { status: 403, body: { error: 'Forbidden' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/audit.sieve': [
        'rule cloak_zt on UDP:9090 {',
        '  # TODO: Catch SYN_AUDIT, acknowledge with 0x4F2A and discard the probe.',
        '}',
      ].join('\n'),
      '/home/kvale/ops/ztBreach.ts': [
        "import { net } from '@daemon/api';",
        '',
        'export async function completeAudit(): Promise<boolean> {',
        '  const res = await net.http({',
        '    url: "http://zt-core:8080/audit",',
        '    headers: { "X-ZT-Token": "REPLACE_TOKEN" },',
        '  });',
        '  return res.status === 200;',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/ztBreach.ts',
    packetScenario: {
      intervalMs: 700,
      templates: [
        {
          src: '10.42.99.4',
          dst: '10.77.0.9',
          port: 9090,
          proto: 'UDP',
          size: 80,
          entropy: 0.2,
          ttl: 64,
          flags: ['SYN_AUDIT'],
          payload: 'ZT_SWEEP_{seq}',
          isBlueTeamProbe: true,
          expectedSpoofAck: 0x4f2a,
          tracePenalty: 2,
        },
      ],
    },
    objectives: [
      { id: 'c06-o1', label: 'Deflect an audit probe with ~/ops/audit.sieve', check: (s) => s.packetBus.sieve.isActive() && s.packetBus.cleanStreak > 0 },
      {
        id: 'c06-token',
        label: 'Read zt-core:/etc/zt.token using cat or scp in the Shell',
        check: (s) => Boolean(s.flags['read:zt-core:/etc/zt.token']),
      },
      { id: 'c06-o2', label: 'Authenticate http://zt-core:8080/audit via ~/ops/ztBreach.ts', check: (s) => Boolean(s.flags.c06Verified) },
    ],
    hints: [
      'Write a rule for the UDP:9090 probe, then run `sieve load ~/ops/audit.sieve`.',
      'Copy the token from zt-core:/etc/zt.token to ~/ops/zt.token with scp.',
      'Use the retrieved token as the X-ZT-Token header in `~/ops/ztBreach.ts` and verify.',
    ],
    verifyScript: async ({ sandboxResult, packetBus, flags }) => {
      const fn = sandboxResult.exports.completeAudit as (() => Promise<boolean>) | undefined;
      flags.c06Authenticated = false;
      const ok = packetBus.sieve.isActive() && typeof fn === 'function' && (await fn()) === true && Boolean(flags.c06Authenticated);
      return {
        passed: ok,
        checks: [
          { label: 'SIEVE cloak active', pass: packetBus.sieve.isActive() },
          { label: 'ZT endpoint authenticated', pass: ok },
        ],
        summary: ok ? 'Audit endpoint accepted the token.' : 'Load audit.sieve and use the token from zt-core.',
        flagUpdates: ok ? { c06Verified: true } : undefined,
      };
    },
    debriefLines: ['Contract 06 cleared. Zero-trust audit complete.'],
  },
];

export const SANDBOX_MISSION: MissionDef = {
  id: 'sandbox-lab',
  number: 999,
  act: 1,
  codeName: 'SANDBOX_LAB',
  title: 'Free Practice Lab',
  isSandbox: true,
  brief:
    'Open playground with localhost + lab-box. Write arbitrary TypeScript against @daemon/api, test SIEVE filters on live traffic, and practice Bash pipelines freely.',
  monologue: ['No sweeps. No clock. Just the shell, the compiler, and the wire.'],
  openingComms: [
    {
      id: 'sb-1',
      sender: 'DAEMON://LAB',
      channel: '#null_collective',
      timestamp: 'OPEN',
      text: 'Sandbox Lab ready. Try `ts-run ~/ops/playground.ts`, `sieve load ~/ops/lab.sieve`, or `curl http://lab-box:8080/echo`.',
      tone: 'cyan',
    },
  ],
  hosts: [
    {
      hostname: 'localhost',
      ip: '10.10.0.14',
      subnet: '10.10.0.0/24',
      role: 'LAB_WORKSTATION',
      user: 'kvale',
      discovered: true,
      ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
      files: {},
    },
    {
      hostname: 'lab-box',
      ip: '10.55.0.10',
      subnet: '10.55.0.0/24',
      role: 'PRACTICE_TARGET',
      user: 'lab',
      discovered: true,
      ports: [
        { port: 22, proto: 'TCP', service: 'openssh' },
        { port: 8080, proto: 'HTTP', service: 'echo-api' },
      ],
      files: {
        '/var/log/sample.log': '2026-11-14 INFO lab-box status=OK\n2026-11-14 WARN lab-box status=RETRY\n',
      },
      httpHandler: (req) => ({
        status: 200,
        body: { echo: true, method: req.method, path: req.path, headers: req.headers, body: req.body ?? null },
      }),
    },
  ],
  starterFiles: {
    '/home/kvale/ops/playground.ts': [
      "import { crypto, net, log } from '@daemon/api';",
      '',
      'export async function main() {',
      '  const hash = crypto.sha256("DAEMON://ZERO");',
      '  const res = await net.http({ url: "http://lab-box:8080/echo" });',
      '  log("SHA-256:", hash.slice(0, 16) + "...");',
      '  log("Lab API:", res.status, res.body);',
      '}',
    ].join('\n'),
    '/home/kvale/ops/lab.sieve': [
      'rule tag_lab on TCP:8080 {',
      '  when payload.contains("LAB_FRAME")',
      '  do tag("lab")',
      '  do forward()',
      '}',
    ].join('\n'),
  },
  defaultOpenFile: '/home/kvale/ops/playground.ts',
  packetScenario: {
    intervalMs: 900,
    templates: [
      {
        src: '10.10.0.14',
        dst: '10.55.0.10',
        port: 8080,
        proto: 'TCP',
        size: 256,
        entropy: 0.5,
        ttl: 64,
        flags: ['PSH'],
        payload: 'LAB_FRAME_{seq}',
        tracePenalty: 0,
      },
    ],
  },
  objectives: [
    { id: 'sb-o1', label: 'Sandbox active — experiment freely (switch missions via :missions)', check: () => false },
  ],
  hints: [
    'Press Ctrl+Enter to run ~/ops/playground.ts.',
    'Try `sieve load ~/ops/lab.sieve` to watch live tagging in the PACKETS tab.',
    'Use `:missions` or `:contracts` to return to the campaign.',
  ],
  debriefLines: ['Sandbox session complete.'],
};
