import type { MissionDef } from '../types';
import {
  base64EncodeBytes,
  bytesToHex,
  hexToBytes,
  sha256,
  xorBytes,
} from '../../langs/cryptoUtils';

// ── Mission 11 Shard & Merkle Fixtures ────────────────────────────────────────
const S1_HEX = '4d4552494449414e'; // "MERIDIAN"
const S2_HEX = '123456789abcdef0';
const S3_HEX = '7701223344556688';
const BAD_HEX = 'deadbeefcafebabe';

const H1 = sha256(S1_HEX);
const H2 = sha256(S2_HEX);
const H3 = sha256(S3_HEX);
const MERKLE_SIBLING = sha256('MERIDIAN_MERKLE_SALT_2026');
const MERKLE_ROOT_1 = sha256(H1 + MERKLE_SIBLING);
const MERKLE_ROOT_2 = sha256(H2 + MERKLE_SIBLING);
const MERKLE_ROOT_3 = sha256(H3 + MERKLE_SIBLING);

const M11_EXPECTED_MASTER = bytesToHex(
  xorBytes(xorBytes(hexToBytes(S1_HEX), hexToBytes(S2_HEX)), hexToBytes(S3_HEX)),
);

const M11_SHARDS = [
  { index: 1, hex: S1_HEX, sha256: H1, proof: [MERKLE_SIBLING, MERKLE_ROOT_1] },
  { index: 2, hex: S2_HEX, sha256: H2, proof: [MERKLE_SIBLING, MERKLE_ROOT_2] },
  { index: 3, hex: BAD_HEX, sha256: '0000000000000000000000000000000000000000000000000000000000000000', proof: [MERKLE_SIBLING, 'bad'] },
  { index: 4, hex: S3_HEX, sha256: H3, proof: [MERKLE_SIBLING, MERKLE_ROOT_3] },
] as const;

// ── Mission 12 Encrypted Journal Fixture ──────────────────────────────────────
const M12_EMP_ID = 'VGD-0419-KVALE';
const M12_CLARA_CASE = 'CLARA-VALE-8821';
const M12_SALT = 'daemon0-self-fork-2025';

function deriveM12Key(empId: string, claraCase: string, salt: string): Uint8Array {
  let acc = `${empId}:${claraCase}:${salt}`;
  for (let i = 0; i < 4; i++) {
    acc = sha256(acc);
  }
  return hexToBytes(acc);
}

const M12_PLAINTEXT =
  'JOURNAL_ENTRY_00: I wrote daemon0 fourteen months ago after Clara’s surgery. I needed someone who wouldn’t flinch. ARCHITECT is me. — Kieran Vale (0x00)';
const M12_CIPHER_B64 = base64EncodeBytes(
  xorBytes(
    new TextEncoder().encode(M12_PLAINTEXT),
    deriveM12Key(M12_EMP_ID, M12_CLARA_CASE, M12_SALT),
  ),
);

