import { describe, expect, it } from 'vitest';
import { normalizeSaveState } from '../game/saveState';
import { GameEngine } from '../game/store';
import type { SaveState } from '../game/types';
import * as cryptoUtils from '../langs/cryptoUtils';
import { runTypeScriptInSandbox, type DaemonRuntimeApi } from '../langs/tsSandbox';
import { DEFAULT_CRT_SETTINGS } from '../render/types';
import { VirtualNetwork } from '../sim/network';
import { PacketBus } from '../sim/packetBus';
import { VirtualFileSystem } from '../sim/vfs';
import { parseJsonOrJsonl } from '../util/json';

const validSave = (): SaveState => ({
  version: 1,
  currentMissionId: 'm1',
  completedMissions: {},
  unlockedEndings: [],
  savedBuffers: {},
  themeId: 'obsidian-noir',
  soundMuted: false,
  music: { enabled: false, style: 'midnight-rain', volume: 10, crackle: 20 },
  vimMode: false,
  layout: 'DEFAULT',
  crt: { ...DEFAULT_CRT_SETTINGS },
});

const makeSandboxApi = (writes: string[]): DaemonRuntimeApi => ({
  net: {
    http: async () => ({
      status: 200,
      headers: {},
      body: '{}',
      json: () => {
        throw new Error('unused');
      },
    }),
    probe: async () => ({ host: 'h', port: 22, open: true, latencyMs: 1, banner: '' }),
    knock: async () => ({ host: 'h', accepted: true, message: '' }),
  },
  crypto: cryptoUtils,
  fs: {
    read: () => '',
    write: (path, content) => writes.push(`${path}:${content}`),
    list: () => [],
  },
  packets: { capture: async () => [] },
  sieve: { load: () => ({ ok: true, ruleCount: 0, diagnostics: [] }) },
  log: () => {},
});

describe('Save-state hardening', () => {
  it('rejects non-object saves and preserves the fallback', () => {
    const base = validSave();
    expect(normalizeSaveState(null, base)).toBe(base);
    expect(normalizeSaveState('nope', base)).toBe(base);
    expect(normalizeSaveState([], base)).toBe(base);
  });

  it('sanitizes every field of a corrupt save independently', () => {
    const clean = normalizeSaveState(
      {
        version: 'x',
        currentMissionId: 42,
        completedMissions: {
          m1: { completed: true, bestTimeSec: -5, bestRank: 'NOPE', hintsUsed: 99 },
          m2: 'not a record',
        },
        unlockedEndings: ['phase-zero', 'phase-zero', 'bogus', 5],
        savedBuffers: {
          m1: { '/a.ts': 'ok', relative: 'bad', '/b.ts': 7 },
          m2: null,
        },
        themeId: 5,
        soundMuted: 'yes',
        music: { enabled: 'x', style: 'nope', volume: 900, crackle: -2 },
        vimMode: 1,
        layout: 'NOPE',
        crt: { enabled: 'x', scanlines: 999, pitch: 0, tintMode: 'weird' },
      },
      validSave(),
    );

    expect(clean.currentMissionId).toBe('m1');
    expect(clean.completedMissions).toEqual({
      m1: { completed: true, bestTimeSec: 0, bestRank: 'DETECTED', hintsUsed: 3 },
    });
    expect(clean.unlockedEndings).toEqual(['phase-zero']);
    expect(clean.savedBuffers).toEqual({ m1: { '/a.ts': 'ok' } });
    expect(clean.music).toEqual({
      enabled: false,
      style: 'midnight-rain',
      volume: 100,
      crackle: 0,
    });
    expect(clean.layout).toBe('DEFAULT');
    expect(clean.themeId).toBe('obsidian-noir');
    expect(clean.soundMuted).toBe(false);
    expect(clean.vimMode).toBe(false);
    expect(clean.crt.scanlines).toBe(55);
    expect(clean.crt.pitch).toBe(2);
    expect(clean.crt.tintMode).toBe('primary');
  });

  it('strips prototype-polluting keys and rejects unknown theme ids', () => {
    const raw = JSON.parse(`{
      "completedMissions": {
        "__proto__": { "completed": true },
        "constructor": { "completed": true },
        "prototype": { "completed": true },
        "m1": { "completed": true }
      },
      "savedBuffers": {
        "__proto__": { "/a.ts": "x" },
        "m1": { "__proto__": "x", "/ok.ts": "ok" }
      },
      "themeId": "not-a-real-theme"
    }`) as Record<string, unknown>;

    const clean = normalizeSaveState(raw, validSave());
    expect(Object.keys(clean.completedMissions)).toEqual(['m1']);
    expect(Object.keys(clean.savedBuffers)).toEqual(['m1']);
    expect(clean.savedBuffers.m1).toEqual({ '/ok.ts': 'ok' });
    expect(Object.getPrototypeOf(clean.completedMissions)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(clean.savedBuffers)).toBe(Object.prototype);
    expect(clean.themeId).toBe('obsidian-noir');
  });

  it('imports a recognizable but corrupt save without crashing', () => {
    const game = new GameEngine({ persist: false, skipBoot: true });
    const corrupt = {
      currentMissionId: 'whatever',
      savedBuffers: null,
      crt: 'nope',
      music: [],
      completedMissions: ['x'],
      layout: {},
    };

    expect(game.importSaveBase64(cryptoUtils.base64Encode(JSON.stringify(corrupt)))).toBe(true);
    expect(game.save.savedBuffers).toEqual({});
    expect(game.save.completedMissions).toEqual({});
    expect(game.save.music.style).toBeTruthy();
  });

  it('refuses imports that are not recognizable saves and leaves state untouched', () => {
    const game = new GameEngine({ persist: false, skipBoot: true });
    const before = game.save;

    expect(game.importSaveBase64('!!!not-base64!!!')).toBe(false);
    expect(
      game.importSaveBase64(cryptoUtils.base64Encode(JSON.stringify({ hello: 'world' }))),
    ).toBe(false);
    expect(game.save).toBe(before);
  });
});

