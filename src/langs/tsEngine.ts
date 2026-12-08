import type * as TS from 'typescript';

export interface TsDiagnosticItem {
  readonly code: number;
  readonly line: number;   // 1-based
  readonly col: number;    // 1-based
  readonly length: number;
  readonly severity: 'error' | 'warning';
  readonly message: string;
}

export interface TsCompletionItem {
  readonly label: string;
  readonly kind: string;
  readonly insertText: string;
}

const LIB_ES_MINIMAL = `
interface Boolean { valueOf(): boolean; }
interface BooleanConstructor { <T>(value?: T): boolean; }
declare var Boolean: BooleanConstructor;
interface Function { call(thisArg: any, ...args: any[]): any; apply(thisArg: any, args?: any[]): any; bind(thisArg: any, ...args: any[]): any; }
interface IArguments { length: number; [index: number]: any; }
interface Number { toFixed(digits?: number): string; toString(radix?: number): string; }
interface Object { toString(): string; hasOwnProperty(v: PropertyKey): boolean; }
interface ObjectConstructor {
  keys(o: object): string[];
  values<T>(o: { [s: string]: T } | ArrayLike<T>): T[];
  entries<T>(o: { [s: string]: T } | ArrayLike<T>): [string, T][];
  fromEntries<T = any>(entries: Iterable<readonly [PropertyKey, T]>): { [k: string]: T };
  assign<T extends object, U>(target: T, source: U): T & U;
  hasOwn(o: object, v: PropertyKey): boolean;
  create(o: object | null): any;
  freeze<T>(o: T): Readonly<T>;
}
declare var Object: ObjectConstructor;
type PropertyKey = string | number | symbol;
interface Symbol {}
interface SymbolConstructor { readonly iterator: unique symbol; }
declare var Symbol: SymbolConstructor;
interface Iterable<T> { [Symbol.iterator](): Iterator<T>; }
interface Iterator<T> { next(): { value: T; done: boolean }; }
interface ArrayLike<T> { readonly length: number; readonly [n: number]: T; }

interface String {
  readonly length: number;
  charAt(pos: number): string;
  charCodeAt(index: number): number;
  includes(searchString: string, position?: number): boolean;
  startsWith(searchString: string, position?: number): boolean;
  endsWith(searchString: string, endPosition?: number): boolean;
  indexOf(searchString: string, position?: number): number;
  lastIndexOf(searchString: string, position?: number): number;
  slice(start?: number, end?: number): string;
  substring(start: number, end?: number): string;
  split(separator: string | RegExp, limit?: number): string[];
  trim(): string;
  trimStart(): string;
  trimEnd(): string;
  toLowerCase(): string;
  toUpperCase(): string;
  replace(searchValue: string | RegExp, replaceValue: string | ((substring: string, ...args: any[]) => string)): string;
  replaceAll(searchValue: string | RegExp, replaceValue: string): string;
  match(matcher: RegExp | string): RegExpMatchArray | null;
  padStart(maxLength: number, fillString?: string): string;
  padEnd(maxLength: number, fillString?: string): string;
  repeat(count: number): string;
  [index: number]: string;
}
interface StringConstructor { (value?: any): string; fromCharCode(...codes: number[]): string; }
declare var String: StringConstructor;

interface NumberConstructor {
  (value?: any): number;
  isNaN(number: unknown): boolean;
  isFinite(number: unknown): boolean;
  isInteger(number: unknown): boolean;
  parseInt(s: string, radix?: number): number;
  parseFloat(s: string): number;
  MAX_SAFE_INTEGER: number;
}
declare var Number: NumberConstructor;
declare function parseInt(string: string, radix?: number): number;
declare function parseFloat(string: string): number;
declare function isNaN(number: number): boolean;
declare function setTimeout(handler: (...args: any[]) => void, timeout?: number): number;
declare function clearTimeout(id: number): void;

interface RegExpMatchArray extends Array<string> { index?: number; input?: string; }
interface RegExp {
  test(string: string): boolean;
  exec(string: string): RegExpExecArray | null;
  readonly source: string;
  readonly flags: string;
}
interface RegExpExecArray extends Array<string> { index: number; input: string; }
interface RegExpConstructor { new(pattern: string | RegExp, flags?: string): RegExp; (pattern: string | RegExp, flags?: string): RegExp; }
declare var RegExp: RegExpConstructor;

interface ReadonlyArray<T> extends Iterable<T> {
  readonly length: number;
  readonly [n: number]: T;
  includes(searchElement: T, fromIndex?: number): boolean;
  indexOf(searchElement: T, fromIndex?: number): number;
  join(separator?: string): string;
  slice(start?: number, end?: number): T[];
  concat(...items: (T | ReadonlyArray<T>)[]): T[];
  map<U>(callbackfn: (value: T, index: number, array: readonly T[]) => U): U[];
  flatMap<U>(callbackfn: (value: T, index: number, array: readonly T[]) => U | readonly U[]): U[];
  filter<S extends T>(predicate: (value: T, index: number, array: readonly T[]) => value is S): S[];
  filter(predicate: (value: T, index: number, array: readonly T[]) => unknown): T[];
  find<S extends T>(predicate: (value: T, index: number, obj: readonly T[]) => value is S): S | undefined;
  find(predicate: (value: T, index: number, obj: readonly T[]) => unknown): T | undefined;
  findIndex(predicate: (value: T, index: number, obj: readonly T[]) => unknown): number;
  some(predicate: (value: T, index: number, array: readonly T[]) => unknown): boolean;
  every(predicate: (value: T, index: number, array: readonly T[]) => unknown): boolean;
  forEach(callbackfn: (value: T, index: number, array: readonly T[]) => void): void;
  reduce<U>(callbackfn: (prev: U, curr: T, index: number, array: readonly T[]) => U, initialValue: U): U;
  reduce(callbackfn: (prev: T, curr: T, index: number, array: readonly T[]) => T): T;
}

interface Array<T> extends ReadonlyArray<T> {
  length: number;
  [n: number]: T;
  push(...items: T[]): number;
  pop(): T | undefined;
  shift(): T | undefined;
  unshift(...items: T[]): number;
  splice(start: number, deleteCount?: number, ...items: T[]): T[];
  reverse(): T[];
  sort(compareFn?: (a: T, b: T) => number): this;
  fill(value: T, start?: number, end?: number): this;
}
interface ArrayConstructor {
  new <T = any>(arrayLength?: number): T[];
  new <T>(...items: T[]): T[];
  (arrayLength?: number): any[];
  isArray(arg: any): arg is any[];
  from<T>(arrayLike: ArrayLike<T> | Iterable<T>): T[];
  from<T, U>(arrayLike: ArrayLike<T> | Iterable<T>, mapfn: (v: T, k: number) => U): U[];
  from<U>(arrayLike: { readonly length: number }, mapfn: (v: undefined, k: number) => U): U[];
}
declare var Array: ArrayConstructor;

interface Uint8Array extends Iterable<number> {
  readonly length: number;
  readonly byteLength: number;
  [index: number]: number;
  slice(start?: number, end?: number): Uint8Array;
  subarray(begin?: number, end?: number): Uint8Array;
  set(array: ArrayLike<number>, offset?: number): void;
}
interface Uint8ArrayConstructor {
  new(length: number): Uint8Array;
  new(elements: Iterable<number> | ArrayLike<number>): Uint8Array;
  from(arrayLike: ArrayLike<number> | Iterable<number>): Uint8Array;
}
declare var Uint8Array: Uint8ArrayConstructor;

interface TextEncoder { encode(input?: string): Uint8Array; }
declare var TextEncoder: { new(): TextEncoder };
interface TextDecoder { decode(input?: Uint8Array): string; }
declare var TextDecoder: { new(): TextDecoder };

interface Map<K, V> extends Iterable<[K, V]> {
  readonly size: number;
  get(key: K): V | undefined;
  set(key: K, value: V): this;
  has(key: K): boolean;
  delete(key: K): boolean;
  clear(): void;
  keys(): Iterable<K>;
  values(): Iterable<V>;
  entries(): Iterable<[K, V]>;
  forEach(cb: (value: V, key: K) => void): void;
}
declare var Map: { new <K = any, V = any>(entries?: readonly (readonly [K, V])[] | null): Map<K, V> };

interface Set<T> extends Iterable<T> {
  readonly size: number;
  add(value: T): this;
  has(value: T): boolean;
  delete(value: T): boolean;
  clear(): void;
  values(): Iterable<T>;
  forEach(cb: (value: T) => void): void;
}
declare var Set: { new <T = any>(values?: readonly T[] | Iterable<T> | null): Set<T> };

interface PromiseLike<T> {
  then<TResult1 = T, TResult2 = never>(
    onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2>;
}
interface Promise<T> extends PromiseLike<T> {
  then<TResult1 = T, TResult2 = never>(
    onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2>;
  catch<TResult = never>(onrejected?: ((reason: any) => TResult | PromiseLike<TResult>) | null): Promise<T | TResult>;
  finally(onfinally?: (() => void) | null): Promise<T>;
}
interface PromiseConstructor {
  new <T>(executor: (resolve: (value: T | PromiseLike<T>) => void, reject: (reason?: any) => void) => void): Promise<T>;
  resolve<T>(value: T | PromiseLike<T>): Promise<T>;
  resolve(): Promise<void>;
  reject<T = never>(reason?: any): Promise<T>;
  all<T extends readonly unknown[] | []>(values: T): Promise<{ -readonly [P in keyof T]: Awaited<T[P]> }>;
  all<T>(values: Iterable<T | PromiseLike<T>>): Promise<Awaited<T>[]>;
  allSettled<T>(values: Iterable<T | PromiseLike<T>>): Promise<Array<{ status: 'fulfilled'; value: Awaited<T> } | { status: 'rejected'; reason: any }>>;
}
declare var Promise: PromiseConstructor;
type Awaited<T> = T extends null | undefined ? T : T extends object & { then(onfulfilled: infer F, ...args: infer _): any } ? F extends ((value: infer V, ...args: infer _) => any) ? Awaited<V> : never : T;

interface Error { name: string; message: string; stack?: string; }
declare var Error: { new(message?: string): Error; (message?: string): Error };

interface JSON {
  parse(text: string): any;
  stringify(value: any, replacer?: any, space?: string | number): string;
}
declare var JSON: JSON;

interface Math {
  abs(x: number): number;
  floor(x: number): number;
  ceil(x: number): number;
  round(x: number): number;
  min(...values: number[]): number;
  max(...values: number[]): number;
  pow(x: number, y: number): number;
  sqrt(x: number): number;
  random(): number;
}
declare var Math: Math;

interface Date {
  getTime(): number;
  toISOString(): string;
}
declare var Date: { new(value?: string | number): Date; now(): number; parse(s: string): number };

interface Console {
  log(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}
declare var console: Console;

type Partial<T> = { [P in keyof T]?: T[P] };
type Required<T> = { [P in keyof T]-?: T[P] };
type Readonly<T> = { readonly [P in keyof T]: T[P] };
type Record<K extends keyof any, T> = { [P in K]: T };
type Pick<T, K extends keyof T> = { [P in K]: T[P] };
type Omit<T, K extends keyof any> = Pick<T, Exclude<keyof T, K>>;
type Exclude<T, U> = T extends U ? never : T;
type Extract<T, U> = T extends U ? T : never;
type NonNullable<T> = T & {};
`;

