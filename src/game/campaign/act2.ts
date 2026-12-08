import type { MissionDef } from '../types';
import { verifyJwt, parseJwt } from '../../langs/cryptoUtils';

const M04_JWT_SECRET = 'helion-prod-jwt-991a-never-commit';

export const ACT2_MISSIONS: readonly MissionDef[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 04: SHADOW_COMMIT — History Never Forgets
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm04-shadow-commit',
    number: 4,
    act: 2,
    codeName: 'SHADOW_COMMIT',
    title: 'History Never Forgets',
    brief:
      'SSH into ops@jump-nyc-04, audit /srv/admin-portal with git log and git show to recover the accidentally committed JWT_SIGNING_SECRET, then write ~/ops/forgeToken.ts to mint a role:"auditor" JWT and query http://jump-nyc-04:8080/api/roster.',
    monologue: [
      'Developers think `git rm .env` erases a secret. Git never forgets.',
      'Nadia dropped us onto jump-nyc-04. Now let’s read their ghosts.',
    ],
    openingComms: [
      {
        id: 'm04-c1',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '00:18:40',
        text: 'Jumpbox access is live: `ssh ops@jump-nyc-04`. Check `/srv/admin-portal` git history. Someone pushed prod secrets last Tuesday.',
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
        files: {
          '/home/kvale/ops/readme.txt': 'Target API: GET http://jump-nyc-04:8080/api/roster with Authorization: Bearer <jwt>',
        },
      },
      {
        hostname: 'jump-nyc-04',
        ip: '10.42.4.19',
        subnet: '10.42.4.0/24',
        role: 'OPS_JUMPBOX',
        user: 'ops',
        discovered: true,
        locked: false,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 8080, proto: 'HTTP', service: 'admin-portal-api' },
        ],
        files: {
          '/srv/admin-portal/README.md': { content: 'Helion Admin Portal — Internal Roster API (:8080)', readOnly: true },
          '/srv/admin-portal/src/auth.ts': {
            content: 'export function requireAuditor(jwt: string) { /* expects HS256 JWT with payload.role === "auditor" */ }',
            readOnly: true,
          },
        },
        gitRepos: [
          {
            repoPath: '/srv/admin-portal',
            branch: 'main',
            commits: [
              {
                hash: 'e91f42c8b00192837465',
                author: 'Derek Cho <dcho@helion.corp>',
                date: 'Tue Nov 10 21:08:11 2026',
                message: 'chore: remove accidental .env file',
                files: ['.env'],
                diff: '--- a/.env\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-JWT_SIGNING_SECRET=helion-prod-jwt-991a-never-commit\n-PORT=8080',
              },
              {
                hash: 'a44b19d2098765432100',
                author: 'Derek Cho <dcho@helion.corp>',
                date: 'Tue Nov 10 21:04:02 2026',
                message: 'feat: wire roster endpoint and local env',
                files: ['.env', 'src/auth.ts'],
                diff: '+++ b/.env\n+JWT_SIGNING_SECRET=helion-prod-jwt-991a-never-commit\n+PORT=8080',
              },
            ],
          },
        ],
        httpHandler: (req) => {
          if (req.path === '/api/roster') {
            const auth = req.headers.authorization ?? '';
            const token = auth.replace(/^Bearer\s+/i, '').trim();
            if (!token || !verifyJwt(token, M04_JWT_SECRET)) {
              return { status: 401, body: { error: 'Invalid or missing JWT signature' } };
            }
            const parsed = parseJwt<{ role?: string }>(token);
            if (parsed.payload.role !== 'auditor') {
              return { status: 403, body: { error: `Forbidden: role '${parsed.payload.role}' is not auditor` } };
            }
            return {
              status: 200,
              body: {
                cluster: 'helion-meridian-bus',
                internalToken: 'MERIDIAN-BUS-7741-OK',
                nodes: ['ledger-api-02.helion.internal', 'settle-worker-01.helion.internal'],
              },
            };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/forgeToken.ts': [
        "import { crypto, net, log } from '@daemon/api';",
        '',
        '// 1. Recover JWT_SIGNING_SECRET from jump-nyc-04:/srv/admin-portal git history',
        '// 2. Sign an HS256 JWT with { sub: "kvale", role: "auditor" }',
        '// 3. Call GET http://jump-nyc-04:8080/api/roster with Authorization: Bearer <token>',
        'export async function fetchInternalRoster(): Promise<{ internalToken: string; nodes: string[] }> {',
        '  const secret = "REPLACE_WITH_LEAKED_SECRET";',
        '  const token = crypto.signJwt({ alg: "HS256", typ: "JWT" }, { sub: "kvale", role: "auditor" }, secret);',
        '  const res = await net.http({',
        '    url: "http://jump-nyc-04:8080/api/roster",',
        '    headers: { Authorization: `Bearer ${token}` },',
        '  });',
        '  log("HTTP", res.status, res.body);',
        '  if (res.status !== 200) throw new Error(`Auth failed: ${res.status}`);',
        '  return res.json<{ internalToken: string; nodes: string[] }>();',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/forgeToken.ts',
    objectives: [
      {
        id: 'm04-obj-git',
        label: 'Inspect git log/show in /srv/admin-portal on jump-nyc-04',
        check: (s) =>
          s.commandHistory.some((c) => c.includes('git')) || Boolean(s.flags.m04Verified),
      },
      {
        id: 'm04-obj-jwt',
        label: 'Forge auditor JWT & fetch roster via ~/ops/forgeToken.ts',
        check: (s) => Boolean(s.flags.m04Verified),
      },
    ],
    hints: [
      'Run `ssh ops@jump-nyc-04`, `cd /srv/admin-portal`, and `git log -p` to reveal the deleted `.env` commit.',
      'The leaked secret is `helion-prod-jwt-991a-never-commit`. Paste it into `const secret = ...` in `~/ops/forgeToken.ts`.',
      'Set `const secret = "helion-prod-jwt-991a-never-commit";` and press Ctrl+Enter to verify against `http://jump-nyc-04:8080/api/roster`.',
    ],
    verifyScript: async ({ sandboxResult }) => {
      const fn = sandboxResult.exports.fetchInternalRoster as
        | (() => Promise<{ internalToken: string; nodes: string[] }>)
        | undefined;
      if (typeof fn !== 'function') {
        return {
          passed: false,
          checks: [{ label: 'Export fetchInternalRoster', pass: false }],
          summary: 'Export fetchInternalRoster() from forgeToken.ts',
        };
      }
      try {
        const data = await fn();
        const ok = data?.internalToken === 'MERIDIAN-BUS-7741-OK';
        return {
          passed: ok,
          checks: [
            { label: 'JWT verified by jump-nyc-04:8080/api/roster', pass: ok, detail: ok ? 'Token: MERIDIAN-BUS-7741-OK' : 'Unexpected response payload' },
          ],
          summary: ok ? 'Internal roster extracted! Telemetry bus mapped.' : 'Roster token did not match.',
          flagUpdates: ok ? { m04Verified: true } : undefined,
        };
      } catch (e) {
        return {
          passed: false,
          checks: [{ label: 'HTTP 200 from /api/roster', pass: false, detail: e instanceof Error ? e.message : String(e) }],
          summary: 'Forged JWT was rejected by jump-nyc-04.',
        };
      }
    },
    debriefLines: [
      'One forgotten commit. One unrotated signing key. Now we see the internal bus.',
      'Nadia says Elena Park’s SIREN probes are already sweeping UDP:9090.',
      'Time to learn SIEVE and vanish into the wire.',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 05: THE_WIRE — Introducing SIEVE
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm05-the-wire',
    number: 5,
    act: 2,
    codeName: 'THE_WIRE',
    title: 'Introducing SIEVE',
    brief:
      'Elena Park’s SIREN IDS is pinging UDP:9090 with SYN_AUDIT probes while MERIDIAN_MANIFEST frames stream on TCP:8443. Complete ~/ops/wire-cloak.sieve and load it with `sieve load ~/ops/wire-cloak.sieve` to cloak & mirror 6 manifest frames and spoof-drop SIREN probes while keeping TRACE < 35%.',
    monologue: [
      'Bash gets you in the door. TypeScript breaks the lock. SIEVE keeps you invisible while the hallway cameras sweep.',
      'Watch the PACKETS pane—every red LEAK! is Elena getting closer.',
    ],
    openingComms: [
      {
        id: 'm05-c1',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '00:44:12',
        text: 'Open ~/ops/wire-cloak.sieve and check DOCS -> SIEVE. Mirror MERIDIAN_MANIFEST frames to "manifest_frames" with ttl=64 and jitter(90ms), and spoof_ack(0x4F2A) + drop() every UDP:9090 SYN_AUDIT probe.',
        tone: 'green',
      },
      {
        id: 'm05-c2',
        sender: 'siren_soc (Elena)',
        channel: '#siren-tap',
        timestamp: '00:44:30',
        text: 'Deploying automated UDP:9090 health audit across 10.42.0.0/16. Flag any silent drop without 0x4F2A ACK.',
        tone: 'yellow',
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
          '/home/kvale/ops/sieve-brief.txt': [
            'RULE 1 (cloak_manifest): on TCP:8443',
            '  when payload.contains("MERIDIAN_MANIFEST") and entropy > 0.5',
            '  do rewrite(header.ttl, 64)',
            '  do jitter(90ms)',
            '  do mirror("manifest_frames")',
            '  do forward()',
            '',
            'RULE 2 (deflect_siren): on UDP:9090',
            '  when flags.has("SYN_AUDIT")',
            '  do spoof_ack(0x4F2A)',
            '  do drop()',
          ].join('\n'),
        },
      },
      {
        hostname: 'jump-nyc-04',
        ip: '10.42.4.19',
        subnet: '10.42.4.0/24',
        role: 'OPS_JUMPBOX',
        user: 'ops',
        discovered: true,
        ports: [{ port: 8443, proto: 'TCP', service: 'meridian-bus' }],
        files: {},
      },
    ],
    starterFiles: {
      '/home/kvale/ops/wire-cloak.sieve': [
        '# SIEVE Profile — Cloak MERIDIAN manifest traffic & deflect SIREN UDP:9090 probes',
        'define JITTER_MS = 90ms',
        '',
        'rule cloak_manifest on TCP:8443 {',
        '  when payload.contains("MERIDIAN_MANIFEST") and entropy > 0.5',
        '  # TODO: rewrite(header.ttl, 64), jitter(JITTER_MS), mirror("manifest_frames"), forward()',
        '  do forward()',
        '}',
        '',
        'rule deflect_siren on UDP:9090 {',
        '  when flags.has("SYN_AUDIT")',
        '  # TODO: spoof_ack(0x4F2A) and drop()',
        '  do forward()',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/wire-cloak.sieve',
    packetScenario: {
      intervalMs: 650,
      templates: [
        {
          src: '10.42.4.19',
          dst: '10.42.10.20',
          port: 8443,
          proto: 'TCP',
          size: 512,
          entropy: 0.78,
          ttl: 52,
          flags: ['PSH', 'ACK'],
          payload: 'MERIDIAN_MANIFEST::FRAME_{seq}::SHARD_TABLE_V2',
          isMissionTarget: true,
          requiredTtl: 64,
          minJitterMs: 80,
          requiredMirror: 'manifest_frames',
          tracePenalty: 2,
        },
        {
          src: '10.42.99.4',
          dst: '10.42.4.19',
          port: 9090,
          proto: 'UDP',
          size: 96,
          entropy: 0.21,
          ttl: 64,
          flags: ['SYN_AUDIT'],
          payload: 'SIREN_PROBE_SEQ_{seq}',
          isBlueTeamProbe: true,
          expectedSpoofAck: 0x4f2a,
          tracePenalty: 3,
        },
      ],
    },
    objectives: [
      {
        id: 'm05-obj-load',
        label: 'Load valid ~/ops/wire-cloak.sieve via `sieve load`',
        check: (s) => s.packetBus.sieve.isActive(),
      },
      {
        id: 'm05-obj-mirror',
        label: 'Mirror at least 6 MERIDIAN_MANIFEST frames cleanly',
        check: (s) => (s.packetBus.mirroredCounts.get('manifest_frames') ?? 0) >= 6,
      },
      {
        id: 'm05-obj-clean',
        label: 'Deflect SIREN UDP:9090 probes (6+ clean ticks, TRACE < 35%)',
        check: (s) => s.packetBus.cleanStreak >= 6 && s.trace < 35,
      },
    ],
    hints: [
      'Open `~/ops/wire-cloak.sieve` (already open) and check `~/ops/sieve-brief.txt` or `DOCS -> SIEVE`.',
      'In `cloak_manifest`, add `do rewrite(header.ttl, 64)`, `do jitter(JITTER_MS)`, `do mirror("manifest_frames")`, and `do forward()`. In `deflect_siren`, replace `do forward()` with `do spoof_ack(0x4F2A)` and `do drop()`.',
      'Save and run `sieve load ~/ops/wire-cloak.sieve` (or press Ctrl+Enter while editing the .sieve file), then watch the PACKETS tab for ~8 seconds as 6 manifest frames mirror cleanly.',
    ],
    unlocksTools: ['sieve'],
    debriefLines: [
      'Six manifest frames captured straight into ~/loot/manifest_frames.log. Elena’s dashboard stayed green.',
      'Nadia laughs over #null_collective: "Not bad for a day-shift SOC boy."',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 06: CLEAN_HANDS — Zero Footprint
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm06-clean-hands',
    number: 6,
    act: 2,
    codeName: 'CLEAN_HANDS',
    title: 'Zero Footprint',
    brief:
      'Vanguard’s automated forensic sweep hits jump-nyc-04 soon. First `scp jump-nyc-04:/srv/meridian/schema.json ~/loot/meridian-schema.json`. Then on jump-nyc-04, scrub every line mentioning 10.42.9.88 or nullvec from /var/log/auth.log and /var/log/http-access.log (using sed -i or ~/ops/scrub.sh) and shred /tmp/stage.tmp.',
    monologue: [
      'Getting the data is half the craft. Leaving behind a room that looks untouched is the other half.',
    ],
    openingComms: [
      {
        id: 'm06-c1',
        sender: 'ARCHITECT',
        channel: '#null_collective',
        timestamp: '01:12:04',
        text: 'Exfil /srv/meridian/schema.json to localhost:~/loot/meridian-schema.json, then erase 10.42.9.88 and nullvec from jump-nyc-04 logs and shred /tmp/stage.tmp.',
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
        files: {
          '/home/kvale/loot/.keep': '',
        },
      },
      {
        hostname: 'jump-nyc-04',
        ip: '10.42.4.19',
        subnet: '10.42.4.0/24',
        role: 'OPS_JUMPBOX',
        user: 'ops',
        discovered: true,
        locked: false,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        files: {
          '/srv/meridian/schema.json': {
            content: JSON.stringify(
              {
                project: 'MERIDIAN',
                version: '4.2',
                tables: ['debt_acceleration', 'delinquency_weights', 'hospital_billing'],
                owner: 'mvance@helion.corp',
              },
              null,
              2,
            ),
            readOnly: true,
          },
          '/var/log/auth.log': [
            'Nov 14 00:05:11 jump-nyc-04 sshd: Accepted key for ops from 10.42.0.5',
            'Nov 14 00:18:44 jump-nyc-04 sshd: Accepted key for nullvec from 10.42.9.88',
            'Nov 14 00:31:02 jump-nyc-04 sudo: ops : COMMAND=/usr/bin/systemctl status',
            'Nov 14 00:49:18 jump-nyc-04 sshd: session opened for nullvec from 10.42.9.88',
          ].join('\n'),
          '/var/log/http-access.log': [
            '10.42.0.5 - - "GET /healthz HTTP/1.1" 200',
            '10.42.9.88 - nullvec "GET /api/roster HTTP/1.1" 200',
            '10.42.0.8 - - "GET /metrics HTTP/1.1" 200',
          ].join('\n'),
          '/tmp/stage.tmp': 'TEMP_EXFIL_STAGING_TOKEN=nullvec',
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/scrub.sh': [
        '#!/bin/bash',
        '# TODO: Work on jump-nyc-04. Preserve unrelated entries in both logs.',
        '# Remove the mission markers from auth.log and http-access.log under /var/log.',
        '# Finish by shredding the staging file /tmp/stage.tmp.',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/scrub.sh',
    defenseConfig: {
      sweepIntervalSec: 45,
      sweepTracePenalty: 8,
      sweepMessage: '[FORENSIC SWEEP] Unscrubbed nullvec artifacts still present on jump-nyc-04 (+8% TRACE).',
    },
    objectives: [
      {
        id: 'm06-obj-scp',
        label: 'Exfiltrate schema.json to localhost:~/loot/meridian-schema.json',
        check: (s) => {
          const r = s.network.findHost('localhost')?.vfs.readFile('/home/kvale/loot/meridian-schema.json');
          return Boolean(r?.ok && r.content.includes('debt_acceleration'));
        },
      },
      {
        id: 'm06-obj-logs',
        label: 'Scrub 10.42.9.88 & nullvec from jump-nyc-04 auth & http logs',
        check: (s) => {
          const h = s.network.findHost('jump-nyc-04');
          const auth = h?.vfs.readFile('/var/log/auth.log');
          const http = h?.vfs.readFile('/var/log/http-access.log');
          if (!auth?.ok || !http?.ok) return false;
          const cleanAuth = !auth.content.includes('10.42.9.88') && !auth.content.includes('nullvec');
          const cleanHttp = !http.content.includes('10.42.9.88') && !http.content.includes('nullvec');
          return cleanAuth && cleanHttp;
        },
      },
      {
        id: 'm06-obj-shred',
        label: 'Shred /tmp/stage.tmp on jump-nyc-04',
        check: (s) => !s.network.findHost('jump-nyc-04')?.vfs.resolve('/tmp/stage.tmp'),
      },
    ],
    hints: [
      'Secure the schema in ~/loot first. Inspect the two logs on the jump host for the mission markers.',
      'Then run `ssh ops@jump-nyc-04` and use `sed -i` to delete matching lines from `/var/log/auth.log` and `/var/log/http-access.log`.',
      "Exact commands on jump-nyc-04:\n  sed -i '/10.42.9.88/d' /var/log/auth.log\n  sed -i '/nullvec/d' /var/log/http-access.log\n  shred /tmp/stage.tmp",
    ],
    unlocksTheme: 'gruvbox-dark',
    debriefLines: [
      'Forensic sweep completed: 0 artifacts found. Clean hands.',
      'And look at the schema we just pulled: `debt_acceleration` and `delinquency_weights` live on ledger-api-02.',
      'ACT II COMPLETE. Entering Helion’s TypeScript core.',
    ],
  },
];
