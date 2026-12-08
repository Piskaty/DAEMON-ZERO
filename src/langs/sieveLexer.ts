export type SieveTokenKind =
  | 'KEYWORD'
  | 'IDENT'
  | 'STRING'
  | 'NUMBER'
  | 'HEX'
  | 'CIDR'
  | 'BOOL'
  | 'OP'
  | 'PUNCT'
  | 'EOF';

export interface SieveToken {
  readonly kind: SieveTokenKind;
  readonly value: string;
  readonly line: number;
  readonly col: number;
}

export interface SieveDiagnostic {
  readonly code: string;
  readonly line: number;
  readonly col: number;
  readonly length: number;
  readonly message: string;
}

const KEYWORDS = new Set([
  'define',
  'rule',
  'on',
  'when',
  'do',
  'and',
  'or',
  'not',
]);

export function lexSieve(source: string): {
  tokens: SieveToken[];
  errors: SieveDiagnostic[];
} {
  const tokens: SieveToken[] = [];
  const errors: SieveDiagnostic[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = () => {
    if (source[i] === '\n') {
      line++;
      col = 1;
    } else {
      col++;
    }
    i++;
  };

  while (i < source.length) {
    const ch = source[i];

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      advance();
      continue;
    }

    if (ch === '#') {
      while (i < source.length && source[i] !== '\n') advance();
      continue;
    }

    const startLine = line;
    const startCol = col;

    // Strings
    if (ch === '"' || ch === "'") {
      const quote = ch;
      advance();
      let str = '';
      let closed = false;
      while (i < source.length) {
        if (source[i] === '\\' && i + 1 < source.length) {
          advance();
          str += source[i];
          advance();
        } else if (source[i] === quote) {
          advance();
          closed = true;
          break;
        } else if (source[i] === '\n') {
          break;
        } else {
          str += source[i];
          advance();
        }
      }
      if (!closed) {
        errors.push({
          code: 'SIEVE E01',
          line: startLine,
          col: startCol,
          length: Math.max(1, str.length + 1),
          message: 'Unterminated string literal',
        });
      }
      tokens.push({ kind: 'STRING', value: str, line: startLine, col: startCol });
      continue;
    }

    // Two-character operators
    const two = source.slice(i, i + 2);
    if (two === '->' || two === '==' || two === '!=' || two === '>=' || two === '<=' || two === '~=') {
      tokens.push({ kind: 'OP', value: two, line: startLine, col: startCol });
      advance();
      advance();
      continue;
    }

    // Single-character operators
    if (ch === '=' || ch === '>' || ch === '<') {
      tokens.push({ kind: 'OP', value: ch, line: startLine, col: startCol });
      advance();
      continue;
    }

    // Punctuation
    if ('{}():.,*'.includes(ch)) {
      tokens.push({ kind: 'PUNCT', value: ch, line: startLine, col: startCol });
      advance();
      continue;
    }

    // Hex literals 0x...
    if (ch === '0' && (source[i + 1] === 'x' || source[i + 1] === 'X')) {
      let raw = '0x';
      advance();
      advance();
      while (i < source.length && /[0-9a-fA-F]/.test(source[i])) {
        raw += source[i];
        advance();
      }
      tokens.push({ kind: 'HEX', value: raw, line: startLine, col: startCol });
      continue;
    }

    // CIDR or IPv4 or Number (with optional ms suffix)
    if (/[0-9]/.test(ch)) {
      let raw = '';
      while (i < source.length && /[0-9./]/.test(source[i])) {
        raw += source[i];
        advance();
      }
      if (raw.includes('/')) {
        tokens.push({ kind: 'CIDR', value: raw, line: startLine, col: startCol });
        continue;
      }
      if (raw.split('.').length === 4) {
        tokens.push({ kind: 'CIDR', value: raw + '/32', line: startLine, col: startCol });
        continue;
      }
      if (source.slice(i, i + 2) === 'ms') {
        advance();
        advance();
        raw += 'ms';
      }
      tokens.push({ kind: 'NUMBER', value: raw, line: startLine, col: startCol });
      continue;
    }

    // Identifiers / Keywords / Booleans
    if (/[A-Za-z_]/.test(ch)) {
      let ident = '';
      while (i < source.length && /[A-Za-z0-9_-]/.test(source[i])) {
        ident += source[i];
        advance();
      }
      if (ident === 'true' || ident === 'false') {
        tokens.push({ kind: 'BOOL', value: ident, line: startLine, col: startCol });
      } else if (KEYWORDS.has(ident)) {
        tokens.push({ kind: 'KEYWORD', value: ident, line: startLine, col: startCol });
      } else {
        tokens.push({ kind: 'IDENT', value: ident, line: startLine, col: startCol });
      }
      continue;
    }

    errors.push({
      code: 'SIEVE E02',
      line: startLine,
      col: startCol,
      length: 1,
      message: `Unexpected character '${ch}'`,
    });
    advance();
  }

  tokens.push({ kind: 'EOF', value: '', line, col });
  return { tokens, errors };
}