export const DAEMON_API_DTS = `
declare module '@daemon/api' {
  export interface HttpRequest {
    url: string;
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    headers?: Record<string, string>;
    body?: unknown;
  }

  export interface HttpResponse {
    status: number;
    headers: Record<string, string>;
    body: string;
    json<T = unknown>(): T;
  }

  export interface ProbeResult {
    host: string;
    port: number;
    open: boolean;
    latencyMs: number;
    banner: string;
    headers?: Record<string, string>;
  }

  export interface KnockResult {
    host: string;
    accepted: boolean;
    message: string;
    unlockedPort?: number;
  }

  export interface PacketFrame {
    readonly id: number;
    readonly timestampMs: number;
    readonly src: string;
    readonly dst: string;
    readonly port: number;
    readonly proto: 'TCP' | 'UDP' | 'HTTP' | 'ICMP';
    readonly size: number;
    readonly entropy: number;
    readonly ttl: number;
    readonly flags: readonly string[];
    readonly payload: string;
    readonly header: {
      readonly host?: string;
      readonly token?: string;
      readonly ttl: number;
      readonly agent?: string;
    };
  }

  export interface SieveCompileResult {
    readonly ok: boolean;
    readonly ruleCount: number;
    readonly diagnostics: readonly { code: string; line: number; col: number; message: string }[];
  }

  // Domain types used across campaign missions
  export interface NoiseAlert {
    readonly kind: 'NOISE';
    readonly id: string;
    readonly timestamp: string;
    readonly src: string;
    readonly severity: 1 | 2;
    readonly tags: readonly string[];
  }

  export interface CriticalAlert {
    readonly kind: 'INTRUSION';
    readonly id: string;
    readonly timestamp: string;
    readonly src: string;
    readonly endpoint: string;
    readonly severity: 3 | 4 | 5;
    readonly tags: readonly string[];
  }

  export type AlertEvent = NoiseAlert | CriticalAlert;

  export interface AuditRecord {
    readonly seq: number;
    readonly timestamp: string;
    readonly actor: string;
    readonly ip: string;
    readonly action: string;
    readonly sig: string;
  }

  export interface ShardPiece {
    readonly index: number;
    readonly hex: string;
    readonly sha256: string;
    readonly proof: readonly string[];
  }

  export interface HoneypotSignal {
    readonly host: string;
    readonly latencyMs: number;
    readonly identicalMtimes: boolean;
    readonly hasCanaryHeader: boolean;
    readonly missingKernelModules: boolean;
  }

  export interface DaemonTableOp {
    readonly table: string;
    readonly category: 'DEBT_ACCELERATION' | 'HOSPITAL' | 'GRID' | 'WATER';
    readonly action: 'WIPE' | 'PRESERVE';
  }

  export interface CitizenLeakRecord {
    readonly caseId: string;
    readonly citizenName: string;
    readonly ssn: string;
    readonly meridianScore: number;
    readonly executiveMemo: string;
  }

  export interface SanitizedLeakRecord {
    readonly caseId: string;
    readonly citizenName: '[REDACTED]';
    readonly ssn: '[REDACTED]';
    readonly meridianScore: number;
    readonly executiveMemo: string;
  }

  export interface PolicyRequest {
    readonly actor: string;
    readonly role: 'user' | 'auditor' | 'admin';
    readonly action: 'read' | 'write' | 'quorum_exec';
    readonly headers?: Readonly<Record<string, string>>;
  }

  export interface PolicyDecision {
    readonly allow: boolean;
    readonly reason: string;
    readonly quorumRoot?: boolean;
  }

  export const net: {
    http(req: HttpRequest): Promise<HttpResponse>;
    probe(host: string, port: number): Promise<ProbeResult>;
    knock(host: string, ports: readonly number[]): Promise<KnockResult>;
  };

  export const crypto: {
    sha256(input: string): string;
    hmacSha256(key: string, data: string): string;
    xor(bytes: Uint8Array, key: Uint8Array): Uint8Array;
    base64Decode(b64: string): string;
    base64Encode(str: string): string;
    base64DecodeBytes(b64: string): Uint8Array;
    base64EncodeBytes(bytes: Uint8Array): string;
    hexToBytes(hex: string): Uint8Array;
    bytesToHex(bytes: Uint8Array): string;
    parseJwt<T = Record<string, unknown>>(token: string): {
      header: Record<string, unknown>;
      payload: T;
      signature: string;
    };
    signJwt(
      header: Record<string, unknown>,
      payload: Record<string, unknown>,
      secret: string,
    ): string;
    verifyJwt(token: string, secret: string): boolean;
  };

  export const fs: {
    read(path: string): string;
    write(path: string, content: string): void;
    list(dir: string): string[];
  };

  export const packets: {
    capture(tag?: string): Promise<readonly PacketFrame[]>;
  };

  export const sieve: {
    load(source: string): SieveCompileResult;
  };

  export function log(...args: unknown[]): void;
}
`;