export const ACT4_MISSIONS: readonly MissionDef[] = [
  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 10: HONEYTRAP — Elena's Mirror
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm10-honeytrap',
    number: 10,
    act: 4,
    codeName: 'HONEYTRAP',
    title: "Elena's Mirror",
    brief:
      'Elena Park deployed a decoy host (vault-mirror-09) next to the real vault host (vault-core-07). Safely probe both hosts via net.probe (do NOT trigger canary URLs!), write ~/ops/detectHoneypot.ts to identify the trap host and real host, and load ~/ops/decoy.sieve to keep Elena’s probes distracted.',
    monologue: [
      'Elena is good. Two nearly identical vault nodes on the same subnet.',
      'Real servers have messy history and natural latency. Honeypots smell too clean—2ms synthetic banners and canary headers.',
    ],
    openingComms: [
      {
        id: 'm10-c1',
        sender: 'siren_soc (Elena)',
        channel: '#siren-tap',
        timestamp: '04:31:15',
        text: 'Decoy node vault-mirror-09 online with canary trap. Waiting for nullvec to touch it.',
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
        files: {},
      },
      {
        hostname: 'vault-mirror-09',
        ip: '10.42.50.9',
        subnet: '10.42.50.0/24',
        role: 'VAULT_NODE?',
        user: 'vault',
        discovered: true,
        isHoneypot: true,
        probeLatencyMs: 2,
        probeHeaders: { 'x-siren-canary': 'TRAP-09', 'x-mtime-uniform': 'true' },
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh', banner: 'OpenSSH_9.9_SIREN_DECOY' },
          { port: 443, proto: 'TCP', service: 'vault-tls' },
        ],
        files: {
          '/proc/uptime': { content: '000012.00 000012.00', readOnly: true },
        },
      },
      {
        hostname: 'vault-core-07',
        ip: '10.42.50.7',
        subnet: '10.42.50.0/24',
        role: 'VAULT_NODE?',
        user: 'vault',
        discovered: true,
        isHoneypot: false,
        probeLatencyMs: 16,
        probeHeaders: { 'x-cluster': 'helion-vault-prod', 'x-mtime-uniform': 'false' },
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh', banner: 'OpenSSH_9.6p1 Ubuntu' },
          { port: 443, proto: 'TCP', service: 'vault-tls' },
        ],
        files: {
          '/proc/uptime': { content: '8492014.32 16940122.10', readOnly: true },
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/decoy.sieve': [
        'rule feed_mirror on UDP:9090 {',
        '  # TODO: Identify the SYN_AUDIT flag. Reply with ACK 0x4F2A and forward.',
        '}',
      ].join('\n'),
      '/home/kvale/ops/detectHoneypot.ts': [
        "import { net, log } from '@daemon/api';",
        '',
        '// Probe vault-mirror-09 and vault-core-07 on port 22 via net.probe(host, 22).',
        '// Return { honeypot, realVault } based on latency, banner, and headers.',
        'export async function classifyVaultNodes(): Promise<{ honeypot: string; realVault: string }> {',
        '  const a = await net.probe("vault-mirror-09", 22);',
        '  const b = await net.probe("vault-core-07", 22);',
        '  log("Probes:", a, b);',
        '  // TODO: inspect a.headers?.["x-siren-canary"] or a.latencyMs < 5 / banner',
        '  return { honeypot: "", realVault: "" };',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/detectHoneypot.ts',
    packetScenario: {
      intervalMs: 750,
      templates: [
        {
          src: '10.42.99.4',
          dst: '10.42.50.7',
          port: 9090,
          proto: 'UDP',
          size: 88,
          entropy: 0.25,
          ttl: 64,
          flags: ['SYN_AUDIT'],
          payload: 'MIRROR_CHECK_{seq}',
          isBlueTeamProbe: true,
          expectedSpoofAck: 0x4f2a,
          allowProbeForward: true,
          tracePenalty: 2,
        },
      ],
    },
    objectives: [
      {
        id: 'm10-obj-sieve',
        label: 'Load ~/ops/decoy.sieve to deflect Elena’s UDP:9090 sweeps',
        check: (s) => s.packetBus.sieve.isActive() && s.packetBus.cleanStreak > 0,
      },
      {
        id: 'm10-obj-classify',
        label: 'Fingerprint and classify honeypot vs real vault in ~/ops/detectHoneypot.ts',
        check: (s) => Boolean(s.flags.m10Verified),
      },
    ],
    hints: [
      'Load the decoy filter first with `sieve load ~/ops/decoy.sieve` so TRACE stays quiet.',
      'In `detectHoneypot.ts`, check `Boolean(p.headers?.["x-siren-canary"]) || p.banner.includes("DECOY") || p.latencyMs < 5` to identify the honeypot.',
      'Code:\n  const isTrap = (p: typeof a) => Boolean(p.headers?.["x-siren-canary"]) || p.banner.includes("DECOY");\n  return isTrap(a) ? { honeypot: a.host, realVault: b.host } : { honeypot: b.host, realVault: a.host };',
    ],
    verifyScript: async ({ sandboxResult }) => {
      const fn = sandboxResult.exports.classifyVaultNodes as
        | (() => Promise<{ honeypot: string; realVault: string }>)
        | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export classifyVaultNodes', pass: false }], summary: 'Missing classifyVaultNodes()' };
      }
      const res = await fn();
      const ok = res?.honeypot === 'vault-mirror-09' && res?.realVault === 'vault-core-07';
      return {
        passed: ok,
        checks: [
          { label: 'Identifies vault-mirror-09 as honeypot', pass: res?.honeypot === 'vault-mirror-09' },
          { label: 'Identifies vault-core-07 as real vault', pass: res?.realVault === 'vault-core-07' },
        ],
        summary: ok ? 'Honeypot bypassed! Pivoting onto kms-core-01.' : 'Classification did not match vault topology.',
        flagUpdates: ok ? { m10Verified: true } : undefined,
      };
    },
    debriefLines: [
      'Elena’s mirror stayed empty while we slipped straight into vault-core-07.',
      'Next stop: kms-core-01. Five shards guard the cold-storage master key. We need three valid ones.',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 11: SHARD_ASSEMBLY — 3 of 5
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm11-shard-assembly',
    number: 11,
    act: 4,
    codeName: 'SHARD_ASSEMBLY',
    title: '3 of 5',
    brief:
      'Cold-storage encryption keys on kms-core-01 are split into threshold shards (1 shard is corrupted with a bad SHA-256 checksum). Inspect kms-core-01 files or metrics, then implement ~/ops/assembleKey.ts to validate each shard’s SHA-256 & Merkle proof (`sha256(shard.sha256 + shard.proof[0]) === shard.proof[1]`) and XOR-combine the 3 valid shards into the master vault key.',
    monologue: [
      'Three of five. One poisoned shard waiting to ruin anyone who skips verification.',
      'Always check the hash. Always check the proof.',
    ],
    openingComms: [
      {
        id: 'm11-c1',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '05:02:11',
        text: 'Four shard dumps are staged on kms-core-01 (`/etc/kms/shards.json` and `http://kms-core-01:7000/metrics`). One has a bad checksum. Filter valid shards and XOR their hex bytes together.',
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
        hostname: 'kms-core-01',
        ip: '10.42.50.11',
        subnet: '10.42.50.0/24',
        role: 'KMS_VAULT',
        user: 'kms',
        discovered: true,
        ports: [
          { port: 22, proto: 'TCP', service: 'openssh' },
          { port: 7000, proto: 'HTTP', service: 'kms-metrics' },
        ],
        files: {
          '/etc/kms/shards.json': { content: JSON.stringify(M11_SHARDS, null, 2), readOnly: true },
        },
        httpHandler: (req) => {
          if (req.path === '/metrics') {
            return { status: 200, body: { cluster: 'kms-core-01', shards: M11_SHARDS } };
          }
          return { status: 404, body: { error: 'Not Found' } };
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/assembleKey.ts': [
        "import { crypto, type ShardPiece } from '@daemon/api';",
        '',
        '// 1. Keep only shards where crypto.sha256(s.hex) === s.sha256',
        '//    AND crypto.sha256(s.sha256 + s.proof[0]) === s.proof[1]',
        '// 2. XOR the bytes (crypto.hexToBytes) of the 3 valid shards together',
        '// 3. Return the resulting master key as lowercase hex (crypto.bytesToHex)',
        'export function reconstructMasterKey(shards: readonly ShardPiece[]): string {',
        '  // TODO: validate and XOR-combine valid shards',
        '  return "";',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/assembleKey.ts',
    objectives: [
      {
        id: 'm11-obj-inspect',
        label: 'Inspect kms-core-01 shards via curl or ssh',
        check: (s) =>
          s.commandHistory.some((c) => c.includes('kms-core-01') || c.includes('shards.json')) ||
          Boolean(s.flags.m11Verified),
      },
      {
        id: 'm11-obj-key',
        label: 'Validate proofs & reconstruct master key in ~/ops/assembleKey.ts',
        check: (s) => Boolean(s.flags.m11Verified),
      },
    ],
    hints: [
      'Run `curl http://kms-core-01:7000/metrics` to inspect the 4 shards (shard #3 has a zeroed bad checksum).',
      'Filter valid shards with `crypto.sha256(s.hex) === s.sha256 && crypto.sha256(s.sha256 + s.proof[0]) === s.proof[1]`.',
      'Combine with `valid.map((s) => crypto.hexToBytes(s.hex)).reduce((acc, cur) => crypto.xor(acc, cur))` and return `crypto.bytesToHex(combined)`.',
    ],
    verifyScript: ({ sandboxResult }) => {
      const fn = sandboxResult.exports.reconstructMasterKey as
        | ((shards: readonly typeof M11_SHARDS[number][]) => string)
        | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export reconstructMasterKey', pass: false }], summary: 'Missing reconstructMasterKey()' };
      }
      const key = fn(M11_SHARDS);
      const ok = key.toLowerCase() === M11_EXPECTED_MASTER;
      return {
        passed: ok,
        checks: [
          { label: 'Rejects corrupted shard #3 and verifies Merkle proofs', pass: ok },
          { label: 'Reconstructs exact master vault key', pass: ok, detail: ok ? `Master key: ${key}` : `Got: ${key}` },
        ],
        summary: ok ? 'Master KMS key assembled! Vault cold storage unlocked.' : 'Master key mismatch.',
        flagUpdates: ok ? { m11Verified: true, masterVaultKey: M11_EXPECTED_MASTER } : undefined,
      };
    },
    debriefLines: [
      'Master key reconstructed and verified against the Merkle root.',
      'Then a private DM from Nadia drops onto my screen—and my pulse stops:',
      '"Kieran... I traced ARCHITECT’s relay exit hop. It terminates at YOUR apartment IP."',
    ],
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // MISSION 12: WHO_IS_0X00 — cat ~/.daemon0/journal.enc
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'm12-who-is-0x00',
    number: 12,
    act: 4,
    codeName: 'WHO_IS_0X00',
    title: 'cat ~/.daemon0/journal.enc',
    psychGlitch: true,
    brief:
      'Nadia traced ARCHITECT’s relay straight to your own apartment IP. Inspect localhost:~/.daemon0/ (`ls -la ~/.daemon0`), read daemon0.conf and seed.hint, then write ~/ops/decryptSelf.ts to derive the 4-round iterated SHA-256 key and decrypt ~/.daemon0/journal.enc.',
    monologue: [
      'She’s never seen ARCHITECT and me online in the same second.',
      'Same SSH entropy seed. Same TypeScript naming style. Same insomniac 3 AM commits.',
      'There’s a hidden directory in my own home folder: ~/.daemon0/. Open it, friend.',
    ],
    openingComms: [
      {
        id: 'm12-c1',
        sender: 'v3ctor (Nadia)',
        channel: '#null_collective',
        timestamp: '05:19:44',
        text: 'Kieran. Both your SSH keys share the exact same PRNG seed, and ARCHITECT’s relay terminates at 10.10.0.14. Look inside ~/.daemon0/.',
        tone: 'red',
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
          '/home/kvale/.daemon0/daemon0.conf': {
            content: [
              'DAEMON_OWNER=kvale',
              `EMP_ID=${M12_EMP_ID}`,
              `CLARA_CASE=${M12_CLARA_CASE}`,
              `SALT=${M12_SALT}`,
              'KDF=4_ROUNDS_SHA256(`${EMP_ID}:${CLARA_CASE}:${SALT}`)',
            ].join('\n'),
            readOnly: true,
          },
          '/home/kvale/.daemon0/seed.hint': {
            content: 'Iterate crypto.sha256 4 times starting from `${empId}:${claraCase}:${salt}`, convert hex to bytes, then XOR against base64DecodeBytes(journal.enc).',
            readOnly: true,
          },
          '/home/kvale/.daemon0/journal.enc': {
            content: M12_CIPHER_B64,
            readOnly: true,
          },
        },
      },
    ],
    starterFiles: {
      '/home/kvale/ops/decryptSelf.ts': [
        "import { crypto, fs, log } from '@daemon/api';",
        '',
        '// Read ~/.daemon0/journal.enc and derive the 4-round SHA-256 key from:',
        '// `${empId}:${claraCase}:${salt}` (values inside ~/.daemon0/daemon0.conf).',
        'export function decryptJournal(): string {',
        '  const cipherB64 = fs.read("/home/kvale/.daemon0/journal.enc");',
        '  let hash = "EMP_ID:CLARA_CASE:SALT";',
        '  // TODO: iterate crypto.sha256 4 times, convert hex->bytes, XOR with base64DecodeBytes(cipherB64)',
        '  log("Derived:", hash);',
        '  return "";',
        '}',
      ].join('\n'),
    },
    defaultOpenFile: '/home/kvale/ops/decryptSelf.ts',
    objectives: [
      {
        id: 'm12-obj-find',
        label: 'Inspect hidden ~/.daemon0/ directory (ls -la ~/.daemon0)',
        check: (s) =>
          s.commandHistory.some((c) => c.includes('.daemon0')) || Boolean(s.flags.m12Verified),
      },
      {
        id: 'm12-obj-decrypt',
        label: 'Decrypt ~/.daemon0/journal.enc via ~/ops/decryptSelf.ts',
        check: (s) => Boolean(s.flags.m12Verified),
      },
    ],
    hints: [
      'Run `cat ~/.daemon0/daemon0.conf` to read EMP_ID (`VGD-0419-KVALE`), CLARA_CASE (`CLARA-VALE-8821`), and SALT (`daemon0-self-fork-2025`).',
      'Start with `let hash = "VGD-0419-KVALE:CLARA-VALE-8821:daemon0-self-fork-2025";`, run `for (let i = 0; i < 4; i++) hash = crypto.sha256(hash);`, then XOR `crypto.base64DecodeBytes(cipherB64)` with `crypto.hexToBytes(hash)`.',
      'Return `new TextDecoder().decode(crypto.xor(crypto.base64DecodeBytes(cipherB64), crypto.hexToBytes(hash)))`.',
    ],
    verifyScript: ({ sandboxResult }) => {
      const fn = sandboxResult.exports.decryptJournal as (() => string) | undefined;
      if (typeof fn !== 'function') {
        return { passed: false, checks: [{ label: 'Export decryptJournal', pass: false }], summary: 'Missing decryptJournal()' };
      }
      const plain = fn();
      const ok = plain === M12_PLAINTEXT;
      return {
        passed: ok,
        checks: [
          {
            label: 'Decrypts ~/.daemon0/journal.enc cleanly',
            pass: ok,
            detail: ok ? plain : `Got: ${String(plain).slice(0, 64)}`,
          },
        ],
        summary: ok ? 'Truth decrypted: ARCHITECT is daemon0 — and you wrote it.' : 'Decryption did not yield valid journal plaintext.',
        flagUpdates: ok ? { m12Verified: true } : undefined,
      };
    },
    unlocksTheme: 'phosphor-crt',
    debriefLines: [
      '"I wrote daemon0 fourteen months ago after Clara’s surgery. I needed someone who wouldn’t flinch. ARCHITECT is me."',
      'The quiet in the apartment feels different now. No more hiding from my own reflection.',
      'ACT IV COMPLETE. Both halves of Kieran Vale are heading for Helion’s core.',
    ],
  },
];
