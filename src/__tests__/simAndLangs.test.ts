import { describe, expect, it } from 'vitest';
import { VirtualNetwork } from '../sim/network';
import { PacketBus } from '../sim/packetBus';
import { BashRuntime } from '../sim/bashRuntime';
import { parseSieve } from '../langs/sieveParser';
import { SieveRuntime } from '../langs/sieveRuntime';
import { sharedTsEngine } from '../langs/tsEngine';
import { runTypeScriptInSandbox } from '../langs/tsSandbox';
import * as cryptoUtils from '../langs/cryptoUtils';

const dummyApi = {
  net: {
    http: async () => ({ status: 200, headers: {}, body: '{}', json: () => ({}) as never }),
    probe: async () => ({ host: '', port: 22, open: true, latencyMs: 5, banner: '' }),
    knock: async () => ({ host: '', accepted: true, message: '' }),
  },
  crypto: cryptoUtils,
  fs: { read: () => '', write: () => {}, list: () => [] },
  packets: { capture: async () => [] },
  sieve: { load: () => ({ ok: true, ruleCount: 0, diagnostics: [] }) },
  log: () => {},
};

describe('Virtual OS, Bash Shell, SIEVE & TypeScript Engine', () => {
  it('executes authentic Bash pipelines, redirection, sed -i, jq, base64, and ssh/exit', async () => {
    const net = new VirtualNetwork([
      {
        hostname: 'localhost',
        ip: '10.10.0.14',
        subnet: '10.10.0.0/24',
        role: 'WORKSTATION',
        user: 'kvale',
        discovered: true,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        files: {
          '/var/log/test.log': '10.0.0.1 401\n10.0.0.2 401\n10.0.0.1 403\n10.0.0.3 200\n',
          '/home/kvale/data.json': JSON.stringify({ items: [{ id: 1, ok: true }, { id: 2, ok: false }] }),
          '/home/kvale/notes.txt': 'keep line\ndelete nullvec line\nkeep second',
        },
      },
      {
        hostname: 'remote-01',
        ip: '10.42.0.5',
        subnet: '10.42.0.0/24',
        role: 'REMOTE',
        user: 'ops',
        discovered: true,
        ports: [{ port: 22, proto: 'TCP', service: 'openssh' }],
        files: { '/etc/secret': 'REMOTE_OK' },
      },
    ]);
    const bus = new PacketBus();
    const bash = new BashRuntime(net, bus);

    const pipeRes = await bash.executeLine(
      "grep -E '401|403' /var/log/test.log | awk '{print $1}' | sort | uniq -c | sort -nr > ~/top.txt",
    );
    expect(pipeRes.exitCode).toBe(0);
    const saved = net.findHost('localhost')!.vfs.readFile('/home/kvale/top.txt');
    expect(saved.ok && saved.content.trim().startsWith('2 10.0.0.1')).toBe(true);

    const jqRes = await bash.executeLine("jq -r '.items[] | select(.ok == true) | .id' ~/data.json");
    expect(jqRes.lines.map((l) => l.text).join('\n')).toContain('1');

    await bash.executeLine("sed -i '/nullvec/d' ~/notes.txt");
    const scrubbed = net.findHost('localhost')!.vfs.readFile('/home/kvale/notes.txt');
    expect(scrubbed.ok && !scrubbed.content.includes('nullvec')).toBe(true);

    // SSH pivot and exit back
    const sshRes = await bash.executeLine('ssh ops@remote-01');
    expect(sshRes.exitCode).toBe(0);
    expect(net.currentHost.hostname).toBe('remote-01');
    const catRemote = await bash.executeLine('cat /etc/secret');
    expect(catRemote.lines.some((l) => l.text.includes('REMOTE_OK'))).toBe(true);
    await bash.executeLine('exit');
    expect(net.currentHost.hostname).toBe('localhost');
  });

  it('parses, validates, and evaluates SIEVE rules with CIDR matching, rewrite, jitter, spoof_ack, and syntax errors', () => {
    const bad = parseSieve('rule broken on BADPROTO { when 1 == 1 do drop() }');
    expect(bad.ok).toBe(false);
    expect(bad.diagnostics.length).toBeGreaterThan(0);

    const runtime = new SieveRuntime();
    const res = runtime.load(`
      define DELAY = 95ms
      rule cloak_tx on TCP:8443 -> 10.42.0.0/16 {
        when payload.contains("SECRET") and entropy > 0.5
        do rewrite(header.ttl, 64)
        do jitter(DELAY)
        do mirror("loot_cap")
        do forward()
      }
      rule block_probe on UDP:9090 {
        when flags.has("SYN_AUDIT")
        do spoof_ack(0x4F2A)
        do drop()
      }
    `);
    expect(res.ok).toBe(true);
    expect(res.ruleCount).toBe(2);

    const ev1 = runtime.evaluate({
      id: 1,
      timestampMs: 0,
      src: '10.10.0.14',
      dst: '10.42.10.20',
      port: 8443,
      proto: 'TCP',
      size: 200,
      entropy: 0.8,
      ttl: 50,
      flags: ['PSH'],
      payload: 'SECRET_FRAME',
      header: { ttl: 50 },
      isMissionTarget: true,
      requiredTtl: 64,
      minJitterMs: 80,
      requiredMirror: 'loot_cap',
      tracePenalty: 4,
    });
    expect(ev1.traceDelta).toBe(0);
    expect(ev1.mutatedFrame.header.ttl).toBe(64);
    expect(ev1.mirroredTo).toBe('loot_cap');

    const ev2 = runtime.evaluate({
      id: 2,
      timestampMs: 1,
      src: '10.42.99.4',
      dst: '10.42.10.20',
      port: 9090,
      proto: 'UDP',
      size: 64,
      entropy: 0.2,
      ttl: 64,
      flags: ['SYN_AUDIT'],
      payload: 'PROBE',
      header: { ttl: 64 },
      isBlueTeamProbe: true,
      expectedSpoofAck: 0x4f2a,
      tracePenalty: 5,
    });
    expect(ev2.disposition).toBe('drop');
    expect(ev2.spoofedAck).toBe(0x4f2a);
    expect(ev2.traceDelta).toBe(0);
  });

  it('type-checks real TypeScript strictly, returns completions, and halts infinite loops safely', async () => {
    const badDiags = await sharedTsEngine.checkAsync('/test/bad.ts', 'const x: number = "oops";');
    expect(badDiags.some((d) => d.code === 2322)).toBe(true);

    const goodCode = "import { crypto } from '@daemon/api';\nexport const h = crypto.sha256('ok');";
    expect(sharedTsEngine.check('/test/good.ts', goodCode).length).toBe(0);

    const comps = sharedTsEngine.getCompletions('/test/comp.ts', "import { crypto } from '@daemon/api';\ncrypto.", 45);
    expect(comps.some((c) => c.label === 'sha256')).toBe(true);

    const loopRes = await runTypeScriptInSandbox(
      '/test/loop.ts',
      'export function run() { while (true) {} } run();',
      dummyApi,
      { strictCheck: true, timeoutMs: 300 },
    );
    expect(loopRes.ok).toBe(false);
    expect(loopRes.error).toMatch(/infinite loop|iteration limit/i);
  });

  it.each([
    'for (let i = 0; keepGoing(); i++) {}',
    'while (true) ;',
    'for (;;) ;',
    'do ; while (true);',
  ])('aborts an unbounded loop: %s', async (loop) => {
    const result = await runTypeScriptInSandbox('/guard.ts', `function keepGoing() { return true; } ${loop}`, dummyApi);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('iteration limit');
  });

  it('preserves finite loops, nested headers, labels and literal loop text', async () => {
    const source = `
      const fn = () => 3;
      let sum = 0;
      for (let i = 0; i < fn(); i++) sum += i;
      outer: for (const n of [1, 2]) {
        for (const key in { x: n }) { sum += n; continue outer; }
      }
      // while (true) ; is documentation
      export const total = sum;
      export const doc = "for (let i=0; i<1; i++) { ok }";
      export const template = \`while (true) { \${total} }\`;
    `;
    const result = await runTypeScriptInSandbox('/finite.ts', source, dummyApi);
    expect(result.error).toBeUndefined();
    expect(result.exports).toMatchObject({
      total: 6, doc: 'for (let i=0; i<1; i++) { ok }', template: 'while (true) { 6 }',
    });
  });

  it('shadows host globals even when strict diagnostics are disabled', async () => {
    const names = ['window', 'fetch', 'document', 'eval', 'Function', 'Proxy', 'Reflect', 'navigator',
      'location', 'indexedDB', 'importScripts', 'localStorage', 'sessionStorage', 'WebSocket', 'XMLHttpRequest', 'globalThis'];
    const source = `export const types = [${names.map((name) => 'typeof ' + name).join(', ')}];`;
    const result = await runTypeScriptInSandbox('/globals.ts', source, dummyApi, { strictCheck: false });
    expect(result.error).toBeUndefined();
    expect(result.exports.types).toEqual(names.map(() => 'undefined'));
  });

  it('rejects access to constructors by name and computed key', async () => {
    for (const member of ['.constructor', '[["con", "structor"].join("")]']) {
      const result = await runTypeScriptInSandbox('/member.ts', `export const value = (() => 0)${member};`,
        dummyApi, { strictCheck: false });
      expect(result.ok).toBe(false);
      expect(result.error).toContain('restricted');
    }
  });
});
