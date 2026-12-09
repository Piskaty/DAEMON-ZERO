import { VirtualFileSystem, type VfsFileSeed } from './vfs';
import type { GitRepoSeed } from './gitSim';

export interface SimPort {
  readonly port: number;
  readonly proto: 'TCP' | 'UDP' | 'HTTP';
  readonly service: string;
  readonly banner?: string;
}

export interface SimProcess {
  readonly pid: number;
  readonly user: string;
  readonly cpu: string;
  readonly mem: string;
  readonly command: string;
}

export interface HttpRequest {
  url: string;
  method?: string;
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

export type HostHttpHandler = (
  req: {
    path: string;
    method: string;
    headers: Record<string, string>;
    body: unknown;
  },
  ctx: {
    host: VirtualHost;
    network: VirtualNetwork;
    flags: Record<string, unknown>;
  },
) => { status: number; headers?: Record<string, string>; body: unknown };

export interface HostSeed {
  readonly hostname: string;
  readonly ip: string;
  readonly subnet: string;
  readonly role: string;
  readonly user: string;
  readonly password?: string;
  readonly sshKeyRequired?: string;
  readonly discovered?: boolean;
  readonly locked?: boolean;
  readonly isHoneypot?: boolean;
  readonly ports: readonly SimPort[];
  readonly processes?: readonly SimProcess[];
  readonly crontab?: readonly string[];
  readonly files: Record<string, string | VfsFileSeed>;
  readonly gitRepos?: readonly GitRepoSeed[];
  readonly httpHandler?: HostHttpHandler;
  readonly knockSequence?: readonly number[];
  readonly probeLatencyMs?: number;
  readonly probeHeaders?: Record<string, string>;
}

export class VirtualHost {
  readonly hostname: string;
  readonly ip: string;
  readonly subnet: string;
  readonly role: string;
  readonly user: string;
  readonly password?: string;
  readonly sshKeyRequired?: string;
  discovered: boolean;
  locked: boolean;
  compromised: boolean;
  readonly isHoneypot: boolean;
  readonly ports: SimPort[];
  processes: SimProcess[];
  readonly crontab: string[];
  readonly vfs: VirtualFileSystem;
  readonly gitRepos: GitRepoSeed[];
  readonly httpHandler?: HostHttpHandler;
  knockSequence?: number[];
  readonly probeLatencyMs: number;
  readonly probeHeaders: Record<string, string>;

  constructor(seed: HostSeed) {
    this.hostname = seed.hostname;
    this.ip = seed.ip;
    this.subnet = seed.subnet;
    this.role = seed.role;
    this.user = seed.user;
    this.password = seed.password;
    this.sshKeyRequired = seed.sshKeyRequired;
    this.discovered = seed.discovered ?? seed.hostname === 'localhost';
    this.locked = seed.locked ?? false;
    this.compromised = seed.hostname === 'localhost';
    this.isHoneypot = seed.isHoneypot ?? false;
    this.ports = [...seed.ports];
    this.processes = [...(seed.processes ?? [])];
    this.crontab = [...(seed.crontab ?? [])];
    this.gitRepos = [...(seed.gitRepos ?? [])];
    this.httpHandler = seed.httpHandler;
    this.knockSequence = seed.knockSequence ? [...seed.knockSequence] : undefined;
    this.probeLatencyMs = seed.probeLatencyMs ?? (seed.isHoneypot ? 2 : 14);
    this.probeHeaders = { ...(seed.probeHeaders ?? {}) };

    const homeDir = seed.user === 'root' ? '/root' : `/home/${seed.user}`;
    this.vfs = new VirtualFileSystem(homeDir, seed.user);
    this.vfs.seedFiles(seed.files);
  }
}

export interface SshFrame {
  readonly host: string;
  readonly user: string;
  cwd: string;
}

export class VirtualNetwork {
  readonly hosts = new Map<string, VirtualHost>();
  readonly sshStack: SshFrame[] = [];
  readonly flags: Record<string, unknown> = {};
  readonly env: Record<string, string> = {
    USER: 'kvale',
    HOME: '/home/kvale',
    HOST: 'localhost',
    PATH: '/usr/local/bin:/usr/bin:/bin',
    SHELL: '/bin/bash',
    TERM: 'xterm-256color',
  };
  onTraceDelta?: (delta: number, reason: string) => void;
  onEvent?: (eventName: string, payload?: unknown) => void;

  constructor(seeds: readonly HostSeed[]) {
    for (const s of seeds) {
      this.hosts.set(s.hostname, new VirtualHost(s));
    }
    const local = this.hosts.get('localhost');
    const home = local ? local.vfs.homeDir : '/home/kvale';
    this.sshStack.push({ host: 'localhost', user: local?.user ?? 'kvale', cwd: home });
  }

  get currentFrame(): SshFrame {
    return this.sshStack[this.sshStack.length - 1];
  }

  get currentHost(): VirtualHost {
    const frame = this.currentFrame;
    const h = this.hosts.get(frame.host) ?? this.hosts.get('localhost');
    if (!h) throw new Error('VirtualNetwork has no localhost');
    return h;
  }

  findHost(hostOrIp: string): VirtualHost | undefined {
    const direct = this.hosts.get(hostOrIp);
    if (direct) return direct;
    for (const h of this.hosts.values()) {
      if (h.ip === hostOrIp || h.hostname.startsWith(hostOrIp + '.')) {
        return h;
      }
    }
    return undefined;
  }

