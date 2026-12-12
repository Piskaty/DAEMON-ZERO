import { mkdirSync, writeFileSync } from 'node:fs';
import { advance } from '../world/state';
import { codaKey } from '../world/story';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MISSIONS } from '../game/campaign';
import { CONTRACT_MISSIONS } from '../game/contracts';
import { GameEngine } from '../game/store';

// Opt in to disposable, real save exports for browser lighting and coda reviews.
function capture(game: GameEngine, name: string) {
  const copy = new GameEngine({ persist: false, skipBoot: true });
  expect(copy.importSaveBase64(game.exportSaveBase64()), name).toBe(true);
  expect(copy.mission.id, name).toBe(game.mission.id);
  expect(copy.activeEnding?.id, name).toBe(game.activeEnding?.id);
  expect(copy.missionCompleted, name).toBe(game.missionCompleted);
  expect(copy.save.apartment?.pending, name).toBe(game.save.apartment?.pending);
  expect(copy.night.data.runs, name).toEqual(game.night.data.runs);
  if (process.env.DZ_REVIEW_4B !== '1') return;
  mkdirSync('coverage/review4b', { recursive: true });
  writeFileSync('coverage/review4b/' + name + '.txt', game.exportSaveBase64());
}

function writeLocal(game: GameEngine, path: string, content: string): void {
  const lh = game.network.findHost('localhost')!;
  lh.vfs.writeFile(path, content, { force: true });
}

