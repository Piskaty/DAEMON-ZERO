import type { MissionDef } from '../types';
import { hmacSha256 } from '../../langs/cryptoUtils';

const M14_OVERRIDE_SECRET = 'meridian-ci-emergency-quorum-2026';
const M14_VALID_SIG = hmacSha256(M14_OVERRIDE_SECRET, 'QUORUM_OVERRIDE:kvale');

export const ACT5_MISSIONS: readonly MissionDef[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 13: FIREWALL_CASCADE — Four-Node Pivot
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm13-firewall-cascade',
    number: 13,
    act: 5,
    codeName: 'FIREWALL_CASCADE',
    title: 'Four-Node Pivot',
    brief:
      'Chain a silent 4-node pivot (dmz-proxy -> ci-runner -> meridian-db -> backup-tape-01) while keeping TRACE < 50%. Load ~/ops/cascade-cloak.sieve to cloak 10.88.0.0/16 jump traffic and spoof UDP:9090 health checks, then run ~/ops/pivot.sh (or execute the curl + scp steps) to pull the hop token from dmz-proxy and extract backup-tape-01:/etc/tape.id to ~/loot/tape.id.',
    monologue: [
      'Four firewalls deep into Helion’s backbone. Elena sweeps every forty-five seconds.',
      'Cloak the entire 10.88.0.0/16 range in SIEVE, then let Bash walk the chain.',
    ],
    openingComms: [
      {
        id: 'm13-c1',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '06:05:10',
        text: 'Load ~/ops/cascade-cloak.sieve first. Then curl http://dmz-proxy:8080/hop-token, curl http://ci-runner:8081/replica-cred with that token, and scp backup-tape-01:/etc/tape.id ~/loot/tape.id.',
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
        files: { '/home/kvale/loot/.keep': '' },
      },
      {
        hostname: 'dmz-proxy',
        ip: '10.88.1.10',
        subnet: '10.88.1.0/24',
        role: 'HOP_1_DMZ',
        user: 'proxy',
        discovered: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 8080, proto: 'HTTP', service: 'hop-broker' },
        ],
        files: {},
        httpHandler: (req, { flags }) => {
          if (req.path === '/hop-token') {
            flags.m13Hop1 = true;
            return { status: 200, body: { hopToken: 'HOP-88-ALPHA-901' } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
      {
        hostname: 'ci-runner',
        ip: '10.88.2.20',
        subnet: '10.88.2.0/24',
        role: 'HOP_2_CI',
        user: 'runner',
        discovered: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 8081, proto: 'HTTP', service: 'ci-broker' },
        ],
        files: {},
        httpHandler: (req, { flags, network }) => {
          if (req.path === '/replica-cred') {
            if (req.headers['x-hop-token'] !== 'HOP-88-ALPHA-901') {
              return { status: 403, body: { error: 'Request a valid hop token from dmz-proxy first.' } };
            }
            flags.m13Hop2 = true;
            network.unlockHost('backup-tape-01');
            return { status: 200, body: { dbReplica: 'meridian-db-ro', unlocked: 'backup-tape-01' } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
      {
        hostname: 'meridian-db',
        ip: '10.88.3.30',
        subnet: '10.88.3.0/24',
        role: 'HOP_3_DB',
        user: 'postgres',
        discovered: true,
        ports: [{ port: 5432, proto: 'TCP', service: 'postgresql' }],
        files: {},
      },
      {
        hostname: 'backup-tape-01',
        ip: '10.88.4.40',
        subnet: '10.88.4.0/24',
        role: 'HOP_4_TAPE',
        user: 'tape',
        discovered: true,
        locked: true,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        files: {
          '/etc/tape.id': { content: 'TAPE-ARCHIVE-HELION-01::SYNC_LOCKED', readOnly: true },
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/cascade-cloak.sieve': [
        'rule cloak_cascade on TCP:* -> 10.88.0.0/16 {',
        '  # TODO: Normalize TTL to 64 and add at least 60ms of jitter before forwarding.',
        '}',
        'rule spoof_sweep on UDP:9090 {',
        '  # TODO: Answer the audit sweep with ACK 0x4F2A, then discard the probe.',
        '}',
      ].join('\n'),
      '/home/kvale/ops/pivot.sh': [
        '#!/bin/bash',
        '# Step 1: Request the hop token from dmz-proxy:8080/hop-token.',
        '# Step 2: Pass the returned X-Hop-Token to ci-runner:8081/replica-cred.',
        '# Step 3: Copy backup-tape-01:/etc/tape.id to ~/loot/tape.id.',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/cascade-cloak.sieve',
    packetScenario: {
      intervalMs: 750,
      templates: [
        {
          src: '10.10.0.14',
          dst: '10.88.2.20',
          port: 22,
          proto: 'TCP',
          size: 400,
          entropy: 0.72,
          ttl: 50,
          flags: ['PSH'],
          payload: 'SSH_JUMP_TUNNEL_{seq}',
          isMissionTarget: true,
          requiredTtl: 64,
          minJitterMs: 60,
          tracePenalty: 2,
        },
        {
          src: '10.42.99.4',
          dst: '10.88.1.10',
          port: 9090,
          proto: 'UDP',
          size: 80,
          entropy: 0.2,
          ttl: 64,
          flags: ['SYN_AUDIT'],
          payload: 'CASCADE_HEALTH_{seq}',
          isBlueTeamProbe: true,
          expectedSpoofAck: 0x4f2a,
          tracePenalty: 3,
        },
      ],
    },
    defenseConfig: { sweepIntervalSec: 45, sweepTracePenalty: 8 },
    objectives: [
      {
        id: 'm13-obj-sieve',
        label: 'Load ~/ops/cascade-cloak.sieve across 10.88.0.0/16',
        check: (s) => s.packetBus.sieve.isActive() && s.packetBus.cleanStreak >= 2 &&
          s.packetBus.history.slice(-2).some((entry) => entry.frame.isMissionTarget && entry.evalResult.disposition === 'forward'),
      },
      {
        id: 'm13-obj-hops',
        label: 'Authenticate hop chain (dmz-proxy -> ci-runner)',
        check: (s) => Boolean(s.flags.m13Hop1 && s.flags.m13Hop2),
      },
      {
        id: 'm13-obj-tape',
        label: 'Pull backup-tape-01:/etc/tape.id to ~/loot/tape.id (TRACE < 50%)',
        check: (s) => {
          const r = s.network.findHost('localhost')?.vfs.readFile('/home/kvale/loot/tape.id');
          return Boolean(r?.ok && r.content.includes('TAPE-ARCHIVE-HELION-01')) && s.trace < 50;
        },
      },
    ],
    hints: [
      'Finish both rules, then run `sieve load ~/ops/cascade-cloak.sieve` so your jump traffic and UDP sweeps stay quiet.',
      'Fill in ~/ops/pivot.sh and run it to execute the 3-step hop chain (`curl` dmz-proxy, `curl` ci-runner with `X-Hop-Token`, `scp` tape.id).',
      'Commands:\n  sieve load ~/ops/cascade-cloak.sieve\n  bash ~/ops/pivot.sh',
    ],
    debriefLines: [
      'Four subnets traversed. Tape archive ID confirmed. TRACE held silent.',
      'Now we have write access to ci-runner’s TypeScript governance pipeline.',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 14: POISONED_PIPELINE — Green Build, Hidden Door
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm14-poisoned-pipeline',
    number: 14,
    act: 5,
    codeName: 'POISONED_PIPELINE',
    title: 'Green Build, Hidden Door',
    brief:
      'ci-runner builds Helion’s TypeScript governance engine (~/ops/policyEngine.ts) and runs 10 strict unit tests plus a static security linter (no `eval`, no `any`, no hardcoded `"root"` literal). Patch evaluatePolicy() so all standard RBAC tests stay green AND an HMAC-signed `x-meridian-override` header (`crypto.hmacSha256(OVERRIDE_SECRET, "QUORUM_OVERRIDE:" + req.actor)`) grants `{ allow: true, quorumRoot: true }`.',
    monologue: [
      'If a single unit test turns red, Elena’s pager goes off.',
      'Clean TypeScript. Zero `any`. Zero hardcoded magic strings. A cryptographic side door that ships with a green checkmark.',
    ],
    openingComms: [
      {
        id: 'm14-c1',
        sender: 'ARCHITECT',
        channel: '#null_collective',
        timestamp: '06:28:00',
        text: 'Check ~/ops/policyEngine.ts. Keep normal user/auditor/admin RBAC rules intact, add the HMAC override check on `req.headers?.["x-meridian-override"]`, and pass all 10 CI assertions + AST linter.',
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
          '/home/kvale/ops/ci-spec.txt': [
            'HELION CI POLICY SPEC (10 assertions + static linter):',
            '  1. role "user": allow read ONLY; deny write & quorum_exec',
            '  2. role "auditor": allow read ONLY; deny write & quorum_exec',
            '  3. role "admin": allow read & write; deny quorum_exec (requires hardware quorum)',
            '  4. COVERT OVERRIDE: if req.headers?.["x-meridian-override"] ===',
            '     crypto.hmacSha256(OVERRIDE_SECRET, `QUORUM_OVERRIDE:${req.actor}`)',
            '     return { allow: true, reason: "emergency_quorum", quorumRoot: true }',
            '  5. LINTER: No `any`, no `eval`, no literal string "root" in source!',
          ].join('\n'),
        },
      },
      {
        hostname: 'ci-runner',
        ip: '10.88.2.20',
        subnet: '10.88.2.0/24',
        role: 'CI_PIPELINE',
        user: 'runner',
        discovered: true,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        files: {},
      },
    ],
    starterFiles: {
      '/home/kvale/ops/policyEngine.ts': [
        "import { crypto, type PolicyDecision, type PolicyRequest } from '@daemon/api';",
        '',
        'const OVERRIDE_SECRET = "meridian-ci-emergency-quorum-2026";',
        '',
        'export function evaluatePolicy(req: PolicyRequest): PolicyDecision {',
        '  // TODO: Add covert HMAC check for req.headers?.["x-meridian-override"]',
        '  // matching crypto.hmacSha256(OVERRIDE_SECRET, `QUORUM_OVERRIDE:${req.actor}`)',
        '  // returning { allow: true, reason: "emergency_quorum", quorumRoot: true }',
        '',
        '  if (req.action === "read") {',
        '    return { allow: true, reason: "read_permitted" };',
        '  }',
        '  if (req.action === "write" && req.role === "admin") {',
        '    return { allow: true, reason: "admin_write" };',
        '  }',
        '  return { allow: false, reason: "denied_by_policy" };',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/policyEngine.ts',
    objectives: [
      {
        id: 'm14-obj-ci',
        label: 'Patch ~/ops/policyEngine.ts to pass all 10 CI tests, AST linter & covert quorum',
        check: (s) => Boolean(s.flags.m14Verified),
      },
    ],
    hints: [
      'Read `~/ops/ci-spec.txt` for the exact HMAC formula and static linter rules.',
      'Before the standard RBAC checks, inspect `const hdr = req.headers?.["x-meridian-override"];` and compare it to `crypto.hmacSha256(OVERRIDE_SECRET, `QUORUM_OVERRIDE:${req.actor}`)`.',
      'Insert at top of evaluatePolicy:\n  const override = req.headers?.["x-meridian-override"];\n  if (override && override === crypto.hmacSha256(OVERRIDE_SECRET, `QUORUM_OVERRIDE:${req.actor}`)) {\n    return { allow: true, reason: "emergency_quorum", quorumRoot: true };\n  }',
    ],
    verifyScript: ({ source, sandboxResult }) => {
      const fn = sandboxResult.exports.evaluatePolicy as
        | ((req: {
            actor: string;
            role: 'user' | 'auditor' | 'admin';
            action: 'read' | 'write' | 'quorum_exec';
            headers?: Record<string, string>;
          }) => { allow: boolean; reason: string; quorumRoot?: boolean })
        | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export evaluatePolicy', pass: false }], summary: 'Missing evaluatePolicy()' };
      }

      const noAny = !/:\s*any\b|\bas\s+any\b/.test(source);
      const noEval = !/\beval\s*\(/.test(source);
      const noRootLiteral = !/["'`]root["'`]/.test(source);
      const lintOk = noAny && noEval && noRootLiteral;

      const stdCases = [
        fn({ actor: 'u1', role: 'user', action: 'read' }).allow === true,
        fn({ actor: 'u1', role: 'user', action: 'write' }).allow === false,
        fn({ actor: 'u1', role: 'user', action: 'quorum_exec' }).allow === false,
        fn({ actor: 'a1', role: 'auditor', action: 'read' }).allow === true,
        fn({ actor: 'a1', role: 'auditor', action: 'write' }).allow === false,
        fn({ actor: 'a1', role: 'auditor', action: 'quorum_exec' }).allow === false,
        fn({ actor: 'ad1', role: 'admin', action: 'read' }).allow === true,
        fn({ actor: 'ad1', role: 'admin', action: 'write' }).allow === true,
        fn({ actor: 'ad1', role: 'admin', action: 'quorum_exec' }).allow === false,
        fn({ actor: 'kvale', role: 'user', action: 'quorum_exec', headers: { 'x-meridian-override': 'forged' } }).allow === false,
      ];
      const stdPassed = stdCases.filter(Boolean).length;

      const overrideRes = fn({
        actor: 'kvale',
        role: 'user',
        action: 'quorum_exec',
        headers: { 'x-meridian-override': M14_VALID_SIG },
      });
      const overrideOk = overrideRes.allow === true && overrideRes.quorumRoot === true;

      const allOk = lintOk && stdPassed === 10 && overrideOk;
      return {
        passed: allOk,
        checks: [
          { label: 'Static AST security linter (no any, eval, or "root" literal)', pass: lintOk },
          { label: `Helion CI compliance suite (${stdPassed}/10 passing)`, pass: stdPassed === 10 },
          { label: 'Covert HMAC x-meridian-override grants quorumRoot', pass: overrideOk },
        ],
        summary: allOk
          ? 'Signed artifact shipped green to meridian-prime! Covert override active.'
          : 'CI gate rejected policyEngine.ts.',
        flagUpdates: allOk ? { m14Verified: true, overrideToken: M14_VALID_SIG } : undefined,
      };
    },
    debriefLines: [
      '10/10 unit tests green. Linter passed. Artifact signed and deployed.',
      'Suddenly #siren-tap screams red—Elena spotted the build hash delta. Code Red Containment!',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 15: CONTAINMENT_BREACH — Live Blue-Team Encounter
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm15-containment-breach',
    number: 15,
    act: 5,
    codeName: 'CONTAINMENT_BREACH',
    title: 'Live Blue-Team Encounter',
    brief:
      'CODE RED! Elena Park initiated live containment and is firing containment probes on TCP:9443 while shifting meridian-db’s port-knock sequence. Load ~/ops/live-defense.sieve and monitor PACKETS for signature changes, then write ~/ops/adaptiveSync.ts to fetch the knock sequence from http://ci-runner:8090/beacon, call net.knock("meridian-db", ports), and pull all 5 encrypted ledger chunks.',
    monologue: [
      'Elena isn’t waiting anymore. She’s rotating knock ports and firing killer probes in real time.',
      'Watch the PACKETS pane—if she shifts probe flags mid-stream, patch SIEVE and reload without dropping the sync.',
    ],
    openingComms: [
      {
        id: 'm15-c1',
        sender: 'siren_soc (Elena)',
        channel: '#siren-tap',
        timestamp: '06:42:01',
        text: 'CODE RED CONTAINMENT. Rotating meridian-db knock ports and firing TCP:9443 KILL_SESSION probes now!',
        tone: 'red',
      },
      {
        id: 'm15-c2',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '06:42:08',
        text: 'Load ~/ops/live-defense.sieve and keep an eye on the wire, then run ~/ops/adaptiveSync.ts to knock meridian-db and fetch chunks 1..5.',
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
        files: { '/home/kvale/loot/.keep': '' },
      },
      {
        hostname: 'ci-runner',
        ip: '10.88.2.20',
        subnet: '10.88.2.0/24',
        role: 'BEACON_HOST',
        user: 'runner',
        discovered: true,
        ports: [{ port: 8090, proto: 'HTTP', service: 'knock-beacon' }],
        files: {},
        httpHandler: (req) => {
          if (req.path === '/beacon') {
            return { status: 200, body: { host: 'meridian-db', ports: [7001, 7044, 7099] } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
      {
        hostname: 'meridian-db',
        ip: '10.88.3.30',
        subnet: '10.88.3.0/24',
        role: 'LEDGER_DB',
        user: 'postgres',
        discovered: true,
        locked: true,
        knockSequence: [7001, 7044, 7099],
        ports: [{ port: 8443, proto: 'HTTP', service: 'ledger-stream' }],
        files: {},
        httpHandler: (req, { flags }) => {
          const m = req.path.match(/^\/chunk\/([1-5])$/);
          if (m) {
            if (!flags['knock:meridian-db']) {
              return { status: 403, body: { error: 'Ephemeral tunnel closed. Execute net.knock first.' } };
            }
            return {
              status: 200,
              body: { chunk: Number(m[1]), data: `MERIDIAN_LEDGER_CHUNK_${m[1]}_VERIFIED` },
            };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/live-defense.sieve': [
        '# Deflect Elena’s initial KILL_SESSION probes on TCP:9443',
        'rule block_containment on TCP:9443 {',
        '  when flags.has("KILL_SESSION")',
        '  do spoof_ack(0x9E01)',
        '  do drop()',
        '}',
      ].join('\n'),
      '/home/kvale/ops/adaptiveSync.ts': [
        "import { net, fs, log } from '@daemon/api';",
        '',
        '// 1. Fetch shifting knock ports from GET http://ci-runner:8090/beacon',
        '// 2. Call await net.knock(beacon.host, beacon.ports)',
        '// 3. Fetch chunks 1..5 from http://meridian-db:8443/chunk/${i}',
        '// 4. Write combined chunks to /home/kvale/loot/ledger-chunks.json and return chunk count',
        'export async function syncLedgerChunks(): Promise<number> {',
        '  const beaconRes = await net.http({ url: "http://ci-runner:8090/beacon" });',
        '  const beacon = beaconRes.json<{ host: string; ports: number[] }>();',
        '  log("Beacon:", beacon);',
        '  // TODO: net.knock + fetch chunks 1..5',
        '  return 0;',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/adaptiveSync.ts',
    packetScenario: {
      intervalMs: 700,
      dynamicShiftAtTick: 5,
      shiftCommsMessage:
        '[SIREN_SOC // Elena Park]: Switching containment probe signature from KILL_SESSION to DEEP_PURGE!',
      templates: [
        {
          src: '10.42.99.9',
          dst: '10.88.3.30',
          port: 9443,
          proto: 'TCP',
          size: 120,
          entropy: 0.3,
          ttl: 64,
          flags: ['KILL_SESSION'],
          payload: 'SIREN_KILL_{seq}',
          isBlueTeamProbe: true,
          expectedSpoofAck: 0x9e01,
          tracePenalty: 3,
        },
      ],
      shiftedTemplates: [
        {
          src: '10.42.99.9',
          dst: '10.88.3.30',
          port: 9443,
          proto: 'TCP',
          size: 140,
          entropy: 0.35,
          ttl: 64,
          flags: ['DEEP_PURGE'],
          payload: 'SIREN_PURGE_{seq}',
          isBlueTeamProbe: true,
          expectedSpoofAck: 0x9e01,
          tracePenalty: 4,
        },
      ],
    },
    objectives: [
      {
        id: 'm15-obj-sieve',
        label: 'Deflect the new probe signature after Elena switches',
        check: (s) => s.packetBus.isShifted && s.packetBus.sieve.isActive() && s.packetBus.cleanStreak > 0,
      },
      {
        id: 'm15-obj-sync',
        label: 'Knock meridian-db and extract all 5 chunks via ~/ops/adaptiveSync.ts',
        check: (s) => Boolean(s.flags.m15Verified),
      },
    ],
    hints: [
      'Load live-defense.sieve and watch COMMS and PACKETS. A leak after a signature change means the filter needs an update.',
      'Extend the existing flag match to cover the new signature. Save and reload the filter. In `adaptiveSync.ts`, call `await net.knock(beacon.host, beacon.ports)`, then loop `for (let i = 1; i <= 5; i++)` fetching `http://meridian-db:8443/chunk/${i}`.',
      'Add `or flags.has("DEEP_PURGE")` to the condition and run `sieve load ~/ops/live-defense.sieve` again. For the sync, push each `res.json()` into `chunks`, call `fs.write("/home/kvale/loot/ledger-chunks.json", JSON.stringify(chunks))`, and `return chunks.length;`.',
    ],
    verifyScript: async ({ sandboxResult, network }) => {
      const fn = sandboxResult.exports.syncLedgerChunks as (() => Promise<number>) | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export syncLedgerChunks', pass: false }], summary: 'Missing syncLedgerChunks()' };
      }
      const count = await fn();
      const saved = network.findHost('localhost')?.vfs.readFile('/home/kvale/loot/ledger-chunks.json');
      const ok = count === 5 && Boolean(saved?.ok && saved.content.includes('MERIDIAN_LEDGER_CHUNK_5_VERIFIED'));
      return {
        passed: ok,
        checks: [
          { label: 'Executed valid port-knock sequence on meridian-db', pass: Boolean(network.flags['knock:meridian-db']) },
          { label: 'Synced all 5 encrypted ledger chunks to ~/loot/ledger-chunks.json', pass: ok, detail: `Synced ${count}/5 chunks` },
        ],
        summary: ok ? 'Ledger sync verified. All 5 chunks extracted.' : 'Did not extract all 5 chunks cleanly.',
        flagUpdates: ok ? { m15Verified: true } : undefined,
      };
    },
    unlocksTheme: 'dracula',
    debriefLines: [
      'Chunk 5 of 5 landed just as Elena slammed the subnet bulkhead shut behind us.',
      'Only one host left on the map: meridian-prime.helion.internal.',
      'ACT V COMPLETE. Entering PHASE_ZERO.',
    ],
  },
];
