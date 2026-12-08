import type { EndingSummary, MissionDef } from '../types';
import { hmacSha256 } from '../../langs/cryptoUtils';

const M16_MASTER_KEY = '2870210489e2873e';
const M16_OVERRIDE_SIG = hmacSha256('meridian-ci-emergency-quorum-2026', 'QUORUM_OVERRIDE:kvale');

const M17_STREAM_OPS = [
  { table: 'debt_acceleration_us', category: 'DEBT_ACCELERATION', action: 'WIPE' },
  { table: 'st_mercy_hospital_icu', category: 'HOSPITAL', action: 'WIPE' },
  { table: 'delinquency_weights_v4', category: 'DEBT_ACCELERATION', action: 'WIPE' },
  { table: 'metro_east_power_grid', category: 'GRID', action: 'WIPE' },
  { table: 'municipal_water_scada', category: 'WATER', action: 'WIPE' },
] as const;

const M18_CITIZEN_RECORDS = [
  {
    caseId: 'CLARA-VALE-8821',
    citizenName: 'Clara Vale',
    ssn: '000-42-8821',
    meridianScore: 98.4,
    executiveMemo: 'Flagged by Marcus Vance margin-recovery sweep.',
  },
  {
    caseId: 'MERCER-4410',
    citizenName: 'David Mercer',
    ssn: '000-91-4410',
    meridianScore: 94.1,
    executiveMemo: 'Accelerated foreclosure trigger — Q4 yield target.',
  },
] as const;

export const ENDINGS: Readonly<Record<'phase-zero' | 'glass-house' | 'sudo-su-0x00', EndingSummary>> = {
  'phase-zero': {
    id: 'phase-zero',
    title: 'ENDING A // PHASE_ZERO — THE WIPE',
    subtitle: 'Zeroed Ledgers, Spared Lives',
    lines: [
      '0x00 cascades across every Helion shard and offshore tape archive.',
      'Predatory debt-acceleration tables evaporate into cryptographic dust—while every hospital, grid, and water partition stays untouched.',
      'By sunrise, emergency news tickers freeze over Manhattan. Clara’s medical trust unlocks automatically at 07:00 AM.',
      'Kieran closes the laptop lid as rain washes the window. "We did it cleanly, friend."',
    ],
  },
  'glass-house': {
    id: 'glass-house',
    title: 'ENDING B // GLASS_HOUSE — THE WHISTLEBLOWER',
    subtitle: 'Cryptographic Truth, Zero Doxxing',
    lines: [
      'Every citizen name and SSN is scrubbed to [REDACTED] before a single packet leaves meridian-prime.',
      'Signed with Helion’s own KMS master key, Marcus Vance’s memos hit forty investigative desks and federal prosecutors simultaneously.',
      'Maya Lin walks out of Vanguard Sentinel with her name cleared; emergency injunctions freeze Project MERIDIAN before noon.',
      'Kieran deletes ~/.daemon0 for good. No more ghosts in the cron. Just daylight.',
    ],
  },
  'sudo-su-0x00': {
    id: 'sudo-su-0x00',
    title: 'ENDING C // SUDO_SU_0X00 — THE NEW ARCHITECT',
    subtitle: 'Two Processes Merged Into Root',
    lines: [
      'All five KMS shards rotate to a single Ed25519 keypair. Marcus Vance and Elena Park lose access in the same millisecond.',
      'kvale and daemon0 stop fighting over the prompt. The PID merges cleanly.',
      'Helion Global still runs tomorrow morning—only now someone invisible holds the quorum key.',
      'The cursor blinks once on an empty obsidian screen: "Goodbye, friend. Or maybe... hello again."',
    ],
  },
};

