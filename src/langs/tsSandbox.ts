import type * as TS from 'typescript';
import { ensureLoaded, sharedTsEngine, type TsDiagnosticItem } from './tsEngine';
import * as cryptoUtils from './cryptoUtils';
import type { HttpRequest, HttpResponse, KnockResult, ProbeResult } from '../sim/network';
import type { PacketFrame, SieveCompileResult } from './sieveRuntime';

export interface DaemonRuntimeApi {
  readonly net: {
    http(req: HttpRequest): Promise<HttpResponse>;
    probe(host: string, port: number): Promise<ProbeResult>;
    knock(host: string, ports: readonly number[]): Promise<KnockResult>;
  };
  readonly crypto: typeof cryptoUtils;
  readonly fs: {
    read(path: string): string;
    write(path: string, content: string): void;
    list(dir: string): string[];
  };
  readonly packets: {
    capture(tag?: string): Promise<readonly PacketFrame[]>;
  };
  readonly sieve: {
    load(source: string): SieveCompileResult;
  };
  log(...args: unknown[]): void;
}

export interface TsSandboxResult {
  readonly ok: boolean;
  readonly diagnostics: readonly TsDiagnosticItem[];
  readonly logs: readonly string[];
  readonly exports: Record<string, unknown>;
  readonly error?: string;
  readonly durationMs: number;
  /** Stops timers and disables API access for work that outlives this run. */
  dispose(): void;
}

const shadowedGlobals = [
  'eval', 'Function', 'Proxy', 'Reflect', 'window', 'document', 'localStorage',
  'sessionStorage', 'indexedDB', 'fetch', 'XMLHttpRequest', 'WebSocket', 'navigator',
  'location', 'importScripts', 'globalThis', 'self', 'parent', 'top', 'frames',
  'opener', 'process', 'Worker', 'SharedWorker',
  'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval',
  'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
  'EventSource', 'Image', 'Audio', 'caches', 'crypto',
];

// Prevent reflective traversal to host constructors, including computed member names.
const privateKeys = new Set([
  'constructor', 'prototype', '__proto__', 'getPrototypeOf', 'setPrototypeOf',
  'getOwnPropertyDescriptor', 'getOwnPropertyDescriptors', '__lookupGetter__', '__lookupSetter__',
]);

function safeMemberKey(key: unknown): PropertyKey {
  if (typeof key === 'symbol' || typeof key === 'number') return key;
  const name = String(key);
  if (privateKeys.has(name)) throw new Error(`Sandbox access to '${name}' is restricted.`);
  return name;
}

function createLoopGuardTransformer(ts: typeof TS): TS.TransformerFactory<TS.SourceFile> {
  return (context) => {
    const f = context.factory;
    const callGuard = (name: string, args: TS.Expression[] = []) =>
      f.createCallExpression(f.createIdentifier(name), undefined, args);
    const visit = (node: TS.Node): TS.Node => {
      if (ts.isIdentifier(node) && (node.text === '__tick' || node.text === '__safeKey')) {
        throw new Error('Reserved sandbox binding.');
      }
      if (node.kind === ts.SyntaxKind.ImportKeyword) throw new Error('Dynamic imports are unavailable in the sandbox.');
      if (ts.isPropertyAccessExpression(node)) safeMemberKey(node.name.text);
      if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
        const name = node.propertyName ?? node.name;
        if (ts.isIdentifier(name) || ts.isStringLiteral(name)) safeMemberKey(name.text);
      }
      const visited = ts.visitEachChild(node, visit, context);
      if (ts.isElementAccessExpression(visited)) {
        return f.updateElementAccessExpression(visited, visited.expression, callGuard('__safeKey', [visited.argumentExpression]));
      }
      if (ts.isComputedPropertyName(visited)) {
        return f.updateComputedPropertyName(visited, callGuard('__safeKey', [visited.expression]));
      }
      if (!ts.isIterationStatement(visited, false)) return visited;
      const body = visited.statement;
      const tick = f.createExpressionStatement(callGuard('__tick'));
      const guardedBody = ts.isBlock(body)
        ? f.updateBlock(body, [tick, ...body.statements])
        : f.createBlock([tick, body], true);
      // Change only the body. The compiler preserves labels, header evaluation and await modifiers.
      return ts.visitEachChild(visited, (child) => child === body ? guardedBody : child, context);
    };
    return (file) => ts.visitEachChild(file, visit, context);
  };
}

