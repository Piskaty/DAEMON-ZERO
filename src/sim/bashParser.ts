export interface SimpleCommand {
  readonly envAssigns: readonly { key: string; value: string }[];
  readonly args: readonly string[];
  readonly redirect?: {
    readonly mode: '>' | '>>';
    readonly target: string;
  };
}

export interface Pipeline {
  readonly commands: readonly SimpleCommand[];
}

export interface CommandListItem {
  readonly op: 'start' | '&&' | '||' | ';';
  readonly pipeline: Pipeline;
}

interface Token {
  type: 'word' | 'op';
  value: string;
  quoted: boolean;
}

export function expandVariables(
  raw: string,
  env: Record<string, string>,
  lastExitCode: number,
): string {
  return raw.replace(/\$\{([A-Za-z_?][A-Za-z0-9_]*)\}|\$([A-Za-z_?][A-Za-z0-9_]*)/g, (_m, a, b) => {
    const name = (a ?? b) as string;
    if (name === '?') return String(lastExitCode);
    return env[name] ?? '';
  });
}

export function tokenizeBash(
  input: string,
  env: Record<string, string>,
  lastExitCode: number,
): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let current = '';
  let hasWord = false;
  let quoted = false;

  const flush = () => {
    if (hasWord) {
      tokens.push({ type: 'word', value: current, quoted });
      current = '';
      hasWord = false;
      quoted = false;
    }
  };

  while (i < input.length) {
    const ch = input[i];

    // Comment outside quotes
    if (ch === '#' && !hasWord) {
      break;
    }

    if (ch === ' ' || ch === '\t' || ch === '\r') {
      flush();
      i++;
      continue;
    }

    // Two-char operators
    const two = input.slice(i, i + 2);
    if (two === '&&' || two === '||' || two === '>>') {
      flush();
      tokens.push({ type: 'op', value: two, quoted: false });
      i += 2;
      continue;
    }

    // Single-char operators
    if (ch === '|' || ch === '>' || ch === ';') {
      flush();
      tokens.push({ type: 'op', value: ch, quoted: false });
      i++;
      continue;
    }

    // Single quote: literal
    if (ch === "'") {
      hasWord = true;
      quoted = true;
      i++;
      while (i < input.length && input[i] !== "'") {
        current += input[i];
        i++;
      }
      if (i < input.length) i++;
      continue;
    }

    // Double quote: expand vars & escapes
    if (ch === '"') {
      hasWord = true;
      quoted = true;
      i++;
      let buf = '';
      while (i < input.length && input[i] !== '"') {
        if (input[i] === '\\' && i + 1 < input.length) {
          const nxt = input[i + 1];
          if (nxt === 'n') buf += '\n';
          else if (nxt === 't') buf += '\t';
          else buf += nxt;
          i += 2;
        } else {
          buf += input[i];
          i++;
        }
      }
      if (i < input.length) i++;
      current += expandVariables(buf, env, lastExitCode);
      continue;
    }

    // Backslash escape outside quotes
    if (ch === '\\' && i + 1 < input.length) {
      hasWord = true;
      current += input[i + 1];
      i += 2;
      continue;
    }

    // Unquoted variable expansion
    if (ch === '$') {
      hasWord = true;
      const slice = input.slice(i);
      const match = slice.match(/^\$\{([A-Za-z_?][A-Za-z0-9_]*)\}|^\$([A-Za-z_?][A-Za-z0-9_]*)/);
      if (match) {
        const name = match[1] ?? match[2];
        current += name === '?' ? String(lastExitCode) : (env[name] ?? '');
        i += match[0].length;
        continue;
      }
    }

    hasWord = true;
    current += ch;
    i++;
  }

  flush();
  return tokens;
}

export function parseBashLine(
  line: string,
  env: Record<string, string>,
  lastExitCode: number,
): CommandListItem[] {
  const tokens = tokenizeBash(line, env, lastExitCode);
  if (tokens.length === 0) return [];

  const list: CommandListItem[] = [];
  let nextOp: 'start' | '&&' | '||' | ';' = 'start';
  let pipelineCmds: SimpleCommand[] = [];

  let envAssigns: { key: string; value: string }[] = [];
  let args: string[] = [];
  let redirect: { mode: '>' | '>>'; target: string } | undefined;

  const finishCmd = () => {
    if (args.length > 0 || envAssigns.length > 0) {
      pipelineCmds.push({ envAssigns, args, redirect });
    }
    envAssigns = [];
    args = [];
    redirect = undefined;
  };

  const finishPipeline = () => {
    finishCmd();
    if (pipelineCmds.length > 0) {
      list.push({ op: nextOp, pipeline: { commands: pipelineCmds } });
      pipelineCmds = [];
    }
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'op') {
      if (tok.value === '|') {
        finishCmd();
      } else if (tok.value === '>' || tok.value === '>>') {
        const targetTok = tokens[i + 1];
        if (targetTok && targetTok.type === 'word') {
          redirect = { mode: tok.value, target: targetTok.value };
          i++;
        }
      } else if (tok.value === '&&' || tok.value === '||' || tok.value === ';') {
        finishPipeline();
        nextOp = tok.value;
      }
      continue;
    }

    if (args.length === 0 && !tok.quoted && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tok.value)) {
      const eq = tok.value.indexOf('=');
      envAssigns.push({ key: tok.value.slice(0, eq), value: tok.value.slice(eq + 1) });
    } else {
      args.push(tok.value);
    }
  }

  finishPipeline();
  return list;
}
