export interface VfsNode {
  name: string;
  type: 'file' | 'dir';
  perms: string;
  owner: string;
  mtime: string;
  readOnly?: boolean;
  content?: string;
  children?: Map<string, VfsNode>;
}

export interface VfsFileSeed {
  content: string;
  perms?: string;
  owner?: string;
  mtime?: string;
  readOnly?: boolean;
}

export class VirtualFileSystem {
  readonly root: VfsNode;
  readonly homeDir: string;
  readonly defaultOwner: string;

  constructor(homeDir = '/home/kvale', defaultOwner = 'kvale') {
    this.homeDir = homeDir;
    this.defaultOwner = defaultOwner;
    this.root = {
      name: '',
      type: 'dir',
      perms: 'rwxr-xr-x',
      owner: 'root',
      mtime: '2026-11-14 02:00',
      children: new Map(),
    };
    this.mkdirp(homeDir, defaultOwner);
  }

  normalizePath(rawPath: string, cwd: string): string {
    let p = rawPath.trim();
    if (!p || p === '~') return this.homeDir;
    if (p.startsWith('~/')) p = this.homeDir + p.slice(1);
    if (!p.startsWith('/')) {
      p = (cwd.endsWith('/') ? cwd : cwd + '/') + p;
    }
    const parts = p.split('/');
    const stack: string[] = [];
    for (const seg of parts) {
      if (!seg || seg === '.') continue;
      if (seg === '..') {
        stack.pop();
      } else {
        stack.push(seg);
      }
    }
    return '/' + stack.join('/');
  }

  displayPath(absPath: string): string {
    if (absPath === this.homeDir) return '~';
    if (absPath.startsWith(this.homeDir + '/')) {
      return '~' + absPath.slice(this.homeDir.length);
    }
    return absPath;
  }

  resolve(rawPath: string, cwd = '/'): VfsNode | null {
    const abs = this.normalizePath(rawPath, cwd);
    if (abs === '/') return this.root;
    const parts = abs.slice(1).split('/');
    let cur: VfsNode = this.root;
    for (const seg of parts) {
      if (cur.type !== 'dir' || !cur.children) return null;
      const next = cur.children.get(seg);
      if (!next) return null;
      cur = next;
    }
    return cur;
  }

  mkdirp(rawPath: string, owner = this.defaultOwner, mtime = '2026-11-14 02:14'): VfsNode | null {
    const abs = this.normalizePath(rawPath, '/');
    if (abs === '/') return this.root;
    const parts = abs.slice(1).split('/');
    let cur = this.root;
    for (const seg of parts) {
      if (!cur.children) cur.children = new Map();
      const next = cur.children.get(seg);
      if (next && next.type !== 'dir') return null;
      if (!next) {
        const created: VfsNode = {
          name: seg,
          type: 'dir',
          perms: 'rwxr-xr-x',
          owner,
          mtime,
          children: new Map(),
        };
        cur.children.set(seg, created);
        cur = created;
      } else {
        cur = next;
      }
    }
    return cur;
  }

  writeFile(
    rawPath: string,
    content: string,
    opts?: {
      cwd?: string;
      owner?: string;
      perms?: string;
      mtime?: string;
      readOnly?: boolean;
      force?: boolean;
    },
  ): { ok: true; absPath: string } | { ok: false; error: string } {
    // Parent directories are created on demand (unlike a real filesystem) so
    // campaign seeds and editor saves can target deep paths directly.
    const abs = this.normalizePath(rawPath, opts?.cwd ?? '/');
    const slash = abs.lastIndexOf('/');
    const dirPath = slash <= 0 ? '/' : abs.slice(0, slash);
    const fileName = abs.slice(slash + 1);
    if (!fileName) return { ok: false, error: `Invalid file path: ${rawPath}` };

    const dir = this.mkdirp(dirPath, opts?.owner ?? this.defaultOwner);
    if (!dir) {
      return { ok: false, error: `Not a directory: ${dirPath}` };
    }
    if (dir.type !== 'dir' || !dir.children) {
      return { ok: false, error: `Not a directory: ${dirPath}` };
    }

    const existing = dir.children.get(fileName);
    if (existing) {
      if (existing.type === 'dir') {
        return { ok: false, error: `Is a directory: ${rawPath}` };
      }
      if (existing.readOnly && !opts?.force) {
        return { ok: false, error: `Permission denied (read-only): ${abs}` };
      }
      existing.content = content;
      if (opts?.mtime) existing.mtime = opts.mtime;
      if (opts?.perms) existing.perms = opts.perms;
      if (opts?.readOnly !== undefined) existing.readOnly = opts.readOnly;
      return { ok: true, absPath: abs };
    }

    dir.children.set(fileName, {
      name: fileName,
      type: 'file',
      perms: opts?.perms ?? 'rw-r--r--',
      owner: opts?.owner ?? this.defaultOwner,
      mtime: opts?.mtime ?? '2026-11-14 02:14',
      readOnly: opts?.readOnly ?? false,
      content,
    });
    return { ok: true, absPath: abs };
  }

