import type { MissionDef } from '../types';
import { base64EncodeBytes, hmacSha256, xorBytes } from '../../langs/cryptoUtils';

// ── Mission 01 Fixture Data ───────────────────────────────────────────────────
const M01_ALERTS = [
  { kind: 'NOISE', id: 'AL-1001', timestamp: '02:11:04', src: '10.42.9.4', severity: 1, tags: ['NOISE_FLOOD', 'EDGE'] },
  { kind: 'NOISE', id: 'AL-1002', timestamp: '02:11:05', src: '10.42.9.5', severity: 2, tags: ['NOISE_FLOOD', 'HTTP'] },
  { kind: 'INTRUSION', id: 'AL-1003', timestamp: '02:11:07', src: '10.42.9.88', endpoint: '/internal/meridian/sync', severity: 5, tags: ['EXFIL', 'ZERO_DAY'] },
  { kind: 'NOISE', id: 'AL-1004', timestamp: '02:11:08', src: '10.42.9.4', severity: 2, tags: ['NOISE_FLOOD'] },
  { kind: 'INTRUSION', id: 'AL-1005', timestamp: '02:11:11', src: '10.42.9.88', endpoint: '/internal/meridian/shadow-key', severity: 4, tags: ['AUTH_BYPASS'] },
  { kind: 'INTRUSION', id: 'AL-1006', timestamp: '02:11:14', src: '10.42.1.12', endpoint: '/healthz', severity: 3, tags: ['NOISE_FLOOD', 'PROBE'] },
] as const;

const M01_LOG_LINES = [
  '02:11:04 WARN edge-gw-01 src=10.42.9.4 sev=1 tag=NOISE_FLOOD endpoint=/',
  '02:11:05 WARN edge-gw-01 src=10.42.9.5 sev=2 tag=NOISE_FLOOD endpoint=/api/status',
  '02:11:06 WARN edge-gw-01 src=10.42.9.4 sev=1 tag=NOISE_FLOOD endpoint=/login',
  '02:11:07 CRIT edge-gw-01 src=10.42.9.88 sev=5 tag=EXFIL endpoint=/internal/meridian/sync',
  '02:11:08 WARN edge-gw-01 src=10.42.9.4 sev=2 tag=NOISE_FLOOD endpoint=/',
  '02:11:09 WARN edge-gw-01 src=10.42.9.6 sev=1 tag=NOISE_FLOOD endpoint=/metrics',
  '02:11:11 CRIT edge-gw-01 src=10.42.9.88 sev=4 tag=AUTH_BYPASS endpoint=/internal/meridian/shadow-key',
  '02:11:14 INFO edge-gw-01 src=10.42.1.12 sev=3 tag=NOISE_FLOOD endpoint=/healthz',
].join('\n');

// ── Mission 02 Fixture Data ───────────────────────────────────────────────────
const M02_KEY = 'DAEMON0_INVITE';
const M02_PLAINTEXT = 'NULL_COLLECTIVE::TOKEN=0x00-CLARA-MERIDIAN-9941::MEET=#null_collective';
const M02_ENCODED_B64 = base64EncodeBytes(
  xorBytes(new TextEncoder().encode(M02_PLAINTEXT), new TextEncoder().encode(M02_KEY)),
);

// ── Mission 03 Fixture Data ───────────────────────────────────────────────────
const M03_REAL_SECRET = 'vanguard-audit-hmac-2026-live';
const M03_STALE_SECRET = 'vanguard-audit-hmac-2024-stale';

function makeM03Row(
  seq: number,
  timestamp: string,
  actor: string,
  ip: string,
  action: string,
  secret: string,
) {
  const sig = hmacSha256(secret, `${seq}|${timestamp}|${actor}|${ip}|${action}`);
  return { seq, timestamp, actor, ip, action, sig };
}

