import {
  lexSieve,
  type SieveDiagnostic,
  type SieveToken,
} from './sieveLexer';

export type SieveLiteral = string | number | boolean;

export type SieveExpr =
  | { kind: 'literal'; value: SieveLiteral; line: number; col: number }
  | { kind: 'path'; parts: string[]; line: number; col: number }
  | { kind: 'call'; parts: string[]; args: SieveExpr[]; line: number; col: number }
  | { kind: 'unary'; op: 'not'; expr: SieveExpr; line: number; col: number }
  | {
      kind: 'binary';
      op: 'and' | 'or' | '==' | '!=' | '>' | '>=' | '<' | '<=' | '~=';
      left: SieveExpr;
      right: SieveExpr;
      line: number;
      col: number;
    };

export interface SieveAction {
  readonly name: string;
  readonly args: readonly SieveExpr[];
  readonly line: number;
  readonly col: number;
}

export interface SieveRule {
  readonly name: string;
  readonly proto: 'TCP' | 'UDP' | 'HTTP' | 'ICMP' | 'ANY';
  readonly port: number | '*';
  readonly targetCidr?: string;
  readonly whenClauses: readonly SieveExpr[];
  readonly actions: readonly SieveAction[];
  readonly line: number;
}

export interface SieveProgram {
  readonly defines: Readonly<Record<string, SieveLiteral>>;
  readonly rules: readonly SieveRule[];
}

export interface SieveParseResult {
  readonly ok: boolean;
  readonly program: SieveProgram | null;
  readonly diagnostics: readonly SieveDiagnostic[];
}

const VALID_PROTOS = new Set(['TCP', 'UDP', 'HTTP', 'ICMP', 'ANY']);

const ACTION_ARITY: Record<string, [number, number]> = {
  forward: [0, 0],
  drop: [0, 0],
  tag: [1, 1],
  rewrite: [2, 2],
  jitter: [1, 1],
  spoof_ack: [1, 1],
  mirror: [1, 1],
  alert: [1, 1],
};

function parseLiteralToken(tok: SieveToken): SieveLiteral {
  if (tok.kind === 'STRING' || tok.kind === 'CIDR') return tok.value;
  if (tok.kind === 'BOOL') return tok.value === 'true';
  if (tok.kind === 'HEX') return parseInt(tok.value, 16);
  const clean = tok.value.endsWith('ms') ? tok.value.slice(0, -2) : tok.value;
  return parseFloat(clean);
}