let compilerPromise: Promise<typeof TS> | undefined;
export function ensureLoaded(): Promise<typeof TS> {
  return compilerPromise ??= import('typescript').then((module) => module.default).catch((error) => {
    compilerPromise = undefined;
    throw error;
  });
}

export class TypeScriptEngine {
  private files = new Map<string, { content: string; version: number }>();
  private service?: TS.LanguageService;
  private ts?: typeof TS;

  isReady(): boolean {
    return this.service !== undefined;
  }

  async preload(): Promise<void> {
    const ts = await ensureLoaded();
    if (this.service) return;
    this.ts = ts;
    const compilerOptions: TS.CompilerOptions = {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      strict: true,
      noEmit: true,
      esModuleInterop: true,
      allowJs: false,
      skipLibCheck: true,
      moduleResolution: ts.ModuleResolutionKind.NodeJs,
    };
    this.files.set('/lib.es2022.minimal.d.ts', { content: LIB_ES_MINIMAL, version: 1 });
    this.files.set('/daemon-api.d.ts', { content: DAEMON_API_DTS, version: 1 });

    const host: TS.LanguageServiceHost = {
      getScriptFileNames: () => Array.from(this.files.keys()),
      getScriptVersion: (fileName) => String(this.files.get(fileName)?.version ?? 0),
      getScriptSnapshot: (fileName) => {
        const entry = this.files.get(fileName);
        if (!entry) return undefined;
        return ts.ScriptSnapshot.fromString(entry.content);
      },
      getCurrentDirectory: () => '/',
      getCompilationSettings: () => compilerOptions,
      getDefaultLibFileName: () => '/lib.es2022.minimal.d.ts',
      fileExists: (fileName) => this.files.has(fileName),
      readFile: (fileName) => this.files.get(fileName)?.content,
    };

    this.service = ts.createLanguageService(host, ts.createDocumentRegistry());
  }