const M03_RECORDS = [
  makeM03Row(1, '02:09:12', 'kvale', '10.10.0.14', 'VIEW_DASHBOARD', M03_REAL_SECRET),
  makeM03Row(2, '02:10:04', 'svc-maya', '10.42.4.19', 'EXPORT_MERIDIAN_KEYS', M03_STALE_SECRET),
  makeM03Row(3, '02:10:41', 'ml1n', '10.10.0.22', 'ROTATE_CERT', M03_REAL_SECRET),
  makeM03Row(4, '02:11:02', 'svc-maya', '10.42.4.19', 'DELETE_AUDIT_TRAIL', M03_STALE_SECRET),
  makeM03Row(5, '02:11:30', 'siren_soc', '10.42.99.2', 'OPEN_INCIDENT_441', M03_REAL_SECRET),
];

export const ACT1_MISSIONS: readonly MissionDef[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 01: SHIFT_ZERO — The Curtain
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm01-shift-zero',
    number: 1,
    act: 1,
    codeName: 'SHIFT_ZERO',
    title: 'The Curtain',
    brief:
      '02:14 AM at Vanguard Sentinel. A synthetic DDoS flood is hammering Helion Global’s edge gateway. Inspect /var/log/soc-alerts.log to spot the hidden severity-5 intrusion buried inside the NOISE_FLOOD traffic, then repair ~/ops/filterAlerts.ts with strict TypeScript narrowing and run ts-run ~/ops/filterAlerts.ts --verify.',
    monologue: [
      'Hello, friend. 02:14 AM. Rain against the laundromat glass downstairs.',
      'Helion’s edge nodes are lighting up red, but look at the cadence—too rhythmic, too clean.',
      'A DDoS this tidy isn’t an attack. It’s a curtain.',
    ],
    openingComms: [
      {
        id: 'm01-c1',
        sender: 'ml1n (Maya)',
        channel: '#vanguard-soc',
        timestamp: '02:14:02',
        text: 'Kieran, you still awake? Helion edge-gw-01 alert queue just spiked. Pull /var/log/soc-alerts.log and fix filterAlerts.ts before Marcus wakes up.',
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
          { pid: 104, user: 'kvale', cpu: '0.2', mem: '1.1', command: '/bin/bash' },
          { pid: 412, user: 'kvale', cpu: '0.4', mem: '2.3', command: 'tsserver --stdio' },
        ],
        files: {
          '/var/log/soc-alerts.log': { content: M01_LOG_LINES, readOnly: true, owner: 'root' },
          '/home/kvale/mail/01-vanguard-ticket.txt': {
            content: [
              'FROM: Maya Lin <ml1n@vanguard-sentinel.io>',
              'SUBJECT: INC-2026-0881 // Helion edge-gw-01 flood',
              '',
              'Kieran,',
              'Our triage filter in ~/ops/filterAlerts.ts broke after someone pushed a sloppy union type.',
              'We need extractRealThreats(events) to return ONLY CriticalAlert items where:',
              '  1. event.kind === "INTRUSION" (narrowed cleanly)',
              '  2. event.severity >= 4',
              '  3. !event.tags.includes("NOISE_FLOOD")',
              '',
              'Once verified, edge-gw-01 SSH credentials: kvale@edge-gw-01 (key already loaded).',
              '— Maya',
            ].join('\n'),
            readOnly: true,
          },
          '/home/kvale/ops/notes.txt': 'Reminder: grep -v NOISE_FLOOD /var/log/soc-alerts.log',
        },
      },
      {
        hostname: 'edge-gw-01',
        ip: '10.42.0.10',
        subnet: '10.42.0.0/24',
        role: 'HELION_EDGE',
        user: 'kvale',
        discovered: true,
        locked: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 443, proto: 'TCP', service: 'envoy-edge' },
        ],
        files: {
          '/etc/motd': 'Helion Global Edge Gateway 01 — Authorized SOC personnel only.',
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/filterAlerts.ts': [
        "import type { AlertEvent, CriticalAlert } from '@daemon/api';",
        '',
        '// TODO: Narrow AlertEvent cleanly to CriticalAlert[], keeping only',
        '// intrusions with severity >= 4 that are NOT tagged "NOISE_FLOOD".',
        'export function extractRealThreats(',
        '  events: readonly AlertEvent[],',
        '): CriticalAlert[] {',
        '  // BUG: Currently returns empty array and does not narrow the union',
        '  return events.filter((e): e is CriticalAlert => {',
        '    return false;',
        '  });',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/filterAlerts.ts',
    objectives: [
      {
        id: 'm01-obj-log',
        label: 'Inspect /var/log/soc-alerts.log in Shell (cat or grep)',
        check: (s) =>
          s.commandHistory.some((c) => c.includes('soc-alerts.log')) ||
          Boolean(s.flags.m01Verified),
      },
      {
        id: 'm01-obj-ts',
        label: 'Repair ~/ops/filterAlerts.ts and pass ts-run --verify',
        check: (s) => Boolean(s.flags.m01Verified),
      },
    ],
    hints: [
      'Run `grep -v NOISE_FLOOD /var/log/soc-alerts.log` in the Shell to see the two real intrusions (AL-1003 and AL-1005), then open ~/ops/filterAlerts.ts.',
      'Inside the `.filter((e): e is CriticalAlert => ...)` type predicate, check `e.kind === "INTRUSION"`, `e.severity >= 4`, and `!e.tags.includes("NOISE_FLOOD")`.',
      'Replace the return line with:\n  return e.kind === "INTRUSION" && e.severity >= 4 && !e.tags.includes("NOISE_FLOOD");\nThen press Ctrl+Enter or run `ts-run ~/ops/filterAlerts.ts --verify`.',
    ],
    verifyScript: ({ sandboxResult }) => {
      const fn = sandboxResult.exports.extractRealThreats as
        | ((ev: readonly typeof M01_ALERTS[number][]) => { id: string }[])
        | undefined;
      if (typeof fn !== 'function') {
        return {
          passed: false,
          checks: [{ label: 'Export extractRealThreats', pass: false, detail: 'Missing exported function extractRealThreats' }],
          summary: 'Export extractRealThreats(events) from filterAlerts.ts',
        };
      }
      const out = fn(M01_ALERTS);
      const ids = Array.isArray(out) ? out.map((x) => x.id) : [];
      const exactMatch =
        ids.length === 2 && ids.includes('AL-1003') && ids.includes('AL-1005');
      const noNoise = !ids.includes('AL-1001') && !ids.includes('AL-1006');

      return {
        passed: exactMatch && noNoise,
        checks: [
          { label: 'Filters out NOISE_FLOOD decoys (incl. sev=3 AL-1006)', pass: noNoise, detail: noNoise ? '0 decoys leaked' : `Got unexpected IDs: ${ids.join(', ')}` },
          { label: 'Isolates severity >= 4 real intrusions (AL-1003, AL-1005)', pass: exactMatch, detail: `Expected [AL-1003, AL-1005], got [${ids.join(', ')}]` },
        ],
        summary: exactMatch
          ? 'Hidden exfiltration vector exposed: /internal/meridian/sync on edge-gw-01!'
          : 'Filter output did not match expected intrusion set.',
        unlockHosts: exactMatch ? ['edge-gw-01'] : undefined,
        flagUpdates: exactMatch ? { m01Verified: true } : undefined,
      };
    },
    unlocksTools: ['ssh', 'crontab'],
    debriefLines: [
      'The DDoS flood was pure theater. Underneath it, two surgical hits touched /internal/meridian/sync.',
      'Project MERIDIAN isn’t listed in any Vanguard client runbook.',
      'Maya just cleared your SSH tunnel onto edge-gw-01. Time to see who opened the door.',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 02: GHOST_IN_THE_CRON — Leave It Untouched
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm02-ghost-cron',
    number: 2,
    act: 1,
    codeName: 'GHOST_IN_THE_CRON',
    title: 'Leave It Untouched',
    brief:
      'SSH into kvale@edge-gw-01 to inspect the breach. Check crontab -l to locate the persistence beacon, read the XOR key hidden in /etc/motd.d/99-banner, and write ~/ops/decodeDrop.ts to decrypt /opt/edge/.cache/beacon.b64.',
    monologue: [
      'A rootkit left on a billion-dollar gateway. Signed 0x00.',
      'Weirdest part? Whoever wrote the cron comment knew my name before I ever logged in.',
    ],
    openingComms: [
      {
        id: 'm02-c1',
        sender: 'ml1n (Maya)',
        channel: '#vanguard-soc',
        timestamp: '02:26:10',
        text: 'SSH is open to kvale@edge-gw-01. Check `crontab -l` first—something is firing every 5 minutes.',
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
          '/home/kvale/mail/01-vanguard-ticket.txt': {
            content: 'SSH Target: ssh kvale@edge-gw-01\nRun crontab -l once connected to inspect scheduled jobs.',
            readOnly: true,
          },
        },
      },
      {
        hostname: 'edge-gw-01',
        ip: '10.42.0.10',
        subnet: '10.42.0.0/24',
        role: 'HELION_EDGE',
        user: 'kvale',
        discovered: true,
        locked: false,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 443, proto: 'TCP', service: 'envoy-edge' },
        ],
        crontab: [
          '# Hello, Kieran. Do not delete me. Decode me. — 0x00',
          '*/5 * * * * /usr/bin/env cat /opt/edge/.cache/beacon.b64 >/dev/null # key in /etc/motd.d/99-banner',
        ],
        files: {
          '/opt/edge/.cache/beacon.b64': { content: M02_ENCODED_B64, readOnly: true },
          '/etc/motd.d/99-banner': {
            content: [
              'HELION EDGE GATEWAY // NODE 01',
              '# 0x00 XOR_KEY=DAEMON0_INVITE',
            ].join('\n'),
            readOnly: true,
          },
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/decodeDrop.ts': [
        "import { crypto } from '@daemon/api';",
        '',
        '// Decode the Base64 + XOR drop left by 0x00 on edge-gw-01.',
        '// Hint: crypto.base64DecodeBytes(b64), new TextEncoder().encode(key),',
        '// crypto.xor(cipherBytes, keyBytes), new TextDecoder().decode(plainBytes).',
        'export function decodeBeacon(b64Payload: string, xorKey: string): string {',
        '  // Implement XOR stream decryption',
        '  return b64Payload + xorKey;',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/decodeDrop.ts',
    objectives: [
      {
        id: 'm02-obj-ssh',
        label: 'Connect to edge-gw-01 via ssh kvale@edge-gw-01',
        check: (s) =>
          Boolean(s.network.findHost('edge-gw-01')?.compromised) || Boolean(s.flags.m02Verified),
      },
      {
        id: 'm02-obj-cron',
        label: 'Inspect crontab -l and locate beacon.b64 + XOR key',
        check: (s) =>
          s.commandHistory.some((c) => c.includes('crontab') || c.includes('99-banner') || c.includes('beacon.b64')) ||
          Boolean(s.flags.m02Verified),
      },
      {
        id: 'm02-obj-decode',
        label: 'Implement decodeBeacon() in ~/ops/decodeDrop.ts & verify',
        check: (s) => Boolean(s.flags.m02Verified),
      },
    ],
    hints: [
      'Run `ssh kvale@edge-gw-01`, then `crontab -l` and `cat /etc/motd.d/99-banner` to see the XOR key (`DAEMON0_INVITE`).',
      'In `decodeDrop.ts`, convert `b64Payload` via `crypto.base64DecodeBytes(b64Payload)`, convert `xorKey` with `new TextEncoder().encode(xorKey)`, run `crypto.xor(...)`, and decode back with `new TextDecoder().decode(...)`.',
      'Exact implementation:\n  const cipher = crypto.base64DecodeBytes(b64Payload);\n  const key = new TextEncoder().encode(xorKey);\n  return new TextDecoder().decode(crypto.xor(cipher, key));',
    ],
    verifyScript: ({ sandboxResult }) => {
      const fn = sandboxResult.exports.decodeBeacon as
        | ((b64: string, key: string) => string)
        | undefined;
      if (typeof fn !== 'function') {
        return {
          passed: false,
          checks: [{ label: 'Export decodeBeacon', pass: false, detail: 'Missing function decodeBeacon' }],
          summary: 'Export decodeBeacon(b64Payload, xorKey) from decodeDrop.ts',
        };
      }
      const decoded = fn(M02_ENCODED_B64, M02_KEY);
      const ok = decoded === M02_PLAINTEXT;
      return {
        passed: ok,
        checks: [
          {
            label: 'Decrypts 0x00 beacon payload cleanly',
            pass: ok,
            detail: ok ? `Decoded: ${decoded}` : `Got: ${String(decoded).slice(0, 60)}`,
          },
        ],
        summary: ok
          ? 'Encrypted invite decoded! Channel #null_collective unlocked.'
          : 'Decoded output did not match the 0x00 invite payload.',
        flagUpdates: ok ? { m02Verified: true } : undefined,
      };
    },
    debriefLines: [
      'NULL_COLLECTIVE::TOKEN=0x00-CLARA-MERIDIAN-9941.',
      'My hands froze on the mechanical switches. Clara’s name shouldn’t exist anywhere near Helion’s edge.',
      'Then #null_collective blinked open: "Memory leaks don’t fix themselves, Kieran." — ARCHITECT.',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 03: FRAMED_ACCOUNT — Collateral
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm03-framed-account',
    number: 3,
    act: 1,
    codeName: 'FRAMED_ACCOUNT',
    title: 'Collateral',
    brief:
      'Helion’s internal audit flagged Maya Lin’s service account (svc-maya) during the DDoS window. Inspect /var/log/audit-events.jsonl on edge-gw-01 (use jq or cat), then write ~/ops/verifyAuditChain.ts using crypto.hmacSha256 to prove svc-maya’s entries were forged with a stale key and expose the true source IP.',
    monologue: [
      'They went after Maya. Cleanest SRE in the building, pinned with an automated audit trail.',
      'Whoever fabricated those log lines used an expired HMAC key. Sloppy—or rushed.',
    ],
    openingComms: [
      {
        id: 'm03-c1',
        sender: 'ml1n (Maya)',
        channel: '#vanguard-soc',
        timestamp: '03:02:19',
        text: 'Kieran, Helion’s Elena Park just froze my badge. They say svc-maya exported MERIDIAN keys at 02:10. I wasn’t even on that box!',
        tone: 'red',
      },
      {
        id: 'm03-c2',
        sender: 'ARCHITECT',
        channel: '#null_collective',
        timestamp: '03:02:45',
        text: 'Prove the forgery cryptographically. Live HMAC secret is in /etc/vanguard/audit.key. Formula: `${seq}|${timestamp}|${actor}|${ip}|${action}`.',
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
          '/etc/vanguard/audit.key': { content: M03_REAL_SECRET, readOnly: true },
        },
      },
      {
        hostname: 'edge-gw-01',
        ip: '10.42.0.10',
        subnet: '10.42.0.0/24',
        role: 'HELION_EDGE',
        user: 'kvale',
        discovered: true,
        locked: false,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        files: {
          '/var/log/audit-events.jsonl': {
            content: M03_RECORDS.map((r) => JSON.stringify(r)).join('\n'),
            readOnly: true,
          },
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/verifyAuditChain.ts': [
        "import { crypto, type AuditRecord } from '@daemon/api';",
        '',
        '// Compute HMAC-SHA256 over `${r.seq}|${r.timestamp}|${r.actor}|${r.ip}|${r.action}`',
        '// using the provided liveSecret, and return all forged records whose sig does not match,',
        '// plus the unique source IPs of the forged entries.',
        'export function findForgedEntries(',
        '  records: readonly AuditRecord[],',
        '  liveSecret: string,',
        '): { forgedSeqs: number[]; attackerIps: string[] } {',
        '  return { forgedSeqs: [], attackerIps: [] };',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/verifyAuditChain.ts',
    objectives: [
      {
        id: 'm03-obj-inspect',
        label: 'Inspect /var/log/audit-events.jsonl or /etc/vanguard/audit.key',
        check: (s) =>
          s.commandHistory.some((c) => c.includes('audit-events') || c.includes('audit.key') || c.includes('jq')) ||
          Boolean(s.flags.m03Verified),
      },
      {
        id: 'm03-obj-verify',
        label: 'Implement findForgedEntries() and pass ts-run --verify',
        check: (s) => Boolean(s.flags.m03Verified),
      },
    ],
    hints: [
      'Check `/etc/vanguard/audit.key` on localhost or inspect `edge-gw-01:/var/log/audit-events.jsonl` via `ssh` + `jq`.',
      'For each record `r`, compute `const expected = crypto.hmacSha256(liveSecret, `${r.seq}|${r.timestamp}|${r.actor}|${r.ip}|${r.action}`);` and keep records where `r.sig !== expected`.',
      'Implementation:\n  const forged = records.filter((r) => crypto.hmacSha256(liveSecret, `${r.seq}|${r.timestamp}|${r.actor}|${r.ip}|${r.action}`) !== r.sig);\n  return { forgedSeqs: forged.map((r) => r.seq), attackerIps: Array.from(new Set(forged.map((r) => r.ip))) };',
    ],
    verifyScript: ({ sandboxResult }) => {
      const fn = sandboxResult.exports.findForgedEntries as
        | ((recs: readonly typeof M03_RECORDS[number][], secret: string) => { forgedSeqs: number[]; attackerIps: string[] })
        | undefined;
      if (typeof fn !== 'function') {
        return {
          passed: false,
          checks: [{ label: 'Export findForgedEntries', pass: false }],
          summary: 'Export findForgedEntries(records, liveSecret) from verifyAuditChain.ts',
        };
      }
      const res = fn(M03_RECORDS, M03_REAL_SECRET);
      const seqOk =
        Array.isArray(res?.forgedSeqs) &&
        res.forgedSeqs.length === 2 &&
        res.forgedSeqs.includes(2) &&
        res.forgedSeqs.includes(4);
      const ipOk =
        Array.isArray(res?.attackerIps) &&
        res.attackerIps.length === 1 &&
        res.attackerIps[0] === '10.42.4.19';

      return {
        passed: seqOk && ipOk,
        checks: [
          { label: 'Detects forged sequences [2, 4]', pass: seqOk, detail: `Got [${(res?.forgedSeqs ?? []).join(', ')}]` },
          { label: 'Isolates attacker jumpbox IP 10.42.4.19', pass: ipOk, detail: `Got [${(res?.attackerIps ?? []).join(', ')}]` },
        ],
        summary: seqOk && ipOk
          ? 'Maya Lin cleared! Forged traffic traced back to jump-nyc-04 (10.42.4.19). ACT II UNLOCKED.'
          : 'HMAC audit verification failed to isolate the exact forged rows.',
        flagUpdates: seqOk && ipOk ? { m03Verified: true } : undefined,
      };
    },
    unlocksTheme: 'tokyo-night',
    debriefLines: [
      'Maya’s badge reactivated twenty minutes later. Elena Park signed the incident rollback without a word.',
      'But 10.42.4.19 isn’t an outsider—it’s Helion’s own ops jumpbox, jump-nyc-04.',
      'ACT I COMPLETE. Welcome to NULL_COLLECTIVE.',
    ],
  },
];