  readFile(rawPath: string, cwd = '/'): { ok: true; content: string; node: VfsNode } | { ok: false; error: string } {
    const abs = this.normalizePath(rawPath, cwd);
    const node = this.resolve(abs, '/');
    if (!node) return { ok: false, error: `No such file or directory: ${rawPath}` };
    if (node.type === 'dir') return { ok: false, error: `Is a directory: ${rawPath}` };
    return { ok: true, content: node.content ?? '', node };
  }

  remove(
    rawPath: string,
    cwd = '/',
    recursive = false,
  ): { ok: true } | { ok: false; error: string } {
    const abs = this.normalizePath(rawPath, cwd);
    if (abs === '/') return { ok: false, error: 'Refusing to remove root /' };
    const slash = abs.lastIndexOf('/');
    const dirPath = slash <= 0 ? '/' : abs.slice(0, slash);
    const name = abs.slice(slash + 1);
    const parent = this.resolve(dirPath, '/');
    if (!parent || parent.type !== 'dir' || !parent.children) {
      return { ok: false, error: `No such file or directory: ${rawPath}` };
    }
    const target = parent.children.get(name);
    if (!target) return { ok: false, error: `No such file or directory: ${rawPath}` };
    if (target.readOnly) return { ok: false, error: `Permission denied: ${rawPath}` };
    if (target.type === 'dir' && !recursive && target.children && target.children.size > 0) {
      return { ok: false, error: `Cannot remove directory '${rawPath}': Directory not empty (use -r)` };
    }
    parent.children.delete(name);
    return { ok: true };
  }

  listDir(rawPath: string, cwd = '/', includeHidden = false): { ok: true; entries: VfsNode[]; absPath: string } | { ok: false; error: string } {
    const abs = this.normalizePath(rawPath, cwd);
    const node = this.resolve(abs, '/');
    if (!node) return { ok: false, error: `No such file or directory: ${rawPath}` };
    if (node.type === 'file') {
      return { ok: true, entries: [node], absPath: abs };
    }
    const items = Array.from(node.children?.values() ?? [])
      .filter((n) => includeHidden || !n.name.startsWith('.'))
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
    return { ok: true, entries: items, absPath: abs };
  }

  listAllFilePaths(basePath = '/', includeHidden = true): string[] {
    const start = this.normalizePath(basePath, '/');
    const node = this.resolve(start, '/');
    if (!node) return [];
    const results: string[] = [];
    const walk = (n: VfsNode, curPath: string) => {
      if (n.type === 'file') {
        results.push(curPath);
        return;
      }
      const children = Array.from(n.children?.values() ?? []).sort((a, b) =>
        a.name.localeCompare(b.name),
      );
      for (const ch of children) {
        if (!includeHidden && ch.name.startsWith('.')) continue;
        const nextPath = curPath === '/' ? '/' + ch.name : curPath + '/' + ch.name;
        walk(ch, nextPath);
      }
    };
    walk(node, start);
    return results;
  }

  expandGlob(pattern: string, cwd: string): string[] {
    if (!pattern.includes('*') && !pattern.includes('?')) return [pattern];
    const absPattern = this.normalizePath(pattern, cwd);
    const slash = absPattern.lastIndexOf('/');
    const dirPath = slash <= 0 ? '/' : absPattern.slice(0, slash);
    const filePat = absPattern.slice(slash + 1);
    const dir = this.resolve(dirPath, '/');
    if (!dir || dir.type !== 'dir' || !dir.children) return [pattern];

    const regex = globToRegex(filePat);
    const matches: string[] = [];
    for (const [name] of dir.children) {
      if (name.startsWith('.') && !filePat.startsWith('.')) continue;
      if (regex.test(name)) {
        matches.push(dirPath === '/' ? '/' + name : dirPath + '/' + name);
      }
    }
    return matches.length > 0 ? matches.sort() : [pattern];
  }

  seedFiles(files: Record<string, string | VfsFileSeed>): void {
    for (const [path, entry] of Object.entries(files)) {
      if (typeof entry === 'string') {
        this.writeFile(path, entry, { force: true });
      } else {
        this.writeFile(path, entry.content, {
          perms: entry.perms,
          owner: entry.owner,
          mtime: entry.mtime,
          readOnly: entry.readOnly,
          force: true,
        });
      }
    }
  }
}

export function globToRegex(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const pattern = escaped.replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp('^' + pattern + '$');
}