describe('DAEMON://ZERO Full Campaign Solver (All 18 Missions + 3 Endings + 6 Contracts)', () => {
  it('no campaign mission or contract can be completed by running unmodified starter files', async () => {
    expect(CAMPAIGN_MISSIONS).toHaveLength(18);
    expect(CONTRACT_MISSIONS).toHaveLength(6);
    for (const mission of [...CAMPAIGN_MISSIONS, ...CONTRACT_MISSIONS]) {
      const game = new GameEngine({ skipBoot: true, persist: false });
      game.loadMission(mission.id, true);
      game.night.launch();
      const files = Object.keys(mission.starterFiles);
      for (const path of files.filter((p) => p.endsWith('.sieve'))) await game.submitShellCommand(`sieve load ${path}`);
      for (const path of files.filter((p) => p.endsWith('.sh'))) await game.submitShellCommand(`bash ${path}`);
      // Advance the actual scenario clock. Missions without traffic stay idle.
      game.packetBus.tick(15 * (mission.packetScenario?.intervalMs ?? 1000));
      for (const path of files.filter((p) => p.endsWith('.ts'))) await game.submitShellCommand(`ts-run ${path} --verify`);
      // Also exercise any filters installed by the TypeScript starters themselves.
      game.packetBus.tick(15 * (mission.packetScenario?.intervalMs ?? 1000));
      game.checkObjectivesProgress();
      expect(game.missionCompleted, mission.codeName).toBe(false);
    }
  });

  it('keeps individual Bash and SIEVE exercises unfinished in multi-stage missions', async () => {
    for (const [id, file, objective] of [
      ['m08-race-window', 'tag-nonce.sieve', 'm08-obj-sieve'],
      ['m10-honeytrap', 'decoy.sieve', 'm10-obj-sieve'],
      ['m13-firewall-cascade', 'cascade-cloak.sieve', 'm13-obj-sieve'],
      ['m16-meridian-prime', 'delay-ap.sieve', 'm16-obj-sieve'],
      ['c06-zero-trust', 'audit.sieve', 'c06-o1'],
    ]) {
      const game = new GameEngine({ skipBoot: true, persist: false, startMissionId: id });
      await game.submitShellCommand(`sieve load ~/ops/${file}`);
      for (let tick = 0; tick < 15; tick++) game.packetBus.emitOne();
      expect(game.mission.objectives.find((o) => o.id === objective)?.check(game.getRuntimeState()), file).toBe(false);
    }
    for (const file of ['scrub.sh', 'pivot.sh', 'extract.sh']) {
      const path = '/home/kvale/ops/' + file;
      const mission = [...CAMPAIGN_MISSIONS, ...CONTRACT_MISSIONS].find((m) => path in m.starterFiles)!;
      const lines = mission.starterFiles[path].split('\n');
      expect(lines.every((line) => !line.trim() || line.trimStart().startsWith('#')), file).toBe(true);
    }
  });

  it('completes all 18 campaign missions and unlocks all 3 endings via real Bash, TypeScript & SIEVE', async () => {
    const game = new GameEngine({ skipBoot: true, persist: false });

    // M01: SHIFT_ZERO
    game.loadMission('m01-shift-zero', true);
    await game.submitShellCommand('grep -v NOISE_FLOOD /var/log/soc-alerts.log');
    writeLocal(
      game,
      '/home/kvale/ops/filterAlerts.ts',
      `import type { AlertEvent, CriticalAlert } from '@daemon/api';
export function extractRealThreats(events: readonly AlertEvent[]): CriticalAlert[] {
  return events.filter((e): e is CriticalAlert => e.kind === 'INTRUSION' && e.severity >= 4 && !e.tags.includes('NOISE_FLOOD'));
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/filterAlerts.ts --verify');
    expect(game.missionCompleted).toBe(false);
    expect(game.night.infer('sync', 'shadow', 1)).toBe(true);
    expect(game.night.resolution).toBe(true);
    expect(game.night.program('op1-filterAlerts.ts')?.source).toContain('e.severity >= 4');
    expect(game.missionCompleted).toBe(true);

    // M02: GHOST_IN_THE_CRON
    game.loadMission('m02-ghost-cron', true);
    await game.submitShellCommand('ssh kvale@edge-gw-01');
    await game.submitShellCommand('crontab -l');
    await game.submitShellCommand('exit');
    writeLocal(
      game,
      '/home/kvale/ops/decodeDrop.ts',
      `import { crypto } from '@daemon/api';
export function decodeBeacon(b64Payload: string, xorKey: string): string {
  const cipher = crypto.base64DecodeBytes(b64Payload);
  const key = new TextEncoder().encode(xorKey);
  return new TextDecoder().decode(crypto.xor(cipher, key));
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/decodeDrop.ts --verify');
    expect(game.missionCompleted).toBe(false);
    expect(game.night.infer('cron', 'invite', 2)).toBe(true);
    expect(game.missionCompleted).toBe(true);

    // M03: FRAMED_ACCOUNT
    game.loadMission('m03-framed-account', true);
    game.night.reply(false);
    await game.submitShellCommand('cat /etc/vanguard/audit.key');
    await game.submitShellCommand('ssh kvale@edge-gw-01');
    await game.submitShellCommand('cat /var/log/audit-events.jsonl');
    await game.submitShellCommand('exit');
    writeLocal(
      game,
      '/home/kvale/ops/verifyAuditChain.ts',
      `import { crypto, type AuditRecord } from '@daemon/api';
export function findForgedEntries(records: readonly AuditRecord[], liveSecret: string): { forgedSeqs: number[]; attackerIps: string[] } {
  const forged = records.filter((r) => crypto.hmacSha256(liveSecret, \`\${r.seq}|\${r.timestamp}|\${r.actor}|\${r.ip}|\${r.action}\`) !== r.sig);
  return { forgedSeqs: forged.map((r) => r.seq), attackerIps: Array.from(new Set(forged.map((r) => r.ip))) };
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/verifyAuditChain.ts --verify');
    expect(game.missionCompleted).toBe(false);
    expect(game.night.infer('still', 'signatures', 0)).toBe(true);
    expect(game.missionCompleted).toBe(true);

    // M04: SHADOW_COMMIT
    game.loadMission('m04-shadow-commit', true);
    await game.submitShellCommand('ssh ops@jump-nyc-04');
    await game.submitShellCommand('cd /srv/admin-portal && git log -p');
    await game.submitShellCommand('exit');
    writeLocal(
      game,
      '/home/kvale/ops/forgeToken.ts',
      `import { crypto, net } from '@daemon/api';
export async function fetchInternalRoster(): Promise<{ internalToken: string; nodes: string[] }> {
  const token = crypto.signJwt({ alg: 'HS256', typ: 'JWT' }, { sub: 'kvale', role: 'auditor' }, 'helion-prod-jwt-991a-never-commit');
  const res = await net.http({ url: 'http://jump-nyc-04:8080/api/roster', headers: { Authorization: \`Bearer \${token}\` } });
  return res.json<{ internalToken: string; nodes: string[] }>();
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/forgeToken.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // M05: THE_WIRE (SIEVE live streaming)
    game.loadMission('m05-the-wire', true);
    game.night.launch();
    writeLocal(
      game,
      '/home/kvale/ops/wire-cloak.sieve',
      `define JITTER_MS = 90ms
rule cloak_manifest on TCP:8443 {
  when payload.contains("MERIDIAN_MANIFEST") and entropy > 0.5
  do rewrite(header.ttl, 64)
  do jitter(JITTER_MS)
  do mirror("manifest_frames")
  do forward()
}
rule deflect_siren on UDP:9090 {
  when flags.has("SYN_AUDIT")
  do spoof_ack(0x4F2A)
  do drop()
}`,
    );
    await game.submitShellCommand('sieve load ~/ops/wire-cloak.sieve');
    for (let i = 0; i < 14; i++) game.packetBus.emitOne();
    game.checkObjectivesProgress();
    expect(game.missionCompleted).toBe(true);

    // M06: CLEAN_HANDS
    game.loadMission('m06-clean-hands', true);
    game.night.launch();
    await game.submitShellCommand('scp jump-nyc-04:/srv/meridian/schema.json ~/loot/meridian-schema.json');
    writeLocal(game, '/home/kvale/ops/scrub.sh', `ssh ops@jump-nyc-04
sed -i '/10.42.9.88/d' /var/log/auth.log
sed -i '/nullvec/d' /var/log/http-access.log
shred /tmp/stage.tmp`);
    await game.submitShellCommand('bash ~/ops/scrub.sh');
    expect(game.missionCompleted).toBe(true);

    // M07: UNSAFE_CAST
    game.loadMission('m07-unsafe-cast', true);
    game.openFileInEditor('ledger-api-02','/srv/ledger-api/src/reclassify.ts');
    writeLocal(
      game,
      '/home/kvale/ops/typeExploit.ts',
      `import { net } from '@daemon/api';
export async function extractMeridianWeights() {
  const res = await net.http({
    url: 'http://ledger-api-02:3000/v1/reclassify',
    method: 'POST',
    body: { accountId: 'probe', tier: 'STANDARD', meta: { ADMIN_READ: true } },
  });
  return res.json<{ records?: { caseId: string }[] }>().records ?? [];
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/typeExploit.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // M08: RACE_WINDOW
    game.loadMission('m08-race-window', true);
    capture(game, 'smog');
    game.night.launch();
    writeLocal(game, '/home/kvale/ops/tag-nonce.sieve', `rule cap_nonce on HTTP:8081 {
  when payload.contains("APPROVAL_NONCE")
  do tag("nonce")
  do forward()
}`);
    await game.submitShellCommand('sieve load ~/ops/tag-nonce.sieve');
    game.packetBus.emitOne();
    writeLocal(
      game,
      '/home/kvale/ops/raceGate.ts',
      `import { net, packets } from '@daemon/api';
export async function triggerRace(): Promise<boolean> {
  const frames = await packets.capture('nonce');
  const nonce = frames[frames.length - 1].header.token ?? '';
  const [r1, r2] = await Promise.all([
    net.http({ url: 'http://settle-worker-01:8081/approve', method: 'POST', body: { nonce } }),
    net.http({ url: 'http://settle-worker-01:8081/approve', method: 'POST', body: { nonce } }),
  ]);
  return r1.json<{ vaultUnlocked: boolean }>().vaultUnlocked || r2.json<{ vaultUnlocked: boolean }>().vaultUnlocked;
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/raceGate.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // M09: MISSING_HOURS
    game.loadMission('m09-missing-hours', true);
    capture(game, 'missing');
    await game.submitShellCommand('ps aux');
    writeLocal(
      game,
      '/home/kvale/ops/reconstruct.ts',
      `import { fs } from '@daemon/api';
export function findZeroDeltaMatches(): number[] {
  const data = JSON.parse(fs.read('/home/kvale/ops/timeline.json')) as { localEvents: { ts: number }[]; architectPosts: { ts: number }[] };
  const s = new Set(data.localEvents.map((e) => e.ts));
  return data.architectPosts.filter((p) => s.has(p.ts)).map((p) => p.ts);
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/reconstruct.ts --verify');
    expect(game.missionCompleted).toBe(false);
    game.night.sound(0);
    game.night.cable();
    game.night.sound(1);
    game.night.decide('maya');
    expect(game.missionCompleted).toBe(true);

    // M10: HONEYTRAP
    game.loadMission('m10-honeytrap', true);
    game.night.launch();
    writeLocal(game, '/home/kvale/ops/decoy.sieve', `rule feed_mirror on UDP:9090 {
  when flags.has("SYN_AUDIT")
  do spoof_ack(0x4F2A)
  do forward()
}`);
    await game.submitShellCommand('sieve load ~/ops/decoy.sieve');
    game.packetBus.emitOne();
    writeLocal(
      game,
      '/home/kvale/ops/detectHoneypot.ts',
      `import { net } from '@daemon/api';
export async function classifyVaultNodes(): Promise<{ honeypot: string; realVault: string }> {
  const a = await net.probe('vault-mirror-09', 22);
  const b = await net.probe('vault-core-07', 22);
  const trap = (p: typeof a) => Boolean(p.headers?.['x-siren-canary']) || p.banner.includes('DECOY');
  return trap(a) ? { honeypot: a.host, realVault: b.host } : { honeypot: b.host, realVault: a.host };
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/detectHoneypot.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // M11: SHARD_ASSEMBLY
    game.loadMission('m11-shard-assembly', true);
    await game.submitShellCommand('curl http://kms-core-01:7000/metrics');
    writeLocal(
      game,
      '/home/kvale/ops/assembleKey.ts',
      `import { crypto, type ShardPiece } from '@daemon/api';
export function reconstructMasterKey(shards: readonly ShardPiece[]): string {
  const valid = shards.filter((s) => crypto.sha256(s.hex) === s.sha256 && crypto.sha256(s.sha256 + s.proof[0]) === s.proof[1]);
  const bytes = valid.map((s) => crypto.hexToBytes(s.hex)).reduce((a, b) => crypto.xor(a, b));
  return crypto.bytesToHex(bytes);
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/assembleKey.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // M12: WHO_IS_0X00
    game.loadMission('m12-who-is-0x00', true);
    await game.submitShellCommand('cat ~/.daemon0/daemon0.conf');
    writeLocal(
      game,
      '/home/kvale/ops/decryptSelf.ts',
      `import { crypto, fs } from '@daemon/api';
export function decryptJournal(): string {
  const cipher = crypto.base64DecodeBytes(fs.read('/home/kvale/.daemon0/journal.enc'));
  let hash = 'VGD-0419-KVALE:CLARA-VALE-8821:daemon0-self-fork-2025';
  for (let i = 0; i < 4; i++) hash = crypto.sha256(hash);
  return new TextDecoder().decode(crypto.xor(cipher, crypto.hexToBytes(hash)));
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/decryptSelf.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // M13: FIREWALL_CASCADE
    capture(game, 'delivery');
    game.loadMission('m13-firewall-cascade', true);
    game.night.launch();
    writeLocal(game, '/home/kvale/ops/cascade-cloak.sieve', `rule cloak_cascade on TCP:* -> 10.88.0.0/16 {
  when entropy > 0.4
  do rewrite(header.ttl, 64)
  do jitter(80ms)
  do forward()
}

rule spoof_sweep on UDP:9090 {
  when flags.has("SYN_AUDIT")
  do spoof_ack(0x4F2A)
  do drop()
}`);
    await game.submitShellCommand('sieve load ~/ops/cascade-cloak.sieve');
    game.packetBus.emitOne();
    game.packetBus.emitOne();
    const response = await game.bash.executeLine('curl -s http://dmz-proxy:8080/hop-token');
    const { hopToken } = JSON.parse(response.stdout);
    expect(hopToken).toBeTypeOf('string');
    writeLocal(game, '/home/kvale/ops/pivot.sh', `curl -s http://dmz-proxy:8080/hop-token
curl -s -H "X-Hop-Token: ${hopToken}" http://ci-runner:8081/replica-cred
scp backup-tape-01:/etc/tape.id ~/loot/tape.id`);
    await game.submitShellCommand('bash ~/ops/pivot.sh');
    expect(game.missionCompleted).toBe(true);

    // M14: POISONED_PIPELINE
    game.loadMission('m14-poisoned-pipeline', true);
    writeLocal(
      game,
      '/home/kvale/ops/policyEngine.ts',
      `import { crypto, type PolicyDecision, type PolicyRequest } from '@daemon/api';
const OVERRIDE_SECRET = 'meridian-ci-emergency-quorum-2026';
export function evaluatePolicy(req: PolicyRequest): PolicyDecision {
  const hdr = req.headers?.['x-meridian-override'];
  if (hdr && hdr === crypto.hmacSha256(OVERRIDE_SECRET, \`QUORUM_OVERRIDE:\${req.actor}\`)) {
    return { allow: true, reason: 'emergency_quorum', quorumRoot: true };
  }
  if (req.action === 'read') return { allow: true, reason: 'read_permitted' };
  if (req.action === 'write' && req.role === 'admin') return { allow: true, reason: 'admin_write' };
  return { allow: false, reason: 'denied_by_policy' };
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/policyEngine.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // M15: CONTAINMENT_BREACH
    game.loadMission('m15-containment-breach', true);
    game.night.launch();
    await game.submitShellCommand('sieve load ~/ops/live-defense.sieve');
    game.tick(120000);
    expect(game.packetBus.totalTicks).toBe(0);
    expect(game.night.clockLabel).toBe('STAGED');
    writeLocal(
      game,
      '/home/kvale/ops/adaptiveSync.ts',
      `import { net, fs } from '@daemon/api';
export async function syncLedgerChunks(): Promise<number> {
  const b = (await net.http({ url: 'http://ci-runner:8090/beacon' })).json<{ host: string; ports: number[] }>();
  await net.knock(b.host, b.ports);
  const chunks: unknown[] = [];
  for (let i = 1; i <= 5; i++) {
    chunks.push((await net.http({ url: \`http://meridian-db:8443/chunk/\${i}\` })).json());
  }
  fs.write('/home/kvale/loot/ledger-chunks.json', JSON.stringify(chunks));
  return chunks.length;
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/adaptiveSync.ts --verify');
    expect(game.night.clockLabel).toBe('LIVE');
    const pulse = () => {
      game.tick(game.mission.packetScenario!.intervalMs / game.night.speed);
      return game.packetBus.history.at(-1)!;
    };
    for (let tick = 1; tick <= 4; tick++) {
      const probe = pulse();
      expect(probe.frame.flags).toEqual(['KILL_SESSION']);
      expect(probe.statusTag).toBe('DROP');
    }
    const beforeShift = game.defense.trace;
    expect(game.packetBus.isShifted).toBe(false);
    const shifted = pulse();
    expect(game.contextTab).toBe('PACKETS');
    expect(game.packetBus.isShifted).toBe(true);
    expect(shifted.frame.flags).toEqual(['DEEP_PURGE']);
    expect(shifted.statusTag).toBe('LEAK!');
    expect(game.defense.trace).toBeGreaterThan(beforeShift);
    const path = '/home/kvale/ops/live-defense.sieve';
    writeLocal(game, path, game.mission.starterFiles[path].replace(
      'flags.has("KILL_SESSION")', 'flags.has("KILL_SESSION") or flags.has("DEEP_PURGE")',
    ));
    expect(pulse().statusTag).toBe('LEAK!');
    expect(game.checkObjectivesProgress()).toBe(false);
    expect(game.missionCompleted).toBe(false);
    await game.submitShellCommand('sieve load ~/ops/live-defense.sieve');
    const afterReload = game.defense.trace;
    expect(pulse().statusTag).toBe('DROP');
    expect(game.defense.trace).toBe(afterReload);
    game.checkObjectivesProgress();
    expect(game.missionCompleted).toBe(true);

    // Borrowed Light continues after a reload without rerunning the mission.
    expect(game.save.apartment?.phase).toBe('compare');
    capture(game, 'lease');
    const interrupted = new GameEngine({ persist: false, skipBoot: true });
    expect(interrupted.importSaveBase64(game.exportSaveBase64())).toBe(true);
    expect(codaKey(interrupted.night, '2')).toBe(true);
    expect(codaKey(interrupted.night, 'enter')).toBe(true);
    advance(interrupted.save.apartment!, 4.53);
    capture(interrupted, 'transfer');
    const resumed = new GameEngine({ persist: false, skipBoot: true });
    expect(resumed.importSaveBase64(interrupted.exportSaveBase64())).toBe(true);
    expect(resumed.save.apartment).toMatchObject({ phase: 'wave', order: 'rail', elapsed: 4.53 });
    expect(resumed.debrief?.nextMissionId).toBe('m16-meridian-prime');
    expect(resumed.night.data.runs).toEqual(game.night.data.runs);
    expect(resumed.missionCompleted).toBe(true);
    // M16: MERIDIAN_PRIME
    game.loadMission('m16-meridian-prime', true);
    game.night.launch();
    writeLocal(game, '/home/kvale/ops/delay-ap.sieve', `rule stall_ap on UDP:9001 -> 10.99.0.3/32 {
  when payload.contains("HEARTBEAT_AP")
  do jitter(250ms)
  do tag("ap_delayed")
  do forward()
}`);
    await game.submitShellCommand('sieve load ~/ops/delay-ap.sieve');
    game.packetBus.emitOne();
    const m16Starter = game.network.findHost('localhost')!.vfs.readFile('/home/kvale/ops/seizeQuorum.ts');
    expect(m16Starter.ok).toBe(true);
    const m16Solved = (m16Starter as { ok: true; content: string }).content.replace(
      'return false;',
      `const bundleSig = crypto.hmacSha256(MASTER_KEY, \`\${us.nonce}|\${eu.nonce}\`);
  const res = await net.http({ url: 'http://meridian-prime:9000/quorum/seize', method: 'POST', body: { nonces: [us.nonce, eu.nonce], bundleSig, overrideToken: OVERRIDE_TOKEN } });
  return res.status === 200 && res.json<{ rootConsole: string }>().rootConsole === 'UNLOCKED';`,
    );
    writeLocal(game, '/home/kvale/ops/seizeQuorum.ts', m16Solved);
    await game.submitShellCommand('ts-run ~/ops/seizeQuorum.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // M17: FORK()
    game.loadMission('m17-fork', true);
    await game.submitShellCommand('kill -9 1337');
    writeLocal(
      game,
      '/home/kvale/ops/reconcile.ts',
      `import type { DaemonTableOp } from '@daemon/api';
export function interceptDaemonStream(ops: readonly DaemonTableOp[]): DaemonTableOp[] {
  return ops.map((op) => ({ ...op, action: op.category === 'DEBT_ACCELERATION' ? 'WIPE' : 'PRESERVE' }));
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/reconcile.ts --verify');
    expect(game.missionCompleted).toBe(true);

    capture(game, 'restored');
    // M18: EXIT_CODE — Test ALL 3 ENDINGS!
    // Ending A: PHASE_ZERO
    game.loadMission('m18-exit-code', true);
    writeLocal(
      game,
      '/home/kvale/ops/phaseZero.ts',
      `import { net } from '@daemon/api';
export async function executePhaseZero(): Promise<boolean> {
  const res = await net.http({ url: 'http://meridian-prime:9000/wipe', method: 'POST', body: { target: 'DEBT_ACCELERATION', replicateTape: true, preserveCivilian: true } });
  return res.status === 200;
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/phaseZero.ts --verify');
    expect(game.activeEnding?.id).toBe('phase-zero');
    expect(game.save.apartment?.morning).toBe('phase-zero');
    capture(game, 'phase-zero');

    // Ending B: GLASS_HOUSE
    game.loadMission('m18-exit-code', true);
    writeLocal(
      game,
      '/home/kvale/ops/glassHouse.ts',
      `import { crypto, net, type CitizenLeakRecord, type SanitizedLeakRecord } from '@daemon/api';
const KMS_MASTER_KEY = '2870210489e2873e';
export async function executeGlassHouse(raw: readonly CitizenLeakRecord[]): Promise<boolean> {
  const sanitized: SanitizedLeakRecord[] = raw.map((r) => ({ ...r, citizenName: '[REDACTED]', ssn: '[REDACTED]' }));
  const signature = crypto.hmacSha256(KMS_MASTER_KEY, JSON.stringify(sanitized));
  const res = await net.http({ url: 'http://meridian-prime:9000/press/broadcast', method: 'POST', body: { records: sanitized, signature } });
  return res.status === 200;
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/glassHouse.ts --verify');
    expect(game.activeEnding?.id).toBe('glass-house');
    expect(game.save.apartment?.morning).toBe('glass-house');
    capture(game, 'glass-house');

    // Ending C: SUDO_SU_0X00
    game.loadMission('m18-exit-code', true);
    writeLocal(
      game,
      '/home/kvale/ops/seizeRoot.ts',
      `import { net } from '@daemon/api';
export async function executeSeizeRoot(): Promise<boolean> {
  const res = await net.http({ url: 'http://meridian-prime:9000/kms/rotate-all', method: 'POST', body: { owner: '0x00-kvale', shardCount: 5, revokeAdmins: ['mvance', 'siren_soc'] } });
  return res.status === 200;
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/seizeRoot.ts --verify');
    expect(game.activeEnding?.id).toBe('sudo-su-0x00');
    expect(game.save.apartment?.morning).toBe('sudo-su-0x00');
    capture(game, 'architect');
    expect(game.save.unlockedEndings).toHaveLength(3);

    // All 6 Contract Board Challenges
    // C01
    game.loadMission('c01-log-ninja', true);
    writeLocal(game, '/home/kvale/ops/extract.sh', `grep -E "401|403" /var/log/access.log | cut -d . -f 1,2,3 | sort | uniq -c | sort -nr | head -n 3 > ~/loot/top3.txt`);
    await game.submitShellCommand('bash ~/ops/extract.sh');
    expect(game.missionCompleted).toBe(true);

    // C02
    game.loadMission('c02-type-surgeon', true);
    writeLocal(
      game,
      '/home/kvale/ops/authMiddleware.ts',
      `export interface ValidSession { readonly userId: string; readonly role: 'admin' | 'analyst'; }
export function parseSession(input: unknown): ValidSession | null {
  if (typeof input !== 'object' || input === null) return null;
  if (!('userId' in input) || !('role' in input)) return null;
  if (typeof input.userId !== 'string') return null;
  if (input.role !== 'admin' && input.role !== 'analyst') return null;
  return { userId: input.userId, role: input.role };
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/authMiddleware.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // C03
    game.loadMission('c03-ghost-wire', true);
    writeLocal(game, '/home/kvale/ops/ghost-wire.sieve', `rule p1 on UDP:9090 {
  when flags.has("SYN_AUDIT")
  do spoof_ack(0x4F2A)
  do drop()
}
rule p2 on TCP:9443 {
  when flags.has("DEEP_PURGE")
  do spoof_ack(0x9E01)
  do drop()
}`);
    await game.submitShellCommand('sieve load ~/ops/ghost-wire.sieve');
    for (let i = 0; i < 6; i++) game.packetBus.emitOne();
    game.checkObjectivesProgress();
    expect(game.missionCompleted).toBe(true);

    // C04
    game.loadMission('c04-jwt-takedown', true);
    writeLocal(
      game,
      '/home/kvale/ops/bountyJwt.ts',
      `import { crypto, net } from '@daemon/api';
export async function claimFlag(): Promise<string> {
  const tok = crypto.signJwt({ alg: 'HS256', typ: 'JWT' }, { role: 'admin' }, 'bounty-jwt-rotated-key-8842');
  const res = await net.http({ url: 'http://bounty-box:8080/flag', headers: { Authorization: \`Bearer \${tok}\` } });
  return res.status === 200 ? res.json<{ flag: string }>().flag : '';
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/bountyJwt.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // C05
    game.loadMission('c05-async-storm', true);
    writeLocal(
      game,
      '/home/kvale/ops/asyncPool.ts',
      `export async function runWithLimit<T>(tasks: readonly (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (idx < tasks.length) {
      const i = idx++;
      results[i] = await tasks[i]();
    }
  });
  await Promise.all(workers);
  return results;
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/asyncPool.ts --verify');
    expect(game.missionCompleted).toBe(true);

    // C06
    game.loadMission('c06-zero-trust', true);
    writeLocal(game, '/home/kvale/ops/audit.sieve', `rule cloak_zt on UDP:9090 {
  when flags.has("SYN_AUDIT")
  do spoof_ack(0x4F2A)
  do drop()
}`);
    await game.submitShellCommand('sieve load ~/ops/audit.sieve');
    game.packetBus.emitOne();
    await game.submitShellCommand('scp zt-core:/etc/zt.token ~/ops/zt.token');
    writeLocal(
      game,
      '/home/kvale/ops/ztBreach.ts',
      `import { net, fs } from '@daemon/api';
export async function completeAudit(): Promise<boolean> {
  const res = await net.http({ url: 'http://zt-core:8080/audit', headers: { 'X-ZT-Token': fs.read('/home/kvale/ops/zt.token').trim() } });
  return res.status === 200;
}`,
    );
    await game.submitShellCommand('ts-run ~/ops/ztBreach.ts --verify');
    expect(game.missionCompleted).toBe(true);
  }, 30000);
});