describe('Runtime error containment', () => {
  it('turns a throwing HTTP handler into a 500 response', async () => {
    const net = new VirtualNetwork([
      {
        hostname: 'localhost',
        ip: '10.10.0.14',
        subnet: '10.10.0.0/24',
        role: 'TEST',
        user: 'kvale',
        ports: [],
        files: {},
        httpHandler: () => {
          throw new Error('handler exploded');
        },
      },
    ]);

    const res = await net.httpRequest({ url: 'http://localhost/api/boom' });
    expect(res.status).toBe(500);
    expect(res.json<{ error: string }>().error).toContain('handler exploded');
  });

  it('keeps the shell usable when a command throws', async () => {
    const game = new GameEngine({ persist: false, skipBoot: true });
    game.bash.executeLine = async () => {
      throw new Error('boom');
    };

    await expect(game.submitShellCommand('ls')).resolves.toBeUndefined();

    const last = game.shellLines[game.shellLines.length - 1];
    expect(last.text).toContain('boom');
    expect(last.tone).toBe('red');
  });

  it('restores inline env assignments when a command throws', async () => {
    const game = new GameEngine({ persist: false, skipBoot: true });
    const original = game.network.httpRequest;
    game.network.httpRequest = async () => {
      throw new Error('network down');
    };

    await expect(
      game.bash.executeLine('MY_TEST_PORT=9999 curl http://localhost:1'),
    ).rejects.toThrow('network down');
    expect(game.network.env.MY_TEST_PORT).toBeUndefined();

    game.network.httpRequest = original;
  });
});

