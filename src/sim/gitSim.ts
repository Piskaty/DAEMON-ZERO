export interface GitCommit {
  readonly hash: string;
  readonly author: string;
  readonly date: string;
  readonly message: string;
  readonly diff: string;
  readonly files: readonly string[];
}

export interface GitRepoSeed {
  readonly repoPath: string; // e.g. '/srv/admin-portal' or '/home/kvale/ops'
  readonly branch: string;
  readonly commits: readonly GitCommit[];
  readonly dirtyFiles?: readonly string[];
  readonly workingDiff?: string;
}

export function runGitCommand(
  args: readonly string[],
  cwd: string,
  repos: readonly GitRepoSeed[],
): { exitCode: number; stdout: string; stderr: string } {
  // Find repo containing cwd
  const repo = repos.find(
    (r) => cwd === r.repoPath || cwd.startsWith(r.repoPath + '/'),
  );
  if (!repo) {
    return {
      exitCode: 128,
      stdout: '',
      stderr: 'fatal: not a git repository (or any of the parent directories): .git',
    };
  }

  const sub = args[0] ?? 'status';

  if (sub === 'branch') {
    return {
      exitCode: 0,
      stdout: `* ${repo.branch}\n  main`,
      stderr: '',
    };
  }

  if (sub === 'status') {
    const dirty = repo.dirtyFiles ?? [];
    const lines = [
      `On branch ${repo.branch}`,
      dirty.length === 0
        ? 'nothing to commit, working tree clean'
        : 'Changes not staged for commit:\n' +
          dirty.map((f) => `  modified:   ${f}`).join('\n'),
    ];
    return { exitCode: 0, stdout: lines.join('\n'), stderr: '' };
  }

  if (sub === 'log') {
    const oneline = args.includes('--oneline');
    const showPatch = args.includes('-p') || args.includes('--patch');
    let limit = repo.commits.length;
    const nIdx = args.indexOf('-n');
    if (nIdx !== -1 && args[nIdx + 1]) {
      limit = Math.max(1, parseInt(args[nIdx + 1], 10) || limit);
    }

    const slice = repo.commits.slice(0, limit);
    if (oneline && !showPatch) {
      return {
        exitCode: 0,
        stdout: slice.map((c) => `${c.hash.slice(0, 7)} ${c.message}`).join('\n'),
        stderr: '',
      };
    }

    const out = slice
      .map((c) => {
        const header = [
          `commit ${c.hash}`,
          `Author: ${c.author}`,
          `Date:   ${c.date}`,
          '',
          `    ${c.message}`,
        ].join('\n');
        return showPatch ? `${header}\n\n${c.diff}` : header;
      })
      .join('\n\n');

    return { exitCode: 0, stdout: out, stderr: '' };
  }

  if (sub === 'show') {
    const ref = args[1] ?? repo.commits[0]?.hash ?? '';
    const found =
      ref === 'HEAD'
        ? repo.commits[0]
        : repo.commits.find((c) => c.hash.startsWith(ref));
    if (!found) {
      return {
        exitCode: 128,
        stdout: '',
        stderr: `fatal: bad object ${ref}`,
      };
    }
    const out = [
      `commit ${found.hash}`,
      `Author: ${found.author}`,
      `Date:   ${found.date}`,
      '',
      `    ${found.message}`,
      '',
      found.diff,
    ].join('\n');
    return { exitCode: 0, stdout: out, stderr: '' };
  }

  if (sub === 'diff') {
    return {
      exitCode: 0,
      stdout: repo.workingDiff ?? repo.commits[0]?.diff ?? '',
      stderr: '',
    };
  }

  return {
    exitCode: 1,
    stdout: '',
    stderr: `git: '${sub}' is not a supported git command. Try: status, log, show, diff, branch`,
  };
}