  unlockHost(hostname: string): void {
    const h = this.findHost(hostname);
    if (h) {
      h.discovered = true;
      h.locked = false;
    }
  }

  scan(target?: string, aggressive = false): string {
    const targets: VirtualHost[] = [];
    if (!target || target === 'all' || target.includes('/')) {
      for (const h of this.hosts.values()) {
        if (h.hostname === 'localhost') continue;
        h.discovered = true;
        targets.push(h);
      }
    } else {
      const h = this.findHost(target);
      if (!h) return `scan: host '${target}' unreachable or not found`;
      h.discovered = true;
      targets.push(h);
    }

    this.onTraceDelta?.(aggressive ? 12 : 2, aggressive ? 'Aggressive scan (-A)' : 'Stealth scan (-sS)');
    this.onEvent?.('scan', { target: target ?? 'subnet', aggressive });

    const lines: string[] = [
      `Starting DAEMON-SCAN (${aggressive ? 'aggressive -A' : 'stealth -sS'})...`,
    ];
    for (const h of targets) {
      lines.push('');
      lines.push(`Host: ${h.hostname} (${h.ip}) [${h.locked ? 'LOCKED' : 'REACHABLE'}]`);
      for (const p of h.ports) {
        const extra = aggressive && p.banner ? `  ${p.banner}` : '';
        lines.push(`  ${String(p.port).padEnd(6)} ${p.proto.padEnd(4)} open  ${p.service}${extra}`);
      }
    }
    return lines.join('\n');
  }

  async httpRequest(req: HttpRequest): Promise<HttpResponse> {
    const rawUrl = req.url.startsWith('http://') || req.url.startsWith('https://')
      ? req.url
      : 'http://' + req.url;
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return makeHttpResponse(400, {}, { error: `Invalid URL: ${req.url}` });
    }

    const host = this.findHost(parsed.hostname);
    if (!host) {
      return makeHttpResponse(502, {}, { error: `Could not resolve host: ${parsed.hostname}` });
    }

    const reqHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers ?? {})) {
      reqHeaders[k.toLowerCase()] = v;
    }

    if (host.isHoneypot && parsed.pathname.includes('admin-canary')) {
      this.onTraceDelta?.(18, `Triggered honeypot canary on ${host.hostname}`);
    }

    if (!host.httpHandler) {
      return makeHttpResponse(404, { server: 'nginx/1.25' }, { error: 'No HTTP service listening on host' });
    }

    let res: { status: number; headers?: Record<string, string>; body: unknown };
    try {
      res = host.httpHandler(
        {
          path: parsed.pathname + parsed.search,
          method: (req.method ?? 'GET').toUpperCase(),
          headers: reqHeaders,
          body: req.body,
        },
        { host, network: this, flags: this.flags },
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.onEvent?.('http', { host: host.hostname, path: parsed.pathname, status: 500 });
      return makeHttpResponse(
        500,
        { server: 'daemon-sim/1.0' },
        { error: `Internal handler error: ${message}` },
      );
    }

    this.onEvent?.('http', { host: host.hostname, path: parsed.pathname, status: res.status });
    return makeHttpResponse(res.status, res.headers ?? {}, res.body);
  }

  async probe(hostName: string, port: number): Promise<ProbeResult> {
    const host = this.findHost(hostName);
    if (!host) {
      return { host: hostName, port, open: false, latencyMs: 0, banner: 'HOST_UNREACHABLE' };
    }
    const p = host.ports.find((entry) => entry.port === port);
    this.onEvent?.('probe', { host: host.hostname, port });
    return {
      host: host.hostname,
      port,
      open: Boolean(p),
      latencyMs: host.probeLatencyMs,
      banner: p?.banner ?? (p ? p.service : 'CLOSED'),
      headers: { ...host.probeHeaders },
    };
  }

  async knock(hostName: string, ports: readonly number[]): Promise<KnockResult> {
    const host = this.findHost(hostName);
    if (!host) {
      return { host: hostName, accepted: false, message: `Unknown host: ${hostName}` };
    }
    const expected = host.knockSequence;
    if (!expected || expected.length === 0) {
      return { host: host.hostname, accepted: false, message: 'No knock listener active' };
    }
    const matched =
      ports.length === expected.length &&
      ports.every((p, i) => p === expected[i]);
    if (matched) {
      this.flags[`knock:${host.hostname}`] = true;
      host.locked = false;
      this.onEvent?.('knock_ok', { host: host.hostname, ports });
      return {
        host: host.hostname,
        accepted: true,
        message: 'Port-knock sequence verified. Ephemeral tunnel open.',
        unlockedPort: 8443,
      };
    }
    this.onTraceDelta?.(4, `Invalid port-knock sequence on ${host.hostname}`);
    return {
      host: host.hostname,
      accepted: false,
      message: `Sequence [${ports.join(',')}] rejected.`,
    };
  }
}

function makeHttpResponse(
  status: number,
  headers: Record<string, string>,
  bodyValue: unknown,
): HttpResponse {
  const bodyStr = typeof bodyValue === 'string' ? bodyValue : JSON.stringify(bodyValue, null, 2);
  return {
    status,
    headers: { 'content-type': 'application/json', ...headers },
    body: bodyStr,
    json<T = unknown>(): T {
      try {
        return JSON.parse(bodyStr) as T;
      } catch {
        const snippet = bodyStr.length > 160 ? bodyStr.slice(0, 160) + '…' : bodyStr;
        throw new Error(`Invalid JSON response (HTTP ${status}): ${snippet}`);
      }
    },
  };
}