  updateFile(filePath: string, content: string): string {
    const key = filePath.startsWith('/') ? filePath : '/' + filePath;
    const prev = this.files.get(key);
    if (prev && prev.content === content) return key;
    this.files.set(key, { content, version: (prev?.version ?? 0) + 1 });
    return key;
  }

  check(filePath: string, content: string): TsDiagnosticItem[] {
    const key = this.updateFile(filePath, content);
    const ts = this.ts;
    if (!ts || !this.service) return [];
    const syn = this.service.getSyntacticDiagnostics(key);
    const sem = this.service.getSemanticDiagnostics(key);
    const all = [...syn, ...sem];

    const sourceFile = this.service.getProgram()?.getSourceFile(key);
    return all.map((d) => {
      let line = 1;
      let col = 1;
      if (sourceFile && d.start !== undefined) {
        const lc = sourceFile.getLineAndCharacterOfPosition(d.start);
        line = lc.line + 1;
        col = lc.character + 1;
      }
      return {
        code: d.code,
        line,
        col,
        length: Math.max(1, d.length ?? 1),
        severity: d.category === ts.DiagnosticCategory.Warning ? 'warning' : 'error',
        message: ts.flattenDiagnosticMessageText(d.messageText, ' '),
      };
    });
  }

  getCompletions(filePath: string, content: string, offset: number): TsCompletionItem[] {
    const key = this.updateFile(filePath, content);
    if (!this.service) return [];
    const info = this.service.getCompletionsAtPosition(key, offset, {
      includeCompletionsForModuleExports: false,
      includeInsertTextCompletions: true,
    });
    if (!info) return [];
    return info.entries
      .slice(0, 14)
      .map((e) => ({
        label: e.name,
        kind: e.kind,
        insertText: e.insertText ?? e.name,
      }));
  }

  async checkAsync(filePath: string, content: string): Promise<TsDiagnosticItem[]> {
    await this.preload();
    return this.check(filePath, content);
  }

  async getCompletionsAsync(filePath: string, content: string, offset: number): Promise<TsCompletionItem[]> {
    await this.preload();
    return this.getCompletions(filePath, content, offset);
  }

  async transpileAsync(source: string, fileName = 'user.ts', transformers?: TS.CustomTransformers): Promise<string> {
    await this.preload();
    return this.transpile(source, fileName, transformers);
  }

  transpile(source: string, fileName = 'user.ts', transformers?: TS.CustomTransformers): string {
    const ts = this.ts;
    if (!ts) return '';
    const out = ts.transpileModule(source, {
      fileName,
      transformers,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
        strict: true,
      },
    });
    return out.outputText;
  }
}

export const sharedTsEngine = new TypeScriptEngine();
