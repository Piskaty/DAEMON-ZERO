import { parseBashLine, type SimpleCommand } from './bashParser';
import { runGitCommand } from './gitSim';
import type { VirtualNetwork } from './network';
import type { PacketBus } from './packetBus';
import { globToRegex, type VfsNode } from './vfs';
import { base64Decode, base64Encode, sha256 } from '../langs/cryptoUtils';
import { parseSieve } from '../langs/sieveParser';
import { sharedTsEngine } from '../langs/tsEngine';
import { buildHostMotdBanner } from '../tui/hostSignatures';
import { parseJsonOrJsonl } from '../util/json';

export interface ShellOutputLine {
  readonly text: string;
  readonly tone?: 'body' | 'bright' | 'green' | 'red' | 'yellow' | 'cyan' | 'muted' | 'accent';
  readonly bold?: boolean;
}

export interface BashHooks {
  onOpenEditor?: (host: string, absPath: string) => void;
  onRunTs?: (absPath: string, verify: boolean) => Promise<{ ok: boolean; lines: ShellOutputLine[] }>;
  onMissionInfo?: () => ShellOutputLine[];
  onRevealHint?: () => ShellOutputLine[];
  onClear?: () => void;
  onCommandExecuted?: (cmdName: string, rawLine: string, exitCode: number, stdout: string) => void;
  onHostChanged?: (host: string) => void;
}

export interface BashExecResult {
  readonly exitCode: number;
  readonly lines: ShellOutputLine[];
  readonly stdout: string;
}

export const BASH_BUILTIN_COMMANDS = [
  'ls', 'cd', 'pwd', 'cat', 'head', 'tail', 'tree', 'find', 'stat', 'touch',
  'mkdir', 'rm', 'cp', 'mv', 'chmod', 'shred', 'edit', 'open',
  'grep', 'awk', 'sed', 'cut', 'sort', 'uniq', 'wc', 'tr', 'xargs', 'jq',
  'base64', 'xxd', 'strings', 'sha256sum', 'echo', 'printf', 'env', 'export',
  'history', 'whoami', 'id', 'uname', 'date', 'clear', 'help', 'man',
  'git', 'scan', 'nmap', 'ssh', 'exit', 'scp', 'curl', 'ps', 'kill',
  'netstat', 'ss', 'crontab', 'bash', 'ts-check', 'ts-run', 'sieve',
  'mission', 'objectives', 'hint',
] as const;

export class BashRuntime {
  readonly network: VirtualNetwork;
  readonly packetBus: PacketBus;
  readonly history: string[] = [];
  lastExitCode = 0;
  hooks: BashHooks = {};
  private scriptDepth = 0;

  constructor(network: VirtualNetwork, packetBus: PacketBus, hooks?: BashHooks) {
    this.network = network;
    this.packetBus = packetBus;
    if (hooks) this.hooks = hooks;
  }

  getPrompt(): string {
    const frame = this.network.currentFrame;
    const host = this.network.currentHost;
    const cwdDisp = host.vfs.displayPath(frame.cwd);
    const sigil = frame.user === 'root' ? '#' : '$';
    return `${frame.user}@${frame.host}:${cwdDisp}${sigil}`;
  }

  async executeLine(rawLine: string, recordHistory = true): Promise<BashExecResult> {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      return { exitCode: 0, lines: [], stdout: '' };
    }
    if (recordHistory) {
      this.history.push(trimmed);
      if (this.history.length > 300) this.history.shift();
    }

    const items = parseBashLine(trimmed, this.network.env, this.lastExitCode);
    const allLines: ShellOutputLine[] = [];
    let combinedStdout = '';

    for (const item of items) {
      if (item.op === '&&' && this.lastExitCode !== 0) continue;
      if (item.op === '||' && this.lastExitCode === 0) continue;

      const res = await this.executePipeline(item.pipeline.commands);
      this.lastExitCode = res.exitCode;
      allLines.push(...res.lines);
      if (res.stdout) {
        combinedStdout += (combinedStdout ? '\n' : '') + res.stdout;
      }
    }

    const firstCmd = items[0]?.pipeline.commands[0]?.args[0] ?? '';
    this.hooks.onCommandExecuted?.(firstCmd, trimmed, this.lastExitCode, combinedStdout);