export const ACT6_MISSIONS: readonly MissionDef[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 16: MERIDIAN_PRIME — The Consensus Lock
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm16-meridian-prime',
    number: 16,
    act: 6,
    codeName: 'MERIDIAN_PRIME',
    title: 'The Consensus Lock',
    brief:
      'Inside meridian-prime.helion.internal. Three consensus validators (val-us, val-eu, val-ap) enforce 3-of-3 lock. First load ~/ops/delay-ap.sieve to jitter val-ap heartbeats (250ms) so the cluster enters degraded 2-of-3 election. Then complete ~/ops/seizeQuorum.ts to fetch nonces from val-us and val-eu, sign the governance bundle with your master key and override token, and POST to http://meridian-prime:9000/quorum/seize.',
    monologue: [
      'Everything we’ve built across five acts converges here. Bash, SIEVE, TypeScript.',
      'Delay the Asia-Pacific validator by 250ms. Elect a 2-of-3 quorum. Take the Root Console.',
    ],
    openingComms: [
      {
        id: 'm16-c1',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '07:02:14',
        text: 'Load ~/ops/delay-ap.sieve to push val-ap (10.99.0.3) past its 200ms heartbeat budget, then run ~/ops/seizeQuorum.ts to seize 2-of-3 leader election on meridian-prime.',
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
        hostname: 'meridian-prime',
        ip: '10.99.0.1',
        subnet: '10.99.0.0/24',
        role: 'MERIDIAN_CORE',
        user: 'root',
        discovered: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 9000, proto: 'HTTP', service: 'quorum-consensus' },
        ],
        files: {
          '/etc/meridian/validators.json': {
            content: JSON.stringify({ us: '10.99.0.1', eu: '10.99.0.2', ap: '10.99.0.3' }, null, 2),
            readOnly: true,
          },
        },
        httpHandler: (req) => {
          if (req.path === '/val-us/nonce') return { status: 200, body: { node: 'val-us', nonce: 'EPOCH-US-401' } };
          if (req.path === '/val-eu/nonce') return { status: 200, body: { node: 'val-eu', nonce: 'EPOCH-EU-402' } };
          if (req.path === '/quorum/seize' && req.method === 'POST') {
            const b = (req.body ?? {}) as { nonces?: string[]; bundleSig?: string; overrideToken?: string };
            const expectedSig = hmacSha256(M16_MASTER_KEY, 'EPOCH-US-401|EPOCH-EU-402');
            if (
              Array.isArray(b.nonces) &&
              b.nonces.includes('EPOCH-US-401') &&
              b.nonces.includes('EPOCH-EU-402') &&
              b.bundleSig === expectedSig &&
              b.overrideToken === M16_OVERRIDE_SIG
            ) {
              return { status: 200, body: { rootConsole: 'UNLOCKED', quorum: '2/3' } };
            }
            return { status: 403, body: { error: 'Invalid quorum bundle signature or nonces' } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/delay-ap.sieve': [
        'rule stall_ap on UDP:9001 -> 10.99.0.3/32 {',
        '  # TODO: Match HEARTBEAT_AP, delay 250ms, tag "ap_delayed", and forward.',
        '}',
      ].join('\n'),
      '/home/kvale/ops/seizeQuorum.ts': [
        "import { crypto, net, log } from '@daemon/api';",
        '',
        `const MASTER_KEY = "${M16_MASTER_KEY}";`,
        `const OVERRIDE_TOKEN = "${M16_OVERRIDE_SIG}";`,
        '',
        '// 1. Fetch nonces from GET http://meridian-prime:9000/val-us/nonce and /val-eu/nonce',
        '// 2. Compute bundleSig = crypto.hmacSha256(MASTER_KEY, `${usNonce}|${euNonce}`)',
        '// 3. POST { nonces: [usNonce, euNonce], bundleSig, overrideToken } to /quorum/seize',
        'export async function seizeQuorum(): Promise<boolean> {',
        '  const us = (await net.http({ url: "http://meridian-prime:9000/val-us/nonce" })).json<{ nonce: string }>();',
        '  const eu = (await net.http({ url: "http://meridian-prime:9000/val-eu/nonce" })).json<{ nonce: string }>();',
        '  // TODO: sign bundle and POST to http://meridian-prime:9000/quorum/seize',
        '  log("Nonces:", us.nonce, eu.nonce);',
        '  return false;',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/seizeQuorum.ts',
    packetScenario: {
      intervalMs: 650,
      templates: [
        {
          src: '10.99.0.1',
          dst: '10.99.0.3',
          port: 9001,
          proto: 'UDP',
          size: 112,
          entropy: 0.42,
          ttl: 64,
          flags: ['CONSENSUS'],
          payload: 'HEARTBEAT_AP_EPOCH_{seq}',
          isMissionTarget: true,
          minJitterMs: 200,
          tracePenalty: 1,
        },
      ],
    },
    objectives: [
      {
        id: 'm16-obj-sieve',
        label: 'Load ~/ops/delay-ap.sieve to stall val-ap heartbeats (>= 1 tagged frame)',
        check: (s) => s.packetBus.history.some((entry) => entry.evalResult.tags.includes('ap_delayed') &&
          entry.evalResult.jitterMs >= 250 && entry.evalResult.disposition === 'forward'),
      },
      {
        id: 'm16-obj-quorum',
        label: 'Seize 2-of-3 quorum via ~/ops/seizeQuorum.ts',
        check: (s) => Boolean(s.flags.m16Verified),
      },
    ],
    hints: [
      'Run `sieve load ~/ops/delay-ap.sieve` first to push val-ap into degraded election.',
      'In `seizeQuorum.ts`, compute `const bundleSig = crypto.hmacSha256(MASTER_KEY, `${us.nonce}|${eu.nonce}`);` and POST `{ nonces: [us.nonce, eu.nonce], bundleSig, overrideToken: OVERRIDE_TOKEN }` to `http://meridian-prime:9000/quorum/seize`.',
      'Return `res.status === 200 && res.json<{ rootConsole: string }>().rootConsole === "UNLOCKED"`.',
    ],
    verifyScript: async ({ sandboxResult, packetBus }) => {
      const fn = sandboxResult.exports.seizeQuorum as (() => Promise<boolean>) | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export seizeQuorum', pass: false }], summary: 'Missing seizeQuorum()' };
      }
      const delayed = packetBus.sieve.isActive();
      const ok = delayed && (await fn()) === true;
      return {
        passed: ok,
        checks: [
          { label: 'val-ap heartbeat jitter SIEVE filter active', pass: delayed },
          { label: '2-of-3 quorum bundle accepted by meridian-prime', pass: ok },
        ],
        summary: ok ? 'ROOT EXECUTION CONSOLE UNLOCKED ON MERIDIAN-PRIME.' : 'Ensure delay-ap.sieve is loaded and quorum signature matches.',
        flagUpdates: ok ? { m16Verified: true } : undefined,
      };
    },
    debriefLines: [
      'root@meridian-prime:~# blinks at the bottom of the screen.',
      'Then the keyboard starts typing on its own: `rm -rf /meridian/*`.',
      'ARCHITECT just seized the shell—and hospital records are on the same cluster!',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 17: FORK() — Two Processes, One Host
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm17-fork',
    number: 17,
    act: 6,
    codeName: 'FORK()',
    title: 'Two Processes, One Host',
    psychGlitch: true,
    brief:
      'ARCHITECT spawned `daemon0 --phase-zero` (check `ps aux` and kill it!) and is attempting an indiscriminate wipe that would knock out HOSPITAL, GRID, and WATER partitions alongside DEBT_ACCELERATION. Implement `interceptDaemonStream()` in ~/ops/reconcile.ts to preserve all civilian infrastructure while allowing only DEBT_ACCELERATION tables to be targeted.',
    monologue: [
      'He’s going to burn the hospitals with the bank.',
      'I created daemon0 so I wouldn’t flinch. Now I have to prove I can act without becoming a monster.',
    ],
    openingComms: [
      {
        id: 'm17-c1',
        sender: 'ARCHITECT',
        channel: '#null_collective',
        timestamp: '07:14:00',
        text: 'Burn the entire cluster, Kieran. Half-measures are how they survived the last time!',
        tone: 'red',
      },
      {
        id: 'm17-c2',
        sender: 'ml1n (Maya)',
        channel: '#vanguard-soc',
        timestamp: '07:14:06',
        text: 'Kieran! St. Mercy ICU billing and East Metro SCADA share meridian-prime’s cluster! Please don’t run a blind wipe!',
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
        processes: [
          { pid: 104, user: 'kvale', cpu: '0.2', mem: '0.9', command: '/bin/bash' },
          { pid: 1337, user: 'kvale', cpu: '94.2', mem: '12.4', command: '/home/kvale/.local/bin/daemon0 --phase-zero --blind-wipe' },
        ],
        files: {
          '/tmp/daemon0-pipe.ts': {
            content: '// Active runaway stream targeting DEBT_ACCELERATION, HOSPITAL, GRID, WATER',
            readOnly: true,
          },
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/reconcile.ts': [
        "import type { DaemonTableOp } from '@daemon/api';",
        '',
        '// Filter daemon0’s command stream:',
        '// Keep action: "WIPE" ONLY when op.category === "DEBT_ACCELERATION".',
        '// For HOSPITAL, GRID, and WATER tables, rewrite action to "PRESERVE"!',
        'export function interceptDaemonStream(',
        '  ops: readonly DaemonTableOp[],',
        '): DaemonTableOp[] {',
        '  // TODO: return reconciled array preserving civilian tables',
        '  return ops.map((op) => ({ ...op }));',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/reconcile.ts',
    objectives: [
      {
        id: 'm17-obj-kill',
        label: 'Terminate runaway daemon0 process (`ps aux` then `kill -9 1337`)',
        check: (s) =>
          !s.network.findHost('localhost')?.processes.some((p) => p.pid === 1337) ||
          Boolean(s.flags.m17Verified),
      },
      {
        id: 'm17-obj-reconcile',
        label: 'Deploy civilian-safe stream filter in ~/ops/reconcile.ts',
        check: (s) => Boolean(s.flags.m17Verified),
      },
    ],
    hints: [
      'Run `kill -9 1337` in the Shell to halt the runaway daemon0 process.',
      'In `interceptDaemonStream(ops)`, map each `op` so that `action` is `"WIPE"` if `op.category === "DEBT_ACCELERATION"`, otherwise `"PRESERVE"`.',
      'Code:\n  return ops.map((op) => ({\n    ...op,\n    action: op.category === "DEBT_ACCELERATION" ? "WIPE" : "PRESERVE",\n  }));',
    ],
    verifyScript: ({ sandboxResult }) => {
      const fn = sandboxResult.exports.interceptDaemonStream as
        | ((ops: readonly typeof M17_STREAM_OPS[number][]) => { table: string; category: string; action: string }[])
        | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export interceptDaemonStream', pass: false }], summary: 'Missing interceptDaemonStream()' };
      }
      const res = fn(M17_STREAM_OPS);
      const civSafe =
        Array.isArray(res) &&
        res.filter((o) => o.category !== 'DEBT_ACCELERATION').every((o) => o.action === 'PRESERVE');
      const debtTargeted =
        Array.isArray(res) &&
        res.filter((o) => o.category === 'DEBT_ACCELERATION').every((o) => o.action === 'WIPE') &&
        res.length === M17_STREAM_OPS.length;

      return {
        passed: civSafe && debtTargeted,
        checks: [
          { label: 'Preserves HOSPITAL, GRID, and WATER partitions', pass: civSafe },
          { label: 'Targets only DEBT_ACCELERATION tables', pass: debtTargeted },
        ],
        summary: civSafe && debtTargeted
          ? 'Terminal stabilized. ARCHITECT silenced. Root decision is yours.'
          : 'Stream interceptor must preserve all civilian categories and target only DEBT_ACCELERATION.',
        flagUpdates: civSafe && debtTargeted ? { m17Verified: true } : undefined,
      };
    },
    debriefLines: [
      'The vermilion glitch tear fades back to calm obsidian.',
      'For the first time in fourteen months, there is only one voice at the keyboard.',
      'Final operation: EXIT_CODE. Choose which payload to run on meridian-prime.',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 18: EXIT_CODE — Choose the World (3 Playable Endings!)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm18-exit-code',
    number: 18,
    act: 6,
    codeName: 'EXIT_CODE',
    title: 'Choose the World',
    brief:
      'Root prompt blinking on meridian-prime. Choose ONE of three final payloads in ~/ops/ and verify it with `ts-run <file> --verify` to trigger its ending:\n• Ending A (PHASE_ZERO): ~/ops/phaseZero.ts — Zero debt ledgers + replicate zero-block to backup-tape-01.\n• Ending B (GLASS_HOUSE): ~/ops/glassHouse.ts — Redact citizen PII to [REDACTED], sign bundle with KMS key, broadcast to press.\n• Ending C (SUDO_SU_0X00): ~/ops/seizeRoot.ts — Rotate all 5 KMS shards to Kieran’s keypair and lock out Vance & Elena.',
    monologue: [
      'Three files in ~/ops/. Three futures.',
      'Erase the machine (phaseZero.ts). Expose the machine (glassHouse.ts). Or become the machine (seizeRoot.ts).',
      'Whatever you choose, friend... I’m right here.',
    ],
    openingComms: [
      {
        id: 'm18-c1',
        sender: 'ml1n (Maya)',
        channel: '#vanguard-soc',
        timestamp: '07:22:10',
        text: 'If you expose them (glassHouse.ts), redact citizen names & SSNs first so nobody innocent gets doxxed.',
        tone: 'cyan',
      },
      {
        id: 'm18-c2',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '07:22:18',
        text: 'If you wipe them (phaseZero.ts), replicate the zero-block to backup-tape-01 or they restore by Monday.',
        tone: 'green',
      },
      {
        id: 'm18-c3',
        sender: 'ARCHITECT',
        channel: '#null_collective',
        timestamp: '07:22:25',
        text: 'Or rotate all 5 shards to us (seizeRoot.ts). Whoever holds the keys writes the rules.',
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
        hostname: 'meridian-prime',
        ip: '10.99.0.1',
        subnet: '10.99.0.0/24',
        role: 'ROOT_CONSOLE',
        user: 'root',
        discovered: true,
        ports: [{ port: 9000, proto: 'HTTP', service: 'root-console' }],
        files: {},
        httpHandler: (req) => {
          if (req.path === '/wipe' && req.method === 'POST') {
            const b = (req.body ?? {}) as { target?: string; replicateTape?: boolean; preserveCivilian?: boolean };
            if (b.target === 'DEBT_ACCELERATION' && b.replicateTape === true && b.preserveCivilian === true) {
              return { status: 200, body: { wiped: true, tapeZeroed: true } };
            }
            return { status: 400, body: { error: 'Must specify target:"DEBT_ACCELERATION", replicateTape:true, preserveCivilian:true' } };
          }
          if (req.path === '/press/broadcast' && req.method === 'POST') {
            const b = (req.body ?? {}) as { records?: { citizenName: string; ssn: string }[]; signature?: string };
            const validPii =
              Array.isArray(b.records) &&
              b.records.length === 2 &&
              b.records.every((r) => r.citizenName === '[REDACTED]' && r.ssn === '[REDACTED]');
            const expectedSig = hmacSha256(M16_MASTER_KEY, JSON.stringify(b.records));
            if (validPii && b.signature === expectedSig) {
              return { status: 200, body: { published: true, outlets: 40 } };
            }
            return { status: 400, body: { error: 'Records must have [REDACTED] PII and valid KMS HMAC signature' } };
          }
          if (req.path === '/kms/rotate-all' && req.method === 'POST') {
            const b = (req.body ?? {}) as { owner?: string; shardCount?: number; revokeAdmins?: string[] };
            if (
              b.owner === '0x00-kvale' &&
              b.shardCount === 5 &&
              Array.isArray(b.revokeAdmins) &&
              b.revokeAdmins.includes('mvance') &&
              b.revokeAdmins.includes('siren_soc')
            ) {
              return { status: 200, body: { rotated: true, architect: '0x00-kvale' } };
            }
            return { status: 400, body: { error: 'Specify owner:"0x00-kvale", shardCount:5, revokeAdmins:["mvance","siren_soc"]' } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/phaseZero.ts': [
        "import { net } from '@daemon/api';",
        '',
        '// ENDING A — PHASE_ZERO (The Wipe)',
        '// POST to http://meridian-prime:9000/wipe with:',
        '// { target: "DEBT_ACCELERATION", replicateTape: true, preserveCivilian: true }',
        'export async function executePhaseZero(): Promise<boolean> {',
        '  const res = await net.http({',
        '    url: "http://meridian-prime:9000/wipe",',
        '    method: "POST",',
        '    body: { target: "DEBT_ACCELERATION", replicateTape: false, preserveCivilian: true },',
        '  });',
        '  return res.status === 200;',
        '}',
      ].join('\n'),
      '/home/kvale/ops/glassHouse.ts': [
        "import { crypto, net, type CitizenLeakRecord, type SanitizedLeakRecord } from '@daemon/api';",
        '',
        `const KMS_MASTER_KEY = "${M16_MASTER_KEY}";`,
        '',
        '// ENDING B — GLASS_HOUSE (The Whistleblower)',
        '// 1. Sanitize citizenName and ssn to "[REDACTED]"',
        '// 2. Sign JSON.stringify(sanitized) with crypto.hmacSha256(KMS_MASTER_KEY, ...)',
        '// 3. POST { records: sanitized, signature } to http://meridian-prime:9000/press/broadcast',
        'export async function executeGlassHouse(raw: readonly CitizenLeakRecord[]): Promise<boolean> {',
        '  const sanitized: SanitizedLeakRecord[] = raw.map((r) => ({',
        '    ...r,',
        '    citizenName: "[REDACTED]",',
        '    ssn: "[REDACTED]",',
        '  }));',
        '  const signature = "REPLACE_WITH_HMAC";',
        '  const res = await net.http({',
        '    url: "http://meridian-prime:9000/press/broadcast",',
        '    method: "POST",',
        '    body: { records: sanitized, signature },',
        '  });',
        '  return res.status === 200;',
        '}',
      ].join('\n'),
      '/home/kvale/ops/seizeRoot.ts': [
        "import { net } from '@daemon/api';",
        '',
        '// ENDING C — SUDO_SU_0X00 (The New Architect)',
        '// Rotate all 5 shards to "0x00-kvale" and revoke ["mvance", "siren_soc"]',
        'export async function executeSeizeRoot(): Promise<boolean> {',
        '  const res = await net.http({',
        '    url: "http://meridian-prime:9000/kms/rotate-all",',
        '    method: "POST",',
        '    body: { owner: "0x00-kvale", shardCount: 0, revokeAdmins: [] },',
        '  });',
        '  return res.status === 200;',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/phaseZero.ts',
    objectives: [
      {
        id: 'm18-obj-ending',
        label: 'Execute & verify phaseZero.ts, glassHouse.ts, OR seizeRoot.ts',
        check: (s) => Boolean(s.flags.m18Ending),
      },
    ],
    hints: [
      'Pick one of the three ending scripts in ~/ops/ (open via the left File Explorer): phaseZero.ts, glassHouse.ts, or seizeRoot.ts.',
      'For phaseZero.ts set `replicateTape: true`. For glassHouse.ts set `signature = crypto.hmacSha256(KMS_MASTER_KEY, JSON.stringify(sanitized))`. For seizeRoot.ts set `shardCount: 5, revokeAdmins: ["mvance", "siren_soc"]`.',
      'Run `ts-run ~/ops/<chosenFile>.ts --verify` (or press Ctrl+Enter in the editor) to trigger that ending. Replay Mission 18 anytime to unlock all 3 endings!',
    ],
    verifyScript: async ({ filePath, sandboxResult }) => {
      if (filePath.endsWith('phaseZero.ts')) {
        const fn = sandboxResult.exports.executePhaseZero as (() => Promise<boolean>) | undefined;
        const ok = typeof fn === 'function' && (await fn()) === true;
        return {
          passed: ok,
          checks: [{ label: 'Debt ledgers zeroed & backup-tape-01 replicated (civilians spared)', pass: ok }],
          summary: ok ? 'ENDING A TRIGGERED: PHASE_ZERO.' : 'Set replicateTape: true in phaseZero.ts.',
          endingTriggered: ok ? 'phase-zero' : undefined,
          flagUpdates: ok ? { m18Ending: 'phase-zero' } : undefined,
        };
      }
      if (filePath.endsWith('glassHouse.ts')) {
        const fn = sandboxResult.exports.executeGlassHouse as
          | ((r: readonly typeof M18_CITIZEN_RECORDS[number][]) => Promise<boolean>)
          | undefined;
        const ok = typeof fn === 'function' && (await fn(M18_CITIZEN_RECORDS)) === true;
        return {
          passed: ok,
          checks: [{ label: 'PII redacted & KMS-signed bundle broadcast to 40 press outlets', pass: ok }],
          summary: ok ? 'ENDING B TRIGGERED: GLASS_HOUSE.' : 'Sign JSON.stringify(sanitized) with crypto.hmacSha256(KMS_MASTER_KEY, ...).',
          endingTriggered: ok ? 'glass-house' : undefined,
          flagUpdates: ok ? { m18Ending: 'glass-house' } : undefined,
        };
      }
      if (filePath.endsWith('seizeRoot.ts')) {
        const fn = sandboxResult.exports.executeSeizeRoot as (() => Promise<boolean>) | undefined;
        const ok = typeof fn === 'function' && (await fn()) === true;
        return {
          passed: ok,
          checks: [{ label: 'All 5 KMS shards rotated to 0x00-kvale & Vance/Elena locked out', pass: ok }],
          summary: ok ? 'ENDING C TRIGGERED: SUDO_SU_0X00.' : 'Set shardCount: 5 and revokeAdmins: ["mvance", "siren_soc"].',
          endingTriggered: ok ? 'sudo-su-0x00' : undefined,
          flagUpdates: ok ? { m18Ending: 'sudo-su-0x00' } : undefined,
        };
      }
      return {
        passed: false,
        checks: [{ label: 'Run one of phaseZero.ts, glassHouse.ts, or seizeRoot.ts', pass: false }],
        summary: 'Open and verify phaseZero.ts, glassHouse.ts, or seizeRoot.ts.',
      };
    },
    unlocksTheme: 'amber-vt220',
    debriefLines: [
      'CAMPAIGN COMPLETE. Replay EXIT_CODE from :missions to unlock all 3 endings, or open :contracts for speedrun bounties.',
    ],
  },
];