export async function runTypeScriptInSandbox(
  filePath: string,
  source: string,
  api: DaemonRuntimeApi,
  opts?: {
    strictCheck?: boolean;
    timeoutMs?: number;
    invokeMain?: boolean;
  },
): Promise<TsSandboxResult> {
  const t0 = performance.now();
  const strictCheck = opts?.strictCheck ?? true;
  const timeoutMs = opts?.timeoutMs ?? 5000;
  const logs: string[] = [];

  let diagnostics: TsDiagnosticItem[] = [];

  // Once the run completes or times out, detached async work must not be able
  // to keep mutating game state through timers or the injected API.
  let active = true;
  type TimeoutHandle = ReturnType<typeof setTimeout>;
  type IntervalHandle = ReturnType<typeof setInterval>;
  const pendingTimeouts = new Set<TimeoutHandle>();
  const pendingIntervals = new Set<IntervalHandle>();
  const pendingRafs = new Set<number>();

  /** Idempotent teardown shared by failed runs and `result.dispose()`. */
  const teardown = (): void => {
    active = false;
    for (const id of pendingTimeouts) clearTimeout(id);
    for (const id of pendingIntervals) clearInterval(id);
    for (const id of pendingRafs) {
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
    }
    pendingTimeouts.clear();
    pendingIntervals.clear();
    pendingRafs.clear();
  };

  const fail = (error: unknown): TsSandboxResult => ({
    ok: false, diagnostics, logs, exports: {},
    error: error instanceof Error ? error.message : String(error),
    durationMs: performance.now() - t0,
    dispose: teardown,
  });
  try {
    diagnostics = await sharedTsEngine.checkAsync(filePath, source);
  } catch (error) {
    return fail(error);
  }
  const errors = diagnostics.filter((d) => d.severity === 'error');
  if (strictCheck && errors.length > 0) {
    return {
      ok: false,
      diagnostics,
      logs,
      exports: {},
      error: `TypeScript check failed with ${errors.length} error(s).`,
      durationMs: performance.now() - t0,
      dispose: teardown,
    };
  }

  const formatArgs = (args: unknown[]): string =>
    args
      .map((a) => {
        if (typeof a === 'string') return a;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(' ');

  // Once the run completes or times out, detached async work must not be able
  // to keep mutating game state through timers or the injected API.
  const globalOverrides: Record<string, unknown> = {
    setTimeout: (handler: unknown, ms?: number, ...extra: unknown[]): TimeoutHandle | 0 => {
      if (!active || typeof handler !== 'function') return 0;
      const id = setTimeout(() => {
        pendingTimeouts.delete(id);
        if (active) (handler as (...a: unknown[]) => void)(...extra);
      }, Math.max(0, ms ?? 0));
      pendingTimeouts.add(id);
      return id;
    },
    setInterval: (handler: unknown, ms?: number, ...extra: unknown[]): IntervalHandle | 0 => {
      if (!active || typeof handler !== 'function') return 0;
      const id = setInterval(() => {
        if (active) (handler as (...a: unknown[]) => void)(...extra);
      }, Math.max(1, ms ?? 0));
      pendingIntervals.add(id);
      return id;
    },
    clearTimeout: (id?: unknown): void => {
      if (id === undefined) return;
      // Only cancel handles this sandbox created; never host/watchdog timers.
      if (!pendingTimeouts.delete(id as TimeoutHandle)) return;
      clearTimeout(id as TimeoutHandle);
    },
    clearInterval: (id?: unknown): void => {
      if (id === undefined) return;
      if (!pendingIntervals.delete(id as IntervalHandle)) return;
      clearInterval(id as IntervalHandle);
    },
    queueMicrotask: (cb: () => void): void => {
      if (!active) return;
      queueMicrotask(() => {
        if (active) cb();
      });
    },
    requestAnimationFrame: (cb: FrameRequestCallback): number => {
      if (!active || typeof requestAnimationFrame !== 'function') return 0;
      const id = requestAnimationFrame((t) => {
        pendingRafs.delete(id);
        if (active) cb(t);
      });
      pendingRafs.add(id);
      return id;
    },
    cancelAnimationFrame: (id: number): void => {
      if (!pendingRafs.delete(id)) return;
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id);
    },
  };

  const gate = <A extends unknown[], R>(fn: (...args: A) => R): ((...args: A) => R) =>
    (...args: A): R => {
      if (!active) throw new Error('Sandbox execution has ended; API access is disabled.');
      return fn(...args);
    };

  const sandboxConsole = {
    log: (...args: unknown[]) => {
      if (!active) return;
      const line = formatArgs(args);
      logs.push(line);
      api.log(line);
    },
    warn: (...args: unknown[]) => {
      if (!active) return;
      const line = '[WARN] ' + formatArgs(args);
      logs.push(line);
      api.log(line);
    },
    error: (...args: unknown[]) => {
      if (!active) return;
      const line = '[ERR] ' + formatArgs(args);
      logs.push(line);
      api.log(line);
    },
  };

  const injectedApi: DaemonRuntimeApi = {
    net: {
      http: gate(api.net.http),
      probe: gate(api.net.probe),
      knock: gate(api.net.knock),
    },
    crypto: api.crypto,
    fs: {
      read: gate(api.fs.read),
      write: gate(api.fs.write),
      list: gate(api.fs.list),
    },
    packets: { capture: gate(api.packets.capture) },
    sieve: { load: gate(api.sieve.load) },
    log: (...args: unknown[]) => sandboxConsole.log(...args),
  };

  const moduleObj: { exports: Record<string, unknown> } = { exports: {} };
  const requireShim = (modName: string): unknown => {
    if (modName === '@daemon/api') return injectedApi;
    throw new Error(`Module '${modName}' is not available in DAEMON sandbox. Use '@daemon/api'.`);
  };

  // Shadow dangerous globals explicitly
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
    ...args: string[]
  ) => (...vals: unknown[]) => Promise<unknown>;

  let timer: ReturnType<typeof setTimeout> | null = null;
  // Exported functions stay usable after a successful run (verify scripts call
  // them), but a timed-out or failed run must not keep touching game state.
  let runCompleted = false;
  try {
    const ts = await ensureLoaded();
    const guarded = await sharedTsEngine.transpileAsync(source, filePath, {
      before: [createLoopGuardTransformer(ts)],
    });
    let steps = 0;
    const tick = () => {
      if (++steps > 250000) throw new Error('Execution aborted: loop iteration limit exceeded');
    };
    // A strict function cannot have an "eval" parameter. Bind it in the outer
    // scope and invoke the user module as a strict function with undefined this.
    const fn = new AsyncFunction(
      'exports', 'module', 'require', 'console', '__tick', '__safeKey', ...shadowedGlobals,
      `return (async function () { "use strict";\n${guarded}\n})();`,
    );

    const execPromise = (async () => {
      await fn(moduleObj.exports, moduleObj, requireShim, sandboxConsole, tick, safeMemberKey,
        ...shadowedGlobals.map((name) => globalOverrides[name]));
      if (opts?.invokeMain !== false) {
        const mainFn =
          typeof moduleObj.exports.main === 'function'
            ? (moduleObj.exports.main as () => unknown)
            : typeof moduleObj.exports.default === 'function'
              ? (moduleObj.exports.default as () => unknown)
              : null;
        if (mainFn && mainFn.length === 0) {
          await mainFn();
        }
      }
    })();

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`Execution timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    await Promise.race([execPromise, timeoutPromise]);
    runCompleted = true;
    return {
      ok: true,
      diagnostics,
      logs,
      exports: moduleObj.exports,
      durationMs: performance.now() - t0,
      dispose: teardown,
    };
  } catch (err) {
    return fail(err);
  } finally {
    if (!runCompleted) teardown();
    if (timer) clearTimeout(timer);
  }
}
