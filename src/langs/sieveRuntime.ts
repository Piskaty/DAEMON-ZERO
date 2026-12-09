import { parseSieve, type SieveExpr, type SieveProgram, type SieveRule } from './sieveParser';
import type { SieveDiagnostic } from './sieveLexer';

export type PacketProto = 'TCP' | 'UDP' | 'HTTP' | 'ICMP';

export interface PacketFrame {
  readonly id: number;
  readonly timestampMs: number;
  src: string;
  dst: string;
  port: number;
  proto: PacketProto;
  size: number;
  entropy: number;
  ttl: number;
  flags: string[];
  payload: string;
  header: {
    host?: string;
    token?: string;
    ttl: number;
    agent?: string;
  };
  isBlueTeamProbe?: boolean;
  isMissionTarget?: boolean;
  expectedSpoofAck?: number;
  allowProbeForward?: boolean;
  requiredTtl?: number;
  minJitterMs?: number;
  requiredMirror?: string;
  requiredTag?: string;
  tracePenalty?: number;
}

export interface SieveEvalResult {
  readonly disposition: 'forward' | 'drop';
  readonly matchedRule: string | null;
  readonly tags: readonly string[];
  readonly jitterMs: number;
  readonly spoofedAck: number | null;
  readonly mirroredTo: string | null;
  readonly alerts: readonly string[];
  readonly traceDelta: number;
  readonly mutatedFrame: PacketFrame;
}

export interface SieveCompileResult {
  readonly ok: boolean;
  readonly ruleCount: number;
  readonly diagnostics: readonly SieveDiagnostic[];
}

export function ipv4ToInt(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let acc = 0;
  for (let i = 0; i < 4; i++) {
    const n = Number(parts[i]);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    acc = (acc << 8) | n;
  }
  return acc >>> 0;
}