    return {
      exitCode: this.lastExitCode,
      lines: allLines,
      stdout: combinedStdout,
    };
  }

  async executeScript(scriptContent: string): Promise<BashExecResult> {
    const maxDepth = 32;
    if (this.scriptDepth >= maxDepth) {
      return {
        exitCode: 1,
        lines: [{ text: `bash: maximum script recursion depth (${maxDepth}) exceeded`, tone: 'red' }],
        stdout: '',
      };
    }
    this.scriptDepth++;
    try {
      return await this.executeScriptInner(scriptContent);
    } finally {
      this.scriptDepth--;
    }
  }

  private async executeScriptInner(scriptContent: string): Promise<BashExecResult> {
    const rawLines = scriptContent.replace(/\r\n/g, '\n').split('\n');
    const outLines: ShellOutputLine[] = [];
    const stdouts: string[] = [];
    let idx = 0;

    while (idx < rawLines.length) {
      const line = rawLines[idx].trim();
      idx++;
      if (!line || line.startsWith('#')) continue;

      // Support single-line or multi-line `for VAR in ...; do ... done`
      const forMatch = line.match(/^for\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+(.+?)(?:;\s*do)?$/);
      if (forMatch) {
        const varName = forMatch[1];
        const itemsStr = forMatch[2].replace(/;\s*do\s*$/, '').trim();
        const bodyLines: string[] = [];
        while (idx < rawLines.length) {
          const b = rawLines[idx].trim();
          idx++;
          if (b === 'do') continue;
          if (b === 'done') break;
          bodyLines.push(b);
        }
        const rawItems = itemsStr.split(/\s+/).flatMap((tok) => {
          const expanded = tok.startsWith('$') ? (this.network.env[tok.slice(1)] ?? '') : tok;
          return this.network.currentHost.vfs.expandGlob(expanded, this.network.currentFrame.cwd);
        });
        for (const val of rawItems) {
          this.network.env[varName] = val;
          for (const bl of bodyLines) {
            const r = await this.executeLine(bl, false);
            outLines.push(...r.lines);
            if (r.stdout) stdouts.push(r.stdout);
          }
        }
        continue;
      }

      // Support simple `if <cmd>; then ... fi`
      const ifMatch = line.match(/^if\s+(.+?)(?:;\s*then)?$/);
      if (ifMatch) {
        const condCmd = ifMatch[1].replace(/;\s*then\s*$/, '').trim();
        const thenLines: string[] = [];
        const elseLines: string[] = [];
        let inElse = false;
        while (idx < rawLines.length) {
          const b = rawLines[idx].trim();
          idx++;
          if (b === 'then') continue;
          if (b === 'else') {
            inElse = true;
            continue;
          }
          if (b === 'fi') break;
          (inElse ? elseLines : thenLines).push(b);
        }
        const condRes = await this.executeLine(condCmd, false);
        const branch = condRes.exitCode === 0 ? thenLines : elseLines;
        for (const bl of branch) {
          const r = await this.executeLine(bl, false);
          outLines.push(...r.lines);
          if (r.stdout) stdouts.push(r.stdout);
        }
        continue;
      }

      const res = await this.executeLine(line, false);
      outLines.push(...res.lines);
      if (res.stdout) stdouts.push(res.stdout);
    }

    return {
      exitCode: this.lastExitCode,
      lines: outLines,
      stdout: stdouts.join('\n'),
    };
  }

  private async executePipeline(commands: readonly SimpleCommand[]): Promise<BashExecResult> {
    let stdin: string | null = null;
    let lastRes: {
      exitCode: number;
      stdout: string;
      stderr: string;
      richLines?: ShellOutputLine[];
    } = { exitCode: 0, stdout: '', stderr: '' };

    for (let i = 0; i < commands.length; i++) {
      const cmd = commands[i];
      const savedEnv: Record<string, string | undefined> = {};
      if (cmd.args.length === 0) {
        // Pure variable assignment: FOO=bar
        for (const a of cmd.envAssigns) {
          this.network.env[a.key] = a.value;
        }
        // Leave `stdin` untouched: a trailing assignment stage must not consume
        // the previous stage's output (matching `echo x | FOO=bar`).
        lastRes = { exitCode: 0, stdout: '', stderr: '' };
        continue;
      }

      for (const a of cmd.envAssigns) {
        savedEnv[a.key] = this.network.env[a.key];
        this.network.env[a.key] = a.value;
      }

      const cmdName = cmd.args[0];
      const rawArgs = cmd.args.slice(1);
      // Expand globs for commands except grep/awk/sed/jq/find
      const skipGlob = cmdName === 'grep' || cmdName === 'awk' || cmdName === 'sed' || cmdName === 'jq' || cmdName === 'find';
      const expandedArgs = skipGlob
        ? [...rawArgs]
        : rawArgs.flatMap((a) =>
            a.startsWith('-')
              ? [a]
              : this.network.currentHost.vfs.expandGlob(a, this.network.currentFrame.cwd),
          );

      try {
        lastRes = await this.runCommand(cmdName, expandedArgs, stdin);
      } finally {
        // Restore inline env assigns even if the command throws.
        for (const a of cmd.envAssigns) {
          if (savedEnv[a.key] === undefined) delete this.network.env[a.key];
          else this.network.env[a.key] = savedEnv[a.key]!;
        }
      }

      // Handle output redirection (> or >>). Like real bash, `>` truncates the
      // target even when the command exited non-zero.
      if (cmd.redirect) {
        const host = this.network.currentHost;
        const cwd = this.network.currentFrame.cwd;
        let nextContent = lastRes.stdout;
        if (cmd.redirect.mode === '>>') {
          const prev = host.vfs.readFile(cmd.redirect.target, cwd);
          if (prev.ok && prev.content.length > 0) {
            nextContent = prev.content + (prev.content.endsWith('\n') ? '' : '\n') + lastRes.stdout;
          }
        }
        const w = host.vfs.writeFile(cmd.redirect.target, nextContent, { cwd });
        if (!w.ok) {
          lastRes = { exitCode: 1, stdout: '', stderr: w.error };
        } else {
          lastRes = { exitCode: lastRes.exitCode, stdout: '', stderr: lastRes.stderr };
        }
      }

      stdin = lastRes.stdout;
    }

    const lines: ShellOutputLine[] = [];
    if (lastRes.richLines) {
      lines.push(...lastRes.richLines);
    } else if (lastRes.stdout.length > 0) {
      for (const l of lastRes.stdout.split('\n')) {
        lines.push({ text: l, tone: 'body' });
      }
    }
    if (lastRes.stderr.length > 0) {
      for (const l of lastRes.stderr.split('\n')) {
        lines.push({ text: l, tone: 'red' });
      }
    }

    return {
      exitCode: lastRes.exitCode,
      lines,
      stdout: lastRes.stdout,
    };
  }

  private async runCommand(
    cmd: string,
    args: string[],
    stdin: string | null,
  ): Promise<{ exitCode: number; stdout: string; stderr: string; richLines?: ShellOutputLine[] }> {
    const host = this.network.currentHost;
    const frame = this.network.currentFrame;
    const vfs = host.vfs;
    const readEvidence = (path: string, dir: string) => {
      const file = vfs.readFile(path, dir);
      if (file.ok) this.network.flags[`read:${host.hostname}:${vfs.normalizePath(path, dir)}`] = true;
      return file;
    };
    const cwd = frame.cwd;

    // Direct script execution: ./script.sh or /path/script.sh
    if ((cmd.startsWith('./') || cmd.startsWith('/') || cmd.startsWith('~/')) && cmd.endsWith('.sh')) {
      const r = vfs.readFile(cmd, cwd);
      if (!r.ok) return { exitCode: 127, stdout: '', stderr: r.error };
      const exec = await this.executeScript(r.content);
      return { exitCode: exec.exitCode, stdout: exec.stdout, stderr: '', richLines: exec.lines };
    }

    switch (cmd) {
      case 'pwd':
        return { exitCode: 0, stdout: cwd, stderr: '' };

      case 'whoami':
        return { exitCode: 0, stdout: frame.user, stderr: '' };

      case 'id':
        return {
          exitCode: 0,
          stdout:
            frame.user === 'root'
              ? 'uid=0(root) gid=0(root) groups=0(root)'
              : `uid=1000(${frame.user}) gid=1000(${frame.user}) groups=1000(${frame.user}),27(sudo),108(soc)`,
          stderr: '',
        };

      case 'uname':
        return {
          exitCode: 0,
          stdout: args.includes('-a')
            ? `Linux ${host.hostname} 6.8.12-hardened #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`
            : 'Linux',
          stderr: '',
        };

      case 'date':
        return { exitCode: 0, stdout: 'Sat Nov 14 02:14:38 EST 2026', stderr: '' };

      case 'clear':
        this.hooks.onClear?.();
        return { exitCode: 0, stdout: '', stderr: '' };

      case 'echo':
        return { exitCode: 0, stdout: args.join(' '), stderr: '' };

      case 'printf': {
        const fmt = (args[0] ?? '').replace(/\\n/g, '\n').replace(/\\t/g, '\t');
        let idx = 1;
        const out = fmt.replace(/%[sd]/g, () => args[idx++] ?? '');
        return { exitCode: 0, stdout: out, stderr: '' };
      }

      case 'env':
        return {
          exitCode: 0,
          stdout: Object.entries(this.network.env)
            .map(([k, v]) => `${k}=${v}`)
            .join('\n'),
          stderr: '',
        };

      case 'export': {
        for (const a of args) {
          const eq = a.indexOf('=');
          if (eq > 0) {
            this.network.env[a.slice(0, eq)] = a.slice(eq + 1);
          }
        }
        return { exitCode: 0, stdout: '', stderr: '' };
      }

      case 'history':
        return {
          exitCode: 0,
          stdout: this.history
            .map((h, idx) => `${String(idx + 1).padStart(4)}  ${h}`)
            .join('\n'),
          stderr: '',
        };

      case 'cd': {
        const target = args[0] ?? '~';
        const abs = vfs.normalizePath(target, cwd);
        const node = vfs.resolve(abs, '/');
        if (!node) return { exitCode: 1, stdout: '', stderr: `cd: no such file or directory: ${target}` };
        if (node.type !== 'dir') return { exitCode: 1, stdout: '', stderr: `cd: not a directory: ${target}` };
        frame.cwd = abs;
        return { exitCode: 0, stdout: '', stderr: '' };
      }

      case 'ls': {
        let showAll = false;
        let longFmt = false;
        let recursive = false;
        const paths: string[] = [];
        for (const a of args) {
          if (a.startsWith('-')) {
            if (a.includes('a')) showAll = true;
            if (a.includes('l')) longFmt = true;
            if (a.includes('R')) recursive = true;
          } else {
            paths.push(a);
          }
        }
        const target = paths[0] ?? cwd;
        if (recursive) {
          const files = vfs.listAllFilePaths(vfs.normalizePath(target, cwd), showAll);
          return { exitCode: 0, stdout: files.join('\n'), stderr: '' };
        }
        const listed = vfs.listDir(target, cwd, showAll);
        if (!listed.ok) return { exitCode: 1, stdout: '', stderr: `ls: ${listed.error}` };
        if (longFmt) {
          const rows = listed.entries.map((e) => {
            const typeCh = e.type === 'dir' ? 'd' : '-';
            const size = e.type === 'dir' ? 4096 : (e.content?.length ?? 0);
            const ro = e.readOnly ? ' [RO]' : '';
            return `${typeCh}${e.perms}  ${e.owner.padEnd(8)} ${String(size).padStart(6)} ${e.mtime}  ${e.name}${e.type === 'dir' ? '/' : ''}${ro}`;
          });
          return { exitCode: 0, stdout: rows.join('\n'), stderr: '' };
        }
        return {
          exitCode: 0,
          stdout: listed.entries.map((e) => (e.type === 'dir' ? e.name + '/' : e.name)).join('  '),
          stderr: '',
        };
      }

      case 'tree': {
        const target = args[0] ?? cwd;
        const abs = vfs.normalizePath(target, cwd);
        const node = vfs.resolve(abs, '/');
        if (!node) return { exitCode: 1, stdout: '', stderr: `tree: ${target}: No such directory` };
        const out: string[] = [vfs.displayPath(abs)];
        const walk = (n: VfsNode, prefix: string) => {
          const kids = Array.from(n.children?.values() ?? []).sort((a, b) => a.name.localeCompare(b.name));
          kids.forEach((ch, idx) => {
            const last = idx === kids.length - 1;
            out.push(`${prefix}${last ? '└── ' : '├── '}${ch.name}${ch.type === 'dir' ? '/' : ''}`);
            if (ch.type === 'dir') walk(ch, prefix + (last ? '    ' : '│   '));
          });
        };
        walk(node, '');
        return { exitCode: 0, stdout: out.join('\n'), stderr: '' };
      }

      case 'cat': {
        if (args.length === 0) {
          return { exitCode: 0, stdout: stdin ?? '', stderr: '' };
        }
        const parts: string[] = [];
        for (const p of args) {
          const r = readEvidence(p, cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `cat: ${r.error}` };
          parts.push(r.content);
        }
        return { exitCode: 0, stdout: parts.join('\n'), stderr: '' };
      }

      case 'head':
      case 'tail': {
        let n = 10;
        const files: string[] = [];
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '-n' && args[i + 1]) {
            n = Math.max(1, parseInt(args[++i], 10) || 10);
          } else if (/^-\d+$/.test(args[i])) {
            n = Math.max(1, parseInt(args[i].slice(1), 10) || 10);
          } else {
            files.push(args[i]);
          }
        }
        let text = stdin ?? '';
        if (files.length > 0) {
          const r = readEvidence(files[0], cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `${cmd}: ${r.error}` };
          text = r.content;
        }
        const lines = text.split('\n');
        const sliced = cmd === 'head' ? lines.slice(0, n) : lines.slice(-n);
        return { exitCode: 0, stdout: sliced.join('\n'), stderr: '' };
      }

      case 'find': {
        let base = '.';
        let namePat: string | null = null;
        let typeFilter: 'f' | 'd' | null = null;
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '-name' && args[i + 1]) namePat = args[++i];
          else if (args[i] === '-type' && args[i + 1]) typeFilter = args[++i] as 'f' | 'd';
          else if (!args[i].startsWith('-')) base = args[i];
        }
        const absBase = vfs.normalizePath(base, cwd);
        const startNode = vfs.resolve(absBase, '/');
        if (!startNode) return { exitCode: 1, stdout: '', stderr: `find: '${base}': No such file or directory` };
        const rx = namePat ? globToRegex(namePat) : null;
        const out: string[] = [];
        const walk = (n: VfsNode, p: string) => {
          const nameOk = !rx || rx.test(n.name);
          const typeOk = !typeFilter || (typeFilter === 'f' ? n.type === 'file' : n.type === 'dir');
          if (nameOk && typeOk) out.push(p);
          if (n.type === 'dir' && n.children) {
            for (const ch of n.children.values()) {
              walk(ch, p === '/' ? '/' + ch.name : p + '/' + ch.name);
            }
          }
        };
        walk(startNode, absBase);
        return { exitCode: 0, stdout: out.sort().join('\n'), stderr: '' };
      }

      case 'stat': {
        if (!args[0]) return { exitCode: 1, stdout: '', stderr: 'stat: missing operand' };
        const abs = vfs.normalizePath(args[0], cwd);
        const n = vfs.resolve(abs, '/');
        if (!n) return { exitCode: 1, stdout: '', stderr: `stat: cannot stat '${args[0]}': No such file or directory` };
        const size = n.type === 'file' ? (n.content?.length ?? 0) : 4096;
        const inode = Math.abs(sha256(host.hostname + abs).slice(0, 6).split('').reduce((a, c) => a * 16 + parseInt(c, 16), 0));
        return {
          exitCode: 0,
          stdout: [
            `  File: ${abs}`,
            `  Size: ${size}\t\tType: ${n.type}\tInode: ${inode}`,
            `Access: (${n.perms})\tOwner: ${n.owner}\tReadOnly: ${Boolean(n.readOnly)}`,
            `Modify: ${n.mtime}`,
          ].join('\n'),
          stderr: '',
        };
      }

      case 'touch': {
        for (const p of args) {
          const existing = vfs.readFile(p, cwd);
          if (!existing.ok) {
            const w = vfs.writeFile(p, '', { cwd });
            if (!w.ok) return { exitCode: 1, stdout: '', stderr: w.error };
          }
        }
        return { exitCode: 0, stdout: '', stderr: '' };
      }

      case 'mkdir': {
        const dirs = args.filter((a) => !a.startsWith('-'));
        if (dirs.length === 0) return { exitCode: 1, stdout: '', stderr: 'mkdir: missing operand' };
        for (const d of dirs) {
          const made = vfs.mkdirp(vfs.normalizePath(d, cwd), frame.user);
          if (!made) {
            return { exitCode: 1, stdout: '', stderr: `mkdir: cannot create directory '${d}': Not a directory` };
          }
        }
        return { exitCode: 0, stdout: '', stderr: '' };
      }

      case 'rm': {
        const recursive = args.some((a) => a.startsWith('-') && (a.includes('r') || a.includes('R')));
        const force = args.some((a) => a.startsWith('-') && a.includes('f'));
        const targets = args.filter((a) => !a.startsWith('-'));
        for (const t of targets) {
          const r = vfs.remove(t, cwd, recursive);
          if (!r.ok && !force) return { exitCode: 1, stdout: '', stderr: `rm: ${r.error}` };
        }
        return { exitCode: 0, stdout: '', stderr: '' };
      }

      case 'shred': {
        const targets = args.filter((a) => !a.startsWith('-'));
        if (targets.length === 0) return { exitCode: 1, stdout: '', stderr: 'shred: missing file operand' };
        const msgs: string[] = [];
        for (const t of targets) {
          const r = vfs.remove(t, cwd, false);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `shred: ${r.error}` };
          msgs.push(`shred: ${t}: 3-pass zeroed and unlinked`);
        }
        return { exitCode: 0, stdout: msgs.join('\n'), stderr: '' };
      }

      case 'cp':
      case 'mv': {
        const paths = args.filter((a) => !a.startsWith('-'));
        if (paths.length < 2) return { exitCode: 1, stdout: '', stderr: `${cmd}: missing destination operand` };
        const src = vfs.readFile(paths[0], cwd);
        if (!src.ok) return { exitCode: 1, stdout: '', stderr: `${cmd}: ${src.error}` };
        let dstAbs = vfs.normalizePath(paths[1], cwd);
        const dstNode = vfs.resolve(dstAbs, '/');
        if (dstNode && dstNode.type === 'dir') {
          dstAbs = (dstAbs === '/' ? '' : dstAbs) + '/' + src.node.name;
        }
        const w = vfs.writeFile(dstAbs, src.content, { cwd: '/' });
        if (!w.ok) return { exitCode: 1, stdout: '', stderr: `${cmd}: ${w.error}` };
        if (cmd === 'mv') vfs.remove(paths[0], cwd, false);
        return { exitCode: 0, stdout: '', stderr: '' };
      }

      case 'chmod': {
        if (args.length < 2) return { exitCode: 1, stdout: '', stderr: 'chmod: usage: chmod <mode> <file>' };
        const n = vfs.resolve(args[1], cwd);
        if (!n) return { exitCode: 1, stdout: '', stderr: `chmod: cannot access '${args[1]}'` };
        if (args[0] === '+x' || args[0] === '755') n.perms = 'rwxr-xr-x';
        else if (args[0] === '600') n.perms = 'rw-------';
        else if (args[0] === '644') n.perms = 'rw-r--r--';
        return { exitCode: 0, stdout: '', stderr: '' };
      }

      case 'edit':
      case 'open': {
        if (!args[0]) return { exitCode: 1, stdout: '', stderr: `${cmd}: specify a file path` };
        const abs = vfs.normalizePath(args[0], cwd);
        const exists = vfs.resolve(abs, '/');
        if (!exists) {
          const w = vfs.writeFile(abs, '', { cwd: '/' });
          if (!w.ok) return { exitCode: 1, stdout: '', stderr: w.error };
        }
        this.hooks.onOpenEditor?.(host.hostname, abs);
        return {
          exitCode: 0,
          stdout: `Opened ${host.hostname}:${vfs.displayPath(abs)} in Editor pane.`,
          stderr: '',
        };
      }

      case 'grep': {
        let ignoreCase = false;
        let recursive = false;
        let lineNums = false;
        let invert = false;
        let countOnly = false;
        let onlyMatching = false;
        const posArgs: string[] = [];
        for (const a of args) {
          if (a.startsWith('-') && a.length > 1) {
            if (a.includes('i')) ignoreCase = true;
            if (a.includes('r') || a.includes('R')) recursive = true;
            if (a.includes('n')) lineNums = true;
            if (a.includes('v')) invert = true;
            if (a.includes('c')) countOnly = true;
            if (a.includes('o')) onlyMatching = true;
          } else {
            posArgs.push(a);
          }
        }
        const pattern = posArgs[0];
        if (!pattern) return { exitCode: 2, stdout: '', stderr: 'grep: missing pattern' };
        let rx: RegExp;
        try {
          rx = new RegExp(pattern, ignoreCase ? 'i' : '');
        } catch (e) {
          return { exitCode: 2, stdout: '', stderr: `grep: invalid regex: ${String(e)}` };
        }

        const targets = posArgs.slice(1);
        const sources: { label: string | null; text: string }[] = [];
        if (targets.length === 0) {
          sources.push({ label: null, text: stdin ?? '' });
        } else {
          for (const t of targets) {
            const abs = vfs.normalizePath(t, cwd);
            const node = vfs.resolve(abs, '/');
            if (!node) return { exitCode: 2, stdout: '', stderr: `grep: ${t}: No such file or directory` };
            if (node.type === 'dir') {
              if (!recursive) return { exitCode: 2, stdout: '', stderr: `grep: ${t}: Is a directory (use -r)` };
              for (const fp of vfs.listAllFilePaths(abs, true)) {
                const rf = readEvidence(fp, '/');
                if (rf.ok) sources.push({ label: fp, text: rf.content });
              }
            } else {
              this.network.flags[`read:${host.hostname}:${abs}`] = true;
              sources.push({ label: targets.length > 1 || recursive ? abs : null, text: node.content ?? '' });
            }
          }
        }

        const matched: string[] = [];
        let totalHits = 0;
        for (const src of sources) {
          const lines = src.text.split('\n');
          let fileHits = 0;
          lines.forEach((line, i) => {
            const hit = rx.test(line);
            const keep = invert ? !hit : hit;
            if (!keep) return;
            fileHits++;
            totalHits++;
            if (countOnly) return;
            const prefix = `${src.label ? src.label + ':' : ''}${lineNums ? String(i + 1) + ':' : ''}`;
            if (onlyMatching && !invert) {
              const m = line.match(rx);
              if (m) matched.push(prefix + m[0]);
            } else {
              matched.push(prefix + line);
            }
          });
          if (countOnly && (sources.length === 1 || fileHits > 0)) {
            matched.push(`${src.label ? src.label + ':' : ''}${fileHits}`);
          }
        }
        return { exitCode: totalHits > 0 ? 0 : 1, stdout: matched.join('\n'), stderr: '' };
      }

      case 'awk': {
        let sep: string | RegExp = /\s+/;
        const pos: string[] = [];
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '-F' && args[i + 1]) sep = args[++i];
          else if (args[i].startsWith('-F')) sep = args[i].slice(2);
          else pos.push(args[i]);
        }
        const prog = pos[0] ?? '{print $0}';
        let input = stdin ?? '';
        if (pos[1]) {
          const r = readEvidence(pos[1], cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `awk: ${r.error}` };
          input = r.content;
        }
        const out = evalAwk(prog, input, sep);
        return { exitCode: 0, stdout: out, stderr: '' };
      }

      case 'sed': {
        let inPlace = false;
        const pos: string[] = [];
        for (const a of args) {
          if (a === '-i') inPlace = true;
          else if (a !== '-e') pos.push(a);
        }
        const expr = pos[0];
        if (!expr) return { exitCode: 1, stdout: '', stderr: 'sed: missing expression' };

        const runSed = (text: string): { ok: true; out: string } | { ok: false; err: string } => {
          // Support /pattern/d deletion
          const delMatch = expr.match(/^\/(.+)\/d$/);
          if (delMatch) {
            const rx = new RegExp(delMatch[1]);
            return {
              ok: true,
              out: text
                .split('\n')
                .filter((l) => !rx.test(l))
                .join('\n'),
            };
          }
          // Support s/pat/rep/[g][i]
          const delim = expr[1];
          if (expr[0] === 's' && delim) {
            const parts = expr.slice(2).split(delim);
            if (parts.length >= 2) {
              const pat = parts[0];
              const rep = parts[1];
              const flags = parts[2] ?? '';
              const rx = new RegExp(pat, flags);
              return {
                ok: true,
                out: text
                  .split('\n')
                  .map((l) => l.replace(rx, rep))
                  .join('\n'),
              };
            }
          }
          return { ok: false, err: `sed: unsupported expression '${expr}'` };
        };

        if (pos[1]) {
          const r = readEvidence(pos[1], cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `sed: ${r.error}` };
          const res = runSed(r.content);
          if (!res.ok) return { exitCode: 1, stdout: '', stderr: res.err };
          if (inPlace) {
            const w = vfs.writeFile(pos[1], res.out, { cwd });
            if (!w.ok) return { exitCode: 1, stdout: '', stderr: `sed: ${w.error}` };
            return { exitCode: 0, stdout: '', stderr: '' };
          }
          return { exitCode: 0, stdout: res.out, stderr: '' };
        }
        const res = runSed(stdin ?? '');
        if (!res.ok) return { exitCode: 1, stdout: '', stderr: res.err };
        return { exitCode: 0, stdout: res.out, stderr: '' };
      }

      case 'cut': {
        let delim = '\t';
        let fieldSpec = '';
        let charSpec = '';
        const files: string[] = [];
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '-d' && args[i + 1]) delim = args[++i];
          else if (args[i].startsWith('-d')) delim = args[i].slice(2);
          else if (args[i] === '-f' && args[i + 1]) fieldSpec = args[++i];
          else if (args[i].startsWith('-f')) fieldSpec = args[i].slice(2);
          else if (args[i] === '-c' && args[i + 1]) charSpec = args[++i];
          else files.push(args[i]);
        }
        let text = stdin ?? '';
        if (files[0]) {
          const r = readEvidence(files[0], cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `cut: ${r.error}` };
          text = r.content;
        }
        const lines = text.split('\n');
        const out = lines.map((line) => {
          if (charSpec) {
            const [s, e] = charSpec.split('-').map((x) => parseInt(x, 10));
            return line.slice((s || 1) - 1, e || undefined);
          }
          if (fieldSpec) {
            const cols = line.split(delim);
            const idxs = fieldSpec.split(',').map((x) => parseInt(x, 10) - 1);
            return idxs.map((ix) => cols[ix] ?? '').join(delim);
          }
          return line;
        });
        return { exitCode: 0, stdout: out.join('\n'), stderr: '' };
      }

      case 'sort': {
        let numeric = false;
        let reverse = false;
        let unique = false;
        let keyIdx = 0;
        const files: string[] = [];
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === '-k' && args[i + 1]) {
            keyIdx = Math.max(0, (parseInt(args[++i], 10) || 1) - 1);
          } else if (a.startsWith('-')) {
            if (a.includes('n')) numeric = true;
            if (a.includes('r')) reverse = true;
            if (a.includes('u')) unique = true;
          } else {
            files.push(a);
          }
        }
        let text = stdin ?? '';
        if (files[0]) {
          const r = readEvidence(files[0], cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `sort: ${r.error}` };
          text = r.content;
        }
        let lines = text.split('\n').filter((l, ix, arr) => !(ix === arr.length - 1 && l === ''));
        lines.sort((a, b) => {
          const ka = keyIdx > 0 ? (a.trim().split(/\s+/)[keyIdx] ?? '') : a.trim();
          const kb = keyIdx > 0 ? (b.trim().split(/\s+/)[keyIdx] ?? '') : b.trim();
          const cmp = numeric
            ? (parseFloat(ka) || 0) - (parseFloat(kb) || 0)
            : ka.localeCompare(kb);
          return reverse ? -cmp : cmp;
        });
        if (unique) lines = Array.from(new Set(lines));
        return { exitCode: 0, stdout: lines.join('\n'), stderr: '' };
      }

      case 'uniq': {
        const count = args.includes('-c');
        const dupesOnly = args.includes('-d');
        const file = args.find((a) => !a.startsWith('-'));
        let text = stdin ?? '';
        if (file) {
          const r = readEvidence(file, cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `uniq: ${r.error}` };
          text = r.content;
        }
        const lines = text.split('\n').filter((l) => l.length > 0);
        const groups: { line: string; n: number }[] = [];
        for (const l of lines) {
          const last = groups[groups.length - 1];
          if (last && last.line === l) last.n++;
          else groups.push({ line: l, n: 1 });
        }
        const out = groups
          .filter((g) => !dupesOnly || g.n > 1)
          .map((g) => (count ? `${String(g.n).padStart(7)} ${g.line}` : g.line));
        return { exitCode: 0, stdout: out.join('\n'), stderr: '' };
      }

      case 'wc': {
        const onlyL = args.includes('-l');
        const onlyW = args.includes('-w');
        const onlyC = args.includes('-c');
        const file = args.find((a) => !a.startsWith('-'));
        let text = stdin ?? '';
        if (file) {
          const r = readEvidence(file, cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `wc: ${r.error}` };
          text = r.content;
        }
        const lineCount = text.length === 0 ? 0 : text.split('\n').filter((l, ix, a) => !(ix === a.length - 1 && l === '')).length;
        const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
        const byteCount = text.length;
        if (onlyL) return { exitCode: 0, stdout: String(lineCount), stderr: '' };
        if (onlyW) return { exitCode: 0, stdout: String(wordCount), stderr: '' };
        if (onlyC) return { exitCode: 0, stdout: String(byteCount), stderr: '' };
        return { exitCode: 0, stdout: `${lineCount} ${wordCount} ${byteCount}${file ? ' ' + file : ''}`, stderr: '' };
      }

      case 'tr': {
        const del = args.includes('-d');
        const pos = args.filter((a) => !a.startsWith('-'));
        let text = stdin ?? '';
        if (del && pos[0]) {
          const chars = new Set(pos[0].replace(/\\n/g, '\n').split(''));
          text = text.split('').filter((c) => !chars.has(c)).join('');
        } else if (pos[0] && pos[1]) {
          const from = pos[0];
          const to = pos[1];
          text = text
            .split('')
            .map((c) => {
              const ix = from.indexOf(c);
              return ix >= 0 ? (to[Math.min(ix, to.length - 1)] ?? c) : c;
            })
            .join('');
        }
        return { exitCode: 0, stdout: text, stderr: '' };
      }

      case 'xargs': {
        const tokens = (stdin ?? '').trim().split(/\s+/).filter(Boolean);
        const subCmd = args[0] ?? 'echo';
        const subArgs = [...args.slice(1), ...tokens];
        return this.runCommand(subCmd, subArgs, null);
      }

      case 'jq': {
        const rawOut = args.includes('-r');
        const pos = args.filter((a) => !a.startsWith('-'));
        const filter = pos[0] ?? '.';
        let text = stdin ?? '';
        if (pos[1]) {
          const r = readEvidence(pos[1], cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `jq: ${r.error}` };
          text = r.content;
        }
        try {
          const docs = parseJsonOrJsonl(text);
          const outputs: string[] = [];
          for (const d of docs) {
            const vals = evalJq(filter, d);
            for (const v of vals) {
              if (rawOut && typeof v === 'string') outputs.push(v);
              else outputs.push(JSON.stringify(v, null, 2));
            }
          }
          return { exitCode: 0, stdout: outputs.join('\n'), stderr: '' };
        } catch (e) {
          return { exitCode: 5, stdout: '', stderr: `jq: parse error: ${e instanceof Error ? e.message : String(e)}` };
        }
      }

      case 'base64': {
        const decode = args.includes('-d') || args.includes('--decode');
        const file = args.find((a) => !a.startsWith('-'));
        let text = stdin ?? '';
        if (file) {
          const r = readEvidence(file, cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `base64: ${r.error}` };
          text = r.content;
        }
        try {
          return {
            exitCode: 0,
            stdout: decode ? base64Decode(text.trim()) : base64Encode(text),
            stderr: '',
          };
        } catch {
          return { exitCode: 1, stdout: '', stderr: 'base64: invalid base64 input' };
        }
      }

      case 'xxd': {
        const file = args.find((a) => !a.startsWith('-'));
        let text = stdin ?? '';
        if (file) {
          const r = readEvidence(file, cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `xxd: ${r.error}` };
          text = r.content;
        }
        const bytes = new TextEncoder().encode(text);
        const lines: string[] = [];
        for (let off = 0; off < Math.min(bytes.length, 512); off += 16) {
          const chunk = bytes.slice(off, off + 16);
          const hex = Array.from(chunk)
            .map((b) => b.toString(16).padStart(2, '0'))
            .join(' ')
            .padEnd(47, ' ');
          const ascii = Array.from(chunk)
            .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
            .join('');
          lines.push(`${off.toString(16).padStart(8, '0')}: ${hex}  ${ascii}`);
        }
        return { exitCode: 0, stdout: lines.join('\n'), stderr: '' };
      }

      case 'strings': {
        const file = args.find((a) => !a.startsWith('-'));
        let text = stdin ?? '';
        if (file) {
          const r = readEvidence(file, cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `strings: ${r.error}` };
          text = r.content;
        }
        const matches = text.match(/[\x20-\x7e]{4,}/g) ?? [];
        return { exitCode: 0, stdout: matches.join('\n'), stderr: '' };
      }

      case 'sha256sum': {
        const file = args.find((a) => !a.startsWith('-'));
        if (file) {
          const r = readEvidence(file, cwd);
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `sha256sum: ${r.error}` };
          return { exitCode: 0, stdout: `${sha256(r.content)}  ${file}`, stderr: '' };
        }
        return { exitCode: 0, stdout: `${sha256(stdin ?? '')}  -`, stderr: '' };
      }

      case 'git':
        {
          const r = runGitCommand(args, cwd, host.gitRepos);
          if (r.exitCode === 0 && ['show', 'log', 'diff'].includes(args[0] ?? ''))
            this.network.flags[`git:${host.hostname}`] = true;
          return r;
        }

      case 'scan':
      case 'nmap': {
        const aggressive = args.includes('-A');
        const target = args.find((a) => !a.startsWith('-'));
        return { exitCode: 0, stdout: this.network.scan(target, aggressive), stderr: '' };
      }

      case 'ssh': {
        let passArg: string | undefined;
        let keyFile: string | undefined;
        let targetSpec = '';
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '--pass' && args[i + 1]) passArg = args[++i];
          else if (args[i] === '-i' && args[i + 1]) keyFile = args[++i];
          else if (args[i] === '-p' && args[i + 1]) i++;
          else if (!args[i].startsWith('-')) targetSpec = args[i];
        }
        if (!targetSpec) {
          return { exitCode: 1, stdout: '', stderr: 'usage: ssh [-i keyfile] [--pass password] user@host' };
        }
        const [userPart, hostPart] = targetSpec.includes('@')
          ? targetSpec.split('@')
          : [frame.user, targetSpec];
        const dst = this.network.findHost(hostPart);
        if (!dst) {
          return { exitCode: 255, stdout: '', stderr: `ssh: Could not resolve hostname ${hostPart}` };
        }
        if (dst.locked) {
          return { exitCode: 255, stdout: '', stderr: `ssh: connect to host ${dst.hostname} port 22: Connection refused (route locked)` };
        }
        if (dst.user !== userPart && userPart !== 'root') {
          this.network.onTraceDelta?.(5, `Failed SSH auth (${userPart}@${dst.hostname})`);
          return { exitCode: 255, stdout: '', stderr: `Permission denied (publickey,password) for ${userPart}@${dst.hostname}. Expected user '${dst.user}'.` };
        }
        if (dst.password && passArg !== undefined && passArg !== dst.password) {
          this.network.onTraceDelta?.(5, `Invalid SSH password for ${dst.hostname}`);
          return { exitCode: 255, stdout: '', stderr: `Permission denied, please try again (${dst.hostname}).` };
        }
        if (dst.sshKeyRequired && keyFile) {
          const kf = vfs.readFile(keyFile, cwd);
          if (!kf.ok || !kf.content.includes(dst.sshKeyRequired)) {
            this.network.onTraceDelta?.(5, `Invalid SSH key on ${dst.hostname}`);
            return { exitCode: 255, stdout: '', stderr: `ssh: identity file ${keyFile} rejected by ${dst.hostname}` };
          }
        }
        dst.discovered = true;
        dst.compromised = true;
        this.network.sshStack.push({ host: dst.hostname, user: dst.user, cwd: dst.vfs.homeDir });
        this.network.env.USER = dst.user;
        this.network.env.HOST = dst.hostname;
        this.network.env.HOME = dst.vfs.homeDir;
        this.hooks.onHostChanged?.(dst.hostname);
        this.network.onEvent?.('ssh', { host: dst.hostname, user: dst.user });
        const motdLines = buildHostMotdBanner(dst);
        return {
          exitCode: 0,
          stdout: `Authenticated to ${dst.hostname} (${dst.ip}) as ${dst.user}.\nType 'exit' to return to ${host.hostname}.`,
          stderr: '',
          richLines: [
            ...motdLines,
            { text: `Authenticated to ${dst.hostname} (${dst.ip}) as ${dst.user}.`, tone: 'green', bold: true },
            { text: `Type 'exit' to disconnect and return to ${host.hostname}.`, tone: 'muted' },
          ],
        };
      }

      case 'exit': {
        if (this.network.sshStack.length <= 1) {
          return { exitCode: 0, stdout: 'Already on localhost workstation.', stderr: '' };
        }
        const popped = this.network.sshStack.pop()!;
        const top = this.network.currentFrame;
        const curHost = this.network.currentHost;
        this.network.env.USER = top.user;
        this.network.env.HOST = top.host;
        this.network.env.HOME = curHost.vfs.homeDir;
        this.hooks.onHostChanged?.(top.host);
        return { exitCode: 0, stdout: `Connection to ${popped.host} closed.`, stderr: '' };
      }

      case 'scp': {
        const pos = args.filter((a) => !a.startsWith('-'));
        if (pos.length < 2) return { exitCode: 1, stdout: '', stderr: 'usage: scp [host:]src [host:]dst' };
        const parseSpec = (spec: string) => {
          const colon = spec.indexOf(':');
          if (colon > 0) {
            const hPart = spec.slice(0, colon);
            const hostName = hPart.includes('@') ? hPart.split('@')[1] : hPart;
            return { host: this.network.findHost(hostName), path: spec.slice(colon + 1) };
          }
          return { host, path: spec };
        };
        const s = parseSpec(pos[0]);
        const d = parseSpec(pos[1]);
        if (!s.host) return { exitCode: 1, stdout: '', stderr: `scp: unknown source host in '${pos[0]}'` };
        if (!d.host) return { exitCode: 1, stdout: '', stderr: `scp: unknown destination host in '${pos[1]}'` };
        const read = s.host.vfs.readFile(s.path, s.host === host ? cwd : s.host.vfs.homeDir);
        if (!read.ok) return { exitCode: 1, stdout: '', stderr: `scp: ${read.error}` };
        let dstPath = d.host.vfs.normalizePath(d.path, d.host === host ? cwd : d.host.vfs.homeDir);
        const dstNode = d.host.vfs.resolve(dstPath, '/');
        if (dstNode && dstNode.type === 'dir') {
          dstPath = (dstPath === '/' ? '' : dstPath) + '/' + read.node.name;
        }
        const w = d.host.vfs.writeFile(dstPath, read.content, { cwd: '/' });
        if (!w.ok) return { exitCode: 1, stdout: '', stderr: `scp: ${w.error}` };
        const sourcePath = s.host.vfs.normalizePath(s.path, s.host === host ? cwd : s.host.vfs.homeDir);
        this.network.flags[`read:${s.host.hostname}:${sourcePath}`] = true;
        this.network.onEvent?.('scp', { src: pos[0], dst: dstPath });
        return {
          exitCode: 0,
          stdout: `${read.node.name}   100%   ${read.content.length}B   ${s.host.hostname} -> ${d.host.hostname}:${dstPath}`,
          stderr: '',
        };
      }

      case 'curl': {
        let method = 'GET';
        let includeHeaders = false;
        const headers: Record<string, string> = {};
        let bodyRaw: string | undefined;
        let url = '';
        for (let i = 0; i < args.length; i++) {
          const a = args[i];
          if (a === '-X' && args[i + 1]) method = args[++i];
          else if (a === '-H' && args[i + 1]) {
            const h = args[++i];
            const colon = h.indexOf(':');
            if (colon > 0) headers[h.slice(0, colon).trim()] = h.slice(colon + 1).trim();
          } else if ((a === '-d' || a === '--data') && args[i + 1]) {
            bodyRaw = args[++i];
            if (method === 'GET') method = 'POST';
          } else if (a === '-i') {
            includeHeaders = true;
          } else if (a === '-s' || a === '-S') {
            // silent flag accepted
          } else if (!a.startsWith('-')) {
            url = a;
          }
        }
        if (!url) return { exitCode: 2, stdout: '', stderr: 'curl: missing URL' };
        let bodyParsed: unknown = bodyRaw;
        if (bodyRaw) {
          try {
            bodyParsed = JSON.parse(bodyRaw);
          } catch {
            bodyParsed = bodyRaw;
          }
        }
        const res = await this.network.httpRequest({ url, method, headers, body: bodyParsed });
        let out = res.body;
        if (includeHeaders) {
          const hdrLines = [
            `HTTP/1.1 ${res.status}`,
            ...Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`),
            '',
            res.body,
          ];
          out = hdrLines.join('\n');
        }
        return { exitCode: res.status >= 400 ? 22 : 0, stdout: out, stderr: '' };
      }

      case 'ps': {
        this.network.flags[`ps:${host.hostname}`] = true;
        const rows = [
          'USER       PID %CPU %MEM COMMAND',
          ...host.processes.map(
            (p) =>
              `${p.user.padEnd(10)} ${String(p.pid).padStart(3)}  ${p.cpu.padStart(4)}  ${p.mem.padStart(4)} ${p.command}`,
          ),
        ];
        return { exitCode: 0, stdout: rows.join('\n'), stderr: '' };
      }

      case 'kill': {
        const pidStr = args.find((a) => !a.startsWith('-'));
        const pid = pidStr ? parseInt(pidStr, 10) : NaN;
        if (Number.isNaN(pid)) return { exitCode: 1, stdout: '', stderr: 'usage: kill [-9] <pid>' };
        const ix = host.processes.findIndex((p) => p.pid === pid);
        if (ix === -1) return { exitCode: 1, stdout: '', stderr: `kill: (${pid}) - No such process` };
        const [killed] = host.processes.splice(ix, 1);
        this.network.onEvent?.('kill', { host: host.hostname, pid, command: killed.command });
        return { exitCode: 0, stdout: `Terminated PID ${pid} (${killed.command})`, stderr: '' };
      }

      case 'netstat':
      case 'ss': {
        const rows = [
          'Proto  Local Address           State       Service',
          ...host.ports.map(
            (p) =>
              `${p.proto.padEnd(6)} ${(`${host.ip}:${p.port}`).padEnd(23)} LISTEN      ${p.service}`,
          ),
        ];
        return { exitCode: 0, stdout: rows.join('\n'), stderr: '' };
      }

      case 'crontab': {
        if (host.crontab.length === 0) {
          return { exitCode: 0, stdout: `no crontab for ${frame.user}`, stderr: '' };
        }
        this.network.flags[`schedule:${host.hostname}`] = true;
        return { exitCode: 0, stdout: host.crontab.join('\n'), stderr: '' };
      }

      case 'bash':
      case 'sh': {
        if (!args[0]) return { exitCode: 1, stdout: '', stderr: 'usage: bash <script.sh>' };
        const r = vfs.readFile(args[0], cwd);
        if (!r.ok) return { exitCode: 1, stdout: '', stderr: `bash: ${r.error}` };
        const exec = await this.executeScript(r.content);
        this.network.onEvent?.('bash_script', { file: vfs.normalizePath(args[0], cwd) });
        return { exitCode: exec.exitCode, stdout: exec.stdout, stderr: '', richLines: exec.lines };
      }

      case 'ts-check': {
        if (!args[0]) return { exitCode: 1, stdout: '', stderr: 'usage: ts-check <file.ts>' };
        const abs = vfs.normalizePath(args[0], cwd);
        const r = vfs.readFile(abs, '/');
        if (!r.ok) return { exitCode: 1, stdout: '', stderr: `ts-check: ${r.error}` };
        let diags;
        try {
          diags = await sharedTsEngine.checkAsync(abs, r.content);
        } catch (error) {
          return { exitCode: 1, stdout: '', stderr: `ts-check: compiler unavailable: ${error instanceof Error ? error.message : String(error)}` };
        }
        if (diags.length === 0) {
          return {
            exitCode: 0,
            stdout: `✓ ${vfs.displayPath(abs)}: 0 TypeScript errors`,
            stderr: '',
            richLines: [{ text: `✓ ${vfs.displayPath(abs)}: 0 TypeScript errors`, tone: 'green', bold: true }],
          };
        }
        const rich: ShellOutputLine[] = diags.map((d) => ({
          text: `TS${d.code} Ln ${d.line}:${d.col} — ${d.message}`,
          tone: 'red',
        }));
        return {
          exitCode: 1,
          stdout: rich.map((l) => l.text).join('\n'),
          stderr: '',
          richLines: rich,
        };
      }

      case 'ts-run': {
        const verify = args.includes('--verify') || args.includes('--test');
        const target = args.find((a) => !a.startsWith('-'));
        if (!target) return { exitCode: 1, stdout: '', stderr: 'usage: ts-run <file.ts> [--verify]' };
        const abs = vfs.normalizePath(target, cwd);
        if (!this.hooks.onRunTs) {
          return { exitCode: 1, stdout: '', stderr: 'ts-run: TypeScript runtime not wired' };
        }
        const res = await this.hooks.onRunTs(abs, verify);
        return {
          exitCode: res.ok ? 0 : 1,
          stdout: res.lines.map((l) => l.text).join('\n'),
          stderr: '',
          richLines: res.lines,
        };
      }

      case 'sieve': {
        const sub = args[0] ?? 'status';
        if (sub === 'status') {
          if (!this.packetBus.sieve.isActive()) {
            return { exitCode: 0, stdout: 'SIEVE: idle (no ruleset loaded)', stderr: '' };
          }
          const lines = [
            `SIEVE ACTIVE: ${this.packetBus.sieve.sourcePath}`,
            ...Array.from(this.packetBus.sieve.hitCounts.entries()).map(
              ([name, hits]) => `  rule ${name}: ${hits} hits`,
            ),
          ];
          return {
            exitCode: 0,
            stdout: lines.join('\n'),
            stderr: '',
            richLines: lines.map((text, idx) => ({ text, tone: idx === 0 ? 'green' : 'cyan', bold: idx === 0 })),
          };
        }
        if (sub === 'stop') {
          this.packetBus.sieve.stop();
          return { exitCode: 0, stdout: 'SIEVE: ruleset unloaded.', stderr: '' };
        }
        if ((sub === 'check' || sub === 'load') && args[1]) {
          const abs = vfs.normalizePath(args[1], cwd);
          const r = vfs.readFile(abs, '/');
          if (!r.ok) return { exitCode: 1, stdout: '', stderr: `sieve: ${r.error}` };
          if (sub === 'check') {
            const p = parseSieve(r.content);
            if (p.ok) {
              return {
                exitCode: 0,
                stdout: `✓ SIEVE syntax OK (${p.program?.rules.length ?? 0} rules)`,
                stderr: '',
                richLines: [{ text: `✓ SIEVE syntax OK (${p.program?.rules.length ?? 0} rules)`, tone: 'green', bold: true }],
              };
            }
            const rich: ShellOutputLine[] = p.diagnostics.map((d) => ({
              text: `${d.code} Ln ${d.line}:${d.col} — ${d.message}`,
              tone: 'red',
            }));
            return { exitCode: 1, stdout: rich.map((l) => l.text).join('\n'), stderr: '', richLines: rich };
          }
          const loaded = this.packetBus.sieve.load(r.content, vfs.displayPath(abs));
          if (!loaded.ok) {
            const rich: ShellOutputLine[] = loaded.diagnostics.map((d) => ({
              text: `${d.code} Ln ${d.line}:${d.col} — ${d.message}`,
              tone: 'red',
            }));
            return { exitCode: 1, stdout: rich.map((l) => l.text).join('\n'), stderr: '', richLines: rich };
          }
          this.network.onEvent?.('sieve_load', { path: abs, rules: loaded.ruleCount });
          return {
            exitCode: 0,
            stdout: `✓ SIEVE loaded ${loaded.ruleCount} rule(s) from ${vfs.displayPath(abs)}`,
            stderr: '',
            richLines: [
              { text: `✓ SIEVE loaded ${loaded.ruleCount} rule(s) from ${vfs.displayPath(abs)}`, tone: 'green', bold: true },
              { text: 'Monitor live hits & trace delta in the PACKETS pane.', tone: 'muted' },
            ],
          };
        }
        return { exitCode: 1, stdout: '', stderr: 'usage: sieve <check|load|status|stop> [file.sieve]' };
      }

      case 'mission':
      case 'objectives': {
        const lines = this.hooks.onMissionInfo?.() ?? [{ text: 'No active mission.', tone: 'muted' }];
        return { exitCode: 0, stdout: lines.map((l) => l.text).join('\n'), stderr: '', richLines: lines };
      }

      case 'hint': {
        const lines = this.hooks.onRevealHint?.() ?? [{ text: 'No hints available.', tone: 'muted' }];
        return { exitCode: 0, stdout: lines.map((l) => l.text).join('\n'), stderr: '', richLines: lines };
      }

      case 'help':
      case 'man': {
        const topic = args[0];
        if (topic) {
          return { exitCode: 0, stdout: getManPage(topic), stderr: '' };
        }
        return {
          exitCode: 0,
          stdout: [
            'DAEMON://ZERO BASH SHELL — CORE COMMANDS',
            '  Files:   ls, cd, pwd, cat, head, tail, tree, find, stat, touch, mkdir, rm, cp, mv, shred, edit',
            '  Text:    grep, awk, sed, cut, sort, uniq, wc, tr, jq, base64, xxd, strings, sha256sum, echo',
            '  Net/Ops: scan [-sS|-A], ssh, exit, scp, curl, ps, kill, netstat, crontab, git, bash',
            '  Tools:   ts-check <file.ts>, ts-run <file.ts> [--verify], sieve <check|load|status|stop>',
            '  Mission: mission, hint, clear, man <cmd>  |  Shortcuts: Ctrl+K Palette · F1 Hint · Ctrl+Enter Run TS',
          ].join('\n'),
          stderr: '',
        };
      }

      default:
        return {
          exitCode: 127,
          stdout: '',
          stderr: `bash: ${cmd}: command not found (type 'help' for available commands)`,
        };
    }
  }
}

function evalAwk(prog: string, input: string, sep: string | RegExp): string {
  const trimmed = prog.trim();
  let pattern: RegExp | null = null;
  let body = trimmed;
  const patMatch = trimmed.match(/^\/([^/]+)\/\s*\{([\s\S]*)\}$/);
  if (patMatch) {
    pattern = new RegExp(patMatch[1]);
    body = patMatch[2].trim();
  } else if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    body = trimmed.slice(1, -1).trim();
  }

  const printMatch = body.match(/^print\s*(.*)$/);
  const exprList = printMatch ? printMatch[1].trim() : '$0';
  const lines = input.split('\n');
  const out: string[] = [];

  lines.forEach((line, idx) => {
    if (idx === lines.length - 1 && line === '') return;
    if (pattern && !pattern.test(line)) return;
    const fields =
      typeof sep === 'string'
        ? line.split(sep)
        : line.trim().length > 0
          ? line.trim().split(sep)
          : [];

    if (!exprList || exprList === '$0') {
      out.push(line);
      return;
    }

    const parts = exprList.split(',').map((p) => p.trim());
    const rendered = parts.map((p) => {
      if (p === '$0') return line;
      if (p === 'NR') return String(idx + 1);
      if (p === 'NF') return String(fields.length);
      if (p === '$NF') return fields[fields.length - 1] ?? '';
      const m = p.match(/^\$(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        return n === 0 ? line : (fields[n - 1] ?? '');
      }
      if ((p.startsWith('"') && p.endsWith('"')) || (p.startsWith("'") && p.endsWith("'"))) {
        return p.slice(1, -1);
      }
      return p;
    });
    out.push(rendered.join(' '));
  });

  return out.join('\n');
}

function evalJq(filter: string, data: unknown): unknown[] {
  const stages = filter.split('|').map((s) => s.trim()).filter(Boolean);
  let current: unknown[] = [data];

  for (const stage of stages) {
    const next: unknown[] = [];
    for (const item of current) {
      if (stage === '.') {
        next.push(item);
      } else if (stage === '.[]') {
        if (Array.isArray(item)) next.push(...item);
        else if (item && typeof item === 'object') next.push(...Object.values(item as Record<string, unknown>));
      } else if (stage === 'length') {
        if (Array.isArray(item) || typeof item === 'string') next.push(item.length);
        else if (item && typeof item === 'object') next.push(Object.keys(item as Record<string, unknown>).length);
        else next.push(0);
      } else if (stage === 'keys') {
        if (item && typeof item === 'object') next.push(Object.keys(item as Record<string, unknown>).sort());
      } else if (stage.startsWith('select(') && stage.endsWith(')')) {
        const cond = stage.slice(7, -1).trim();
        if (evalJqCondition(cond, item)) next.push(item);
      } else if (stage.startsWith('map(') && stage.endsWith(')')) {
        const inner = stage.slice(4, -1).trim();
        if (Array.isArray(item)) {
          next.push(item.flatMap((el) => evalJq(inner, el)));
        }
      } else if (stage.startsWith('.')) {
        next.push(...evalJqPath(stage, item));
      } else {
        next.push(item);
      }
    }
    current = next;
  }
  return current;
}

function evalJqPath(pathExpr: string, item: unknown): unknown[] {
  const segments = pathExpr
    .slice(1)
    .split('.')
    .filter(Boolean);
  let cur: unknown[] = [item];
  for (const seg of segments) {
    const expandArr = seg.endsWith('[]');
    const key = expandArr ? seg.slice(0, -2) : seg;
    const next: unknown[] = [];
    for (const v of cur) {
      let val: unknown = v;
      if (key) {
        const idxMatch = key.match(/^(.+?)\[(\d+)\]$/);
        if (idxMatch && val && typeof val === 'object') {
          const arr = (val as Record<string, unknown>)[idxMatch[1]];
          val = Array.isArray(arr) ? arr[parseInt(idxMatch[2], 10)] : null;
        } else if (val && typeof val === 'object') {
          val = (val as Record<string, unknown>)[key] ?? null;
        } else {
          val = null;
        }
      }
      if (expandArr && Array.isArray(val)) next.push(...val);
      else next.push(val);
    }
    cur = next;
  }
  return cur;
}

function evalJqCondition(cond: string, item: unknown): boolean {
  const m = cond.match(/^(\.[A-Za-z0-9_.-]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
  if (!m) return Boolean(evalJqPath(cond, item)[0]);
  const lhs = evalJqPath(m[1], item)[0];
  const op = m[2];
  let rhsRaw = m[3].trim();
  let rhs: unknown = rhsRaw;
  if ((rhsRaw.startsWith('"') && rhsRaw.endsWith('"')) || (rhsRaw.startsWith("'") && rhsRaw.endsWith("'"))) {
    rhs = rhsRaw.slice(1, -1);
  } else if (rhsRaw === 'true') rhs = true;
  else if (rhsRaw === 'false') rhs = false;
  else if (!Number.isNaN(Number(rhsRaw))) rhs = Number(rhsRaw);

  switch (op) {
    case '==': return lhs === rhs;
    case '!=': return lhs !== rhs;
    case '>': return Number(lhs) > Number(rhs);
    case '>=': return Number(lhs) >= Number(rhs);
    case '<': return Number(lhs) < Number(rhs);
    case '<=': return Number(lhs) <= Number(rhs);
    default: return false;
  }
}

function getManPage(topic: string): string {
  const pages: Record<string, string> = {
    grep: 'grep [-i|-r|-n|-v|-c|-o] <pattern> [file...] — Search lines matching regex pattern.',
    awk: "awk [-F delim] '[pattern]{print $1, $NF}' [file] — Field-oriented stream extraction.",
    sed: "sed [-i] 's/pattern/replacement/g' [file]  OR  sed -i '/pattern/d' file — Stream editor.",
    jq: "jq [-r] '.field | select(.x == \"val\")' [file] — Query JSON / JSONL documents.",
    ssh: 'ssh [-i keyfile] [--pass pw] user@host — Connect to remote host. Type exit to return.',
    scp: 'scp [host:]src [host:]dst — Transfer files between hosts.',
    curl: 'curl [-X METHOD] [-H "K: V"] [-d body] [-i] http://host:port/path — Query simulated API.',
    scan: 'scan [-sS | -A] [host] — Discover hosts and ports (-sS stealth +2% trace, -A noisy +12%).',
    sieve: 'sieve <check|load|status|stop> [file.sieve] — Compile and attach SIEVE packet rules.',
    'ts-run': 'ts-run <file.ts> [--verify] — Type-check, compile, and run TypeScript in mission sandbox.',
    git: 'git <status|log [--oneline|-p|-n N]|show <hash>|diff|branch> — Inspect repository history.',
  };
  return pages[topic] ?? `No detailed manual entry for '${topic}'. Try 'help' for command list.`;
}