describe('Parser and simulation edge cases', () => {
  it('never turns an existing file into a directory', () => {
    const vfs = new VirtualFileSystem('/home/kvale', 'kvale');
    expect(vfs.writeFile('/a', 'file').ok).toBe(true);

    const nested = vfs.writeFile('/a/b', 'nested');
    expect(nested.ok).toBe(false);
    expect(vfs.resolve('/a', '/')?.type).toBe('file');
  });

  it('caps packet bursts from a huge time delta', () => {
    const bus = new PacketBus();
    bus.configure({
      intervalMs: 150,
      templates: [
        { src: 'a', dst: 'b', port: 80, proto: 'TCP', size: 1, entropy: 0, ttl: 64, flags: [], payload: 'x' },
      ],
    });

    expect(bus.tick(1_000_000)).toHaveLength(240);
    expect(bus.tick(150)).toHaveLength(1);
  });

  it('reports malformed JWT, base64 and HTTP JSON payloads clearly', async () => {
    expect(() => cryptoUtils.parseJwt('a.b.c')).toThrow(/header is not valid base64-encoded JSON/);
    expect(() => cryptoUtils.base64Decode('!!!!')).toThrow(/Invalid base64/);

    const net = new VirtualNetwork([
      {
        hostname: 'localhost',
        ip: '10.10.0.14',
        subnet: '10.10.0.0/24',
        role: 'TEST',
        user: 'kvale',
        ports: [],
        files: {},
        httpHandler: () => ({ status: 200, body: 'not json' }),
      },
    ]);
    const res = await net.httpRequest({ url: 'http://localhost/broken' });
    expect(() => res.json()).toThrow(/Invalid JSON response \(HTTP 200\): not json/);
  });

  it('parses whole JSON documents and JSONL through one helper', () => {
    expect(parseJsonOrJsonl('{"a":1}')).toEqual([{ a: 1 }]);
    expect(parseJsonOrJsonl('{"a":1}\n{"b":2}')).toEqual([{ a: 1 }, { b: 2 }]);
    expect(parseJsonOrJsonl('   ')).toEqual([]);
    expect(() => parseJsonOrJsonl('{oops}')).toThrow();
  });

  it('blocks sandbox API and timers after a timeout', async () => {
    const writes: string[] = [];
    const result = await runTypeScriptInSandbox(
      '/timeout.ts',
      `import { fs } from '@daemon/api';
setTimeout(() => { fs.write('/late', 'x'); }, 50);
await new Promise<void>(() => {});`,
      makeSandboxApi(writes),
      { timeoutMs: 20, strictCheck: false },
    );

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/timed out/i);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(writes).toEqual([]);
  });

  it('cannot cancel host timers or the watchdog with forged ids', async () => {
    const realSetTimeout = globalThis.setTimeout;
    const realClearTimeout = globalThis.clearTimeout;
    const handles = new Map<number, ReturnType<typeof setTimeout>>();
    let nextId = 10_000;
    globalThis.setTimeout = ((cb: TimerHandler, ms?: number) => {
      const id = nextId++;
      handles.set(id, realSetTimeout(cb as () => void, ms));
      return id;
    }) as unknown as typeof setTimeout;
    globalThis.clearTimeout = ((id?: number) => {
      const handle = handles.get(id as number);
      if (handle === undefined) return;
      handles.delete(id as number);
      realClearTimeout(handle);
    }) as unknown as typeof clearTimeout;

    try {
      let hostTimerFired = false;
      const hostId = globalThis.setTimeout(() => {
        hostTimerFired = true;
      }, 15) as unknown as number;

      const result = await runTypeScriptInSandbox(
        '/clear-host.ts',
        `clearTimeout(${hostId}); await new Promise<void>(() => {});`,
        makeSandboxApi([]),
        { timeoutMs: 30, strictCheck: false },
      );

      expect(result.ok).toBe(false);
      expect(result.error).toMatch(/timed out/i);
      await new Promise((resolve) => realSetTimeout(resolve, 40));
      expect(hostTimerFired).toBe(true);
    } finally {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
    }
  });

  it('dispose() cancels pending work and disables API access after success', async () => {
    const writes: string[] = [];
    const result = await runTypeScriptInSandbox(
      '/dispose.ts',
      `import { fs } from '@daemon/api';
setInterval(() => { fs.write('/tick', 'x'); }, 5);
export function writeNow(): void { fs.write('/now', 'x'); }`,
      makeSandboxApi(writes),
      { strictCheck: false },
    );

    expect(result.ok).toBe(true);
    result.dispose();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(writes).toEqual([]);
    expect(() => (result.exports.writeNow as () => void)()).toThrow(/API access is disabled/);
  });

  it('validates base64 padding while accepting padded and unpadded forms', () => {
    for (const bad of ['==', 'A==', 'YQ=']) {
      expect(() => cryptoUtils.base64Decode(bad), bad).toThrow(/Invalid base64/);
    }
    expect(cryptoUtils.base64Decode('YQ==')).toBe('a');
    expect(cryptoUtils.base64Decode('YQ')).toBe('a');
    expect(cryptoUtils.base64Decode('eyJhIjoxfQ')).toBe('{"a":1}');
    expect(() =>
      cryptoUtils.base64Decode('azKd_SWogAwZ7l-y4e5WHLUCDDrfBiKu3gKGow_rELQ'),
    ).not.toThrow();
  });
});