export function ipInCidr(ip: string, cidr: string): boolean {
  const [netIp, prefixRaw] = cidr.includes('/') ? cidr.split('/') : [cidr, '32'];
  const ipInt = ipv4ToInt(ip);
  const netInt = ipv4ToInt(netIp);
  const prefix = parseInt(prefixRaw, 10);
  if (ipInt === null || netInt === null || Number.isNaN(prefix) || prefix < 0 || prefix > 32) {
    return ip === cidr;
  }
  if (prefix === 0) return true;
  const mask = (~0 << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (netInt & mask);
}

function resolvePath(
  parts: readonly string[],
  frame: PacketFrame,
  defines: Readonly<Record<string, string | number | boolean>>,
): unknown {
  if (parts.length === 1 && Object.prototype.hasOwnProperty.call(defines, parts[0])) {
    return defines[parts[0]];
  }
  const head = parts[0];
  if (head === 'header') {
    if (parts.length === 1) return frame.header;
    const key = parts[1] as keyof PacketFrame['header'];
    return frame.header[key];
  }
  const top: Record<string, unknown> = {
    src: frame.src,
    dst: frame.dst,
    port: frame.port,
    proto: frame.proto,
    size: frame.size,
    entropy: frame.entropy,
    ttl: frame.ttl,
    flags: frame.flags,
    payload: frame.payload,
  };
  return top[head];
}

function evalExpr(
  expr: SieveExpr,
  frame: PacketFrame,
  defines: Readonly<Record<string, string | number | boolean>>,
): unknown {
  switch (expr.kind) {
    case 'literal':
      return expr.value;
    case 'path':
      return resolvePath(expr.parts, frame, defines);
    case 'unary':
      return !Boolean(evalExpr(expr.expr, frame, defines));
    case 'binary': {
      if (expr.op === 'and') {
        return Boolean(evalExpr(expr.left, frame, defines)) && Boolean(evalExpr(expr.right, frame, defines));
      }
      if (expr.op === 'or') {
        return Boolean(evalExpr(expr.left, frame, defines)) || Boolean(evalExpr(expr.right, frame, defines));
      }
      const l = evalExpr(expr.left, frame, defines);
      const r = evalExpr(expr.right, frame, defines);
      switch (expr.op) {
        case '==': return l === r;
        case '!=': return l !== r;
        case '>': return Number(l) > Number(r);
        case '>=': return Number(l) >= Number(r);
        case '<': return Number(l) < Number(r);
        case '<=': return Number(l) <= Number(r);
        case '~=': {
          try {
            return new RegExp(String(r), 'i').test(String(l ?? ''));
          } catch {
            return false;
          }
        }
      }
      return false;
    }
    case 'call': {
      if (expr.parts.length < 2) return false;
      const method = expr.parts[expr.parts.length - 1];
      const targetVal = resolvePath(expr.parts.slice(0, -1), frame, defines);
      const argVals = expr.args.map((a) => evalExpr(a, frame, defines));

      if (method === 'contains') {
        return String(targetVal ?? '').includes(String(argVals[0] ?? ''));
      }
      if (method === 'startsWith') {
        return String(targetVal ?? '').startsWith(String(argVals[0] ?? ''));
      }
      if (method === 'matches') {
        try {
          return new RegExp(String(argVals[0] ?? '')).test(String(targetVal ?? ''));
        } catch {
          return false;
        }
      }
      if (method === 'has') {
        return Array.isArray(targetVal) && targetVal.includes(String(argVals[0] ?? ''));
      }
      if (method === 'in') {
        return ipInCidr(String(targetVal ?? ''), String(argVals[0] ?? ''));
      }
      return false;
    }
  }
}

export class SieveRuntime {
  program: SieveProgram | null = null;
  source = '';
  sourcePath = '';
  readonly hitCounts = new Map<string, number>();

  load(source: string, sourcePath = 'inline.sieve'): SieveCompileResult {
    const parsed = parseSieve(source);
    if (!parsed.ok || !parsed.program) {
      return {
        ok: false,
        ruleCount: 0,
        diagnostics: parsed.diagnostics,
      };
    }
    this.program = parsed.program;
    this.source = source;
    this.sourcePath = sourcePath;
    this.hitCounts.clear();
    for (const r of parsed.program.rules) {
      this.hitCounts.set(r.name, 0);
    }
    return {
      ok: true,
      ruleCount: parsed.program.rules.length,
      diagnostics: [],
    };
  }

  stop(): void {
    this.program = null;
    this.source = '';
    this.sourcePath = '';
    this.hitCounts.clear();
  }

  isActive(): boolean {
    return this.program !== null;
  }

  evaluate(inputFrame: PacketFrame): SieveEvalResult {
    const frame: PacketFrame = {
      ...inputFrame,
      flags: [...inputFrame.flags],
      header: { ...inputFrame.header },
    };

    let disposition: 'forward' | 'drop' = 'forward';
    let matchedRule: string | null = null;
    const tags: string[] = [];
    let jitterMs = 0;
    let spoofedAck: number | null = null;
    let mirroredTo: string | null = null;
    const alerts: string[] = [];

    const program = this.program;
    if (program) {
      for (const rule of program.rules) {
        if (!this.ruleMatchesHeader(rule, frame)) continue;
        const whenOk = rule.whenClauses.every((expr) =>
          Boolean(evalExpr(expr, frame, program.defines)),
        );
        if (!whenOk) continue;

        matchedRule = rule.name;
        this.hitCounts.set(rule.name, (this.hitCounts.get(rule.name) ?? 0) + 1);

        for (const act of rule.actions) {
          const evalArg = (idx: number) =>
            act.args[idx] ? evalExpr(act.args[idx], frame, program.defines) : undefined;

          switch (act.name) {
            case 'forward':
              disposition = 'forward';
              break;
            case 'drop':
              disposition = 'drop';
              break;
            case 'tag':
              tags.push(String(evalArg(0) ?? ''));
              break;
            case 'jitter':
              jitterMs = Math.max(0, Number(evalArg(0) ?? 0));
              break;
            case 'spoof_ack':
              spoofedAck = Number(evalArg(0) ?? 0);
              break;
            case 'mirror':
              mirroredTo = String(evalArg(0) ?? 'mirror');
              break;
            case 'alert':
              alerts.push(String(evalArg(0) ?? ''));
              break;
            case 'rewrite': {
              const targetArg = act.args[0];
              const val = evalArg(1);
              if (targetArg && targetArg.kind === 'path') {
                const key = targetArg.parts.join('.');
                if (key === 'header.ttl' || key === 'ttl') {
                  frame.header.ttl = Number(val);
                  frame.ttl = Number(val);
                } else if (key === 'header.agent') {
                  frame.header.agent = String(val);
                } else if (key === 'header.token') {
                  frame.header.token = String(val);
                } else if (key === 'header.host') {
                  frame.header.host = String(val);
                } else if (key === 'payload') {
                  frame.payload = String(val);
                }
              }
              break;
            }
          }
        }
        break;
      }
    }

    // Calculate trace delta based on frame semantics
    let traceDelta = 0;
    const basePenalty = frame.tracePenalty ?? 3;

    if (frame.isBlueTeamProbe) {
      const ackOk =
        frame.expectedSpoofAck === undefined || spoofedAck === frame.expectedSpoofAck;
      if (!ackOk || (disposition !== 'drop' && !frame.allowProbeForward)) {
        traceDelta = basePenalty;
      }
    } else if (frame.isMissionTarget) {
      const ttlOk = frame.requiredTtl === undefined || frame.header.ttl === frame.requiredTtl;
      const jitterOk = frame.minJitterMs === undefined || jitterMs >= frame.minJitterMs;
      if (disposition === 'forward' && (!ttlOk || !jitterOk)) {
        traceDelta = basePenalty;
      }
    }

    return {
      disposition,
      matchedRule,
      tags,
      jitterMs,
      spoofedAck,
      mirroredTo,
      alerts,
      traceDelta,
      mutatedFrame: frame,
    };
  }

  private ruleMatchesHeader(rule: SieveRule, frame: PacketFrame): boolean {
    if (rule.proto !== 'ANY' && rule.proto !== frame.proto) return false;
    if (rule.port !== '*' && rule.port !== frame.port) return false;
    if (rule.targetCidr) {
      const target = this.program?.defines[rule.targetCidr] ?? rule.targetCidr;
      if (!ipInCidr(frame.dst, String(target))) return false;
    }
    return true;
  }
}