export function parseSieve(source: string): SieveParseResult {
  const { tokens, errors } = lexSieve(source);
  const diagnostics: SieveDiagnostic[] = [...errors];
  let pos = 0;

  const peek = (offset = 0): SieveToken =>
    tokens[Math.min(tokens.length - 1, pos + offset)];
  const next = (): SieveToken => {
    const t = peek();
    if (pos < tokens.length - 1) pos++;
    return t;
  };
  const err = (code: string, tok: SieveToken, message: string) => {
    diagnostics.push({
      code,
      line: tok.line,
      col: tok.col,
      length: Math.max(1, tok.value.length),
      message,
    });
  };

  const defines: Record<string, SieveLiteral> = {};
  const rules: SieveRule[] = [];

  const parsePrimary = (): SieveExpr => {
    const t = peek();
    if (
      t.kind === 'STRING' ||
      t.kind === 'NUMBER' ||
      t.kind === 'HEX' ||
      t.kind === 'CIDR' ||
      t.kind === 'BOOL'
    ) {
      next();
      return { kind: 'literal', value: parseLiteralToken(t), line: t.line, col: t.col };
    }
    if (t.kind === 'PUNCT' && t.value === '(') {
      next();
      const inner = parseOr();
      if (peek().value === ')') {
        next();
      } else {
        err('SIEVE E03', peek(), "Expected ')' after parenthesized expression");
      }
      return inner;
    }
    if (t.kind === 'IDENT') {
      const start = next();
      const parts = [start.value];
      while (peek().kind === 'PUNCT' && peek().value === '.') {
        next();
        const seg = next();
        if (seg.kind !== 'IDENT') {
          err('SIEVE E03', seg, 'Expected field name after "."');
          break;
        }
        parts.push(seg.value);
      }
      if (peek().kind === 'PUNCT' && peek().value === '(') {
        next();
        const args: SieveExpr[] = [];
        if (!(peek().kind === 'PUNCT' && peek().value === ')')) {
          while (peek().kind !== 'EOF') {
            args.push(parseOr());
            if (peek().kind === 'PUNCT' && peek().value === ',') {
              next();
            } else {
              break;
            }
          }
        }
        if (peek().kind === 'PUNCT' && peek().value === ')') {
          next();
        } else {
          err('SIEVE E03', peek(), "Expected ')' in method call");
        }
        return { kind: 'call', parts, args, line: start.line, col: start.col };
      }
      return { kind: 'path', parts, line: start.line, col: start.col };
    }
    err('SIEVE E03', t, `Unexpected token '${t.value || 'EOF'}' in expression`);
    next();
    return { kind: 'literal', value: false, line: t.line, col: t.col };
  };

  const parseCmp = (): SieveExpr => {
    const left = parsePrimary();
    const t = peek();
    if (
      t.kind === 'OP' &&
      (t.value === '==' ||
        t.value === '!=' ||
        t.value === '>' ||
        t.value === '>=' ||
        t.value === '<' ||
        t.value === '<=' ||
        t.value === '~=')
    ) {
      next();
      const right = parsePrimary();
      return {
        kind: 'binary',
        op: t.value as '==' | '!=' | '>' | '>=' | '<' | '<=' | '~=',
        left,
        right,
        line: t.line,
        col: t.col,
      };
    }
    return left;
  };

  const parseNot = (): SieveExpr => {
    if (peek().kind === 'KEYWORD' && peek().value === 'not') {
      const t = next();
      return { kind: 'unary', op: 'not', expr: parseNot(), line: t.line, col: t.col };
    }
    return parseCmp();
  };

  const parseAnd = (): SieveExpr => {
    let left = parseNot();
    while (peek().kind === 'KEYWORD' && peek().value === 'and') {
      const t = next();
      left = { kind: 'binary', op: 'and', left, right: parseNot(), line: t.line, col: t.col };
    }
    return left;
  };

  const parseOr = (): SieveExpr => {
    let left = parseAnd();
    while (peek().kind === 'KEYWORD' && peek().value === 'or') {
      const t = next();
      left = { kind: 'binary', op: 'or', left, right: parseAnd(), line: t.line, col: t.col };
    }
    return left;
  };

  while (peek().kind !== 'EOF') {
    const t = peek();
    if (t.kind === 'KEYWORD' && t.value === 'define') {
      next();
      const nameTok = next();
      if (nameTok.kind !== 'IDENT') {
        err('SIEVE E03', nameTok, 'Expected constant identifier after define');
        continue;
      }
      const eq = next();
      if (eq.kind !== 'OP' || eq.value !== '=') {
        err('SIEVE E03', eq, "Expected '=' after define identifier");
        continue;
      }
      const valTok = next();
      if (
        valTok.kind === 'STRING' ||
        valTok.kind === 'NUMBER' ||
        valTok.kind === 'HEX' ||
        valTok.kind === 'CIDR' ||
        valTok.kind === 'BOOL'
      ) {
        defines[nameTok.value] = parseLiteralToken(valTok);
      } else {
        err('SIEVE E03', valTok, 'Expected literal value in define statement');
      }
      continue;
    }

    if (t.kind === 'KEYWORD' && t.value === 'rule') {
      const ruleTok = next();
      const nameTok = next();
      if (nameTok.kind !== 'IDENT') {
        err('SIEVE E03', nameTok, 'Expected rule name after rule');
        continue;
      }
      const onTok = next();
      if (onTok.kind !== 'KEYWORD' || onTok.value !== 'on') {
        err('SIEVE E03', onTok, "Expected 'on' after rule name");
        continue;
      }
      const protoTok = next();
      const protoUp = protoTok.value.toUpperCase();
      if (!VALID_PROTOS.has(protoUp)) {
        err(
          'SIEVE E05',
          protoTok,
          `Unknown protocol '${protoTok.value}'. Expected TCP, UDP, HTTP, ICMP, or ANY`,
        );
      }
      const proto = (VALID_PROTOS.has(protoUp) ? protoUp : 'ANY') as SieveRule['proto'];

      let port: number | '*' = '*';
      if (peek().kind === 'PUNCT' && peek().value === ':') {
        next();
        const pTok = next();
        if (pTok.kind === 'PUNCT' && pTok.value === '*') {
          port = '*';
        } else if (pTok.kind === 'NUMBER') {
          port = parseInt(pTok.value, 10);
        } else {
          err('SIEVE E03', pTok, "Expected port number or '*' after ':'");
        }
      }

      let targetCidr: string | undefined;
      if (peek().kind === 'OP' && peek().value === '->') {
        next();
        const dstTok = next();
        if (dstTok.kind === 'CIDR' || dstTok.kind === 'STRING' || dstTok.kind === 'IDENT') {
          targetCidr = dstTok.value;
        } else {
          err('SIEVE E03', dstTok, "Expected CIDR or host after '->'");
        }
      }

      if (peek().kind === 'PUNCT' && peek().value === '{') {
        next();
      } else {
        err('SIEVE E03', peek(), "Expected '{' to open rule body");
      }

      const whenClauses: SieveExpr[] = [];
      const actions: SieveAction[] = [];

      while (peek().kind !== 'EOF' && !(peek().kind === 'PUNCT' && peek().value === '}')) {
        const kw = peek();
        if (kw.kind === 'KEYWORD' && kw.value === 'when') {
          next();
          whenClauses.push(parseOr());
        } else if (kw.kind === 'KEYWORD' && kw.value === 'do') {
          next();
          const actTok = next();
          if (actTok.kind !== 'IDENT') {
            err('SIEVE E04', actTok, 'Expected action name after do');
            continue;
          }
          const args: SieveExpr[] = [];
          if (peek().kind === 'PUNCT' && peek().value === '(') {
            next();
            if (!(peek().kind === 'PUNCT' && peek().value === ')')) {
              while (peek().kind !== 'EOF') {
                args.push(parseOr());
                if (peek().kind === 'PUNCT' && peek().value === ',') {
                  next();
                } else {
                  break;
                }
              }
            }
            if (peek().kind === 'PUNCT' && peek().value === ')') {
              next();
            } else {
              err('SIEVE E03', peek(), `Expected ')' after action '${actTok.value}'`);
            }
          } else {
            err('SIEVE E03', peek(), `Expected '(' after action '${actTok.value}'`);
          }

          const arity = ACTION_ARITY[actTok.value];
          if (!arity) {
            err('SIEVE E04', actTok, `Unknown action '${actTok.value}'`);
          } else if (args.length < arity[0] || args.length > arity[1]) {
            err(
              'SIEVE E06',
              actTok,
              `Action '${actTok.value}' expects ${arity[0]} argument(s), got ${args.length}`,
            );
          }

          actions.push({
            name: actTok.value,
            args,
            line: actTok.line,
            col: actTok.col,
          });
        } else {
          err('SIEVE E03', kw, `Expected 'when' or 'do' clause inside rule '${nameTok.value}', got '${kw.value}'`);
          next();
        }
      }

      if (peek().kind === 'PUNCT' && peek().value === '}') {
        next();
      } else {
        err('SIEVE E03', peek(), `Unterminated rule '${nameTok.value}' (missing '}')`);
      }

      if (actions.length === 0) {
        err('SIEVE E07', ruleTok, `Rule '${nameTok.value}' must contain at least one 'do' action`);
      }

      rules.push({
        name: nameTok.value,
        proto,
        port,
        targetCidr,
        whenClauses,
        actions,
        line: ruleTok.line,
      });
      continue;
    }

    err('SIEVE E03', t, `Unexpected top-level token '${t.value}'. Expected 'define' or 'rule'`);
    next();
  }

  return {
    ok: diagnostics.length === 0,
    program: diagnostics.length === 0 ? { defines, rules } : null,
    diagnostics,
  };
}
