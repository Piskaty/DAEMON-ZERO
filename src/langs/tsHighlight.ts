import { FG } from '../tui/palette';
import { highlightSieveLine, type HighlightSpan } from './sieveHighlight';

const TS_KEYWORDS = new Set([
  'import', 'export', 'from', 'as', 'type', 'interface', 'enum', 'const', 'let', 'var',
  'function', 'return', 'if', 'else', 'for', 'of', 'in', 'while', 'do', 'switch', 'case',
  'default', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'new', 'async',
  'await', 'class', 'extends', 'implements', 'public', 'private', 'protected', 'readonly',
  'typeof', 'keyof', 'is', 'true', 'false', 'null', 'undefined', 'void',
]);

const TS_TYPES = new Set([
  'string', 'number', 'boolean', 'unknown', 'any', 'never', 'object', 'Promise',
  'Record', 'Array', 'ReadonlyArray', 'Map', 'Set', 'Uint8Array', 'Partial', 'Pick',
  'Omit', 'Readonly', 'AlertEvent', 'CriticalAlert', 'NoiseAlert', 'AuditRecord',
  'ShardPiece', 'HoneypotSignal', 'PolicyRequest', 'PolicyDecision', 'PacketFrame',
  'DaemonTableOp', 'CitizenLeakRecord', 'SanitizedLeakRecord',
]);

const BASH_KEYWORDS = new Set([
  'if', 'then', 'else', 'fi', 'for', 'in', 'do', 'done', 'export', 'echo', 'grep', 'awk',
  'sed', 'jq', 'ssh', 'scp', 'curl', 'scan', 'cat', 'find', 'shred', 'sieve', 'ts-run',
  'ts-check', 'git', 'rm', 'cp', 'mv', 'chmod', 'ps', 'kill', 'head', 'tail', 'sort', 'uniq', 'wc',
]);

export function highlightTsLine(line: string): HighlightSpan[] {
  const spans: HighlightSpan[] = [];
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Single-line comment
    if (ch === '/' && line[i + 1] === '/') {
      spans.push({ start: i, end: line.length, fg: FG.MUTED });
      break;
    }

    // Block comment inline
    if (ch === '/' && line[i + 1] === '*') {
      const end = line.indexOf('*/', i + 2);
      const stop = end === -1 ? line.length : end + 2;
      spans.push({ start: i, end: stop, fg: FG.MUTED });
      i = stop;
      continue;
    }

    // Strings / template literals
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch;
      const start = i++;
      while (i < line.length && line[i] !== q) {
        if (line[i] === '\\') i++;
        i++;
      }
      if (i < line.length) i++;
      spans.push({ start, end: i, fg: FG.GREEN });
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < line.length && /[0-9a-fA-FxX._]/.test(line[i])) i++;
      spans.push({ start, end: i, fg: FG.YELLOW });
      continue;
    }

    // Identifiers
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i;
      while (i < line.length && /[A-Za-z0-9_$]/.test(line[i])) i++;
      const word = line.slice(start, i);
      if (TS_KEYWORDS.has(word)) {
        spans.push({ start, end: i, fg: FG.MAGENTA, bold: true });
      } else if (TS_TYPES.has(word) || /^[A-Z][A-Za-z0-9_]*$/.test(word)) {
        spans.push({ start, end: i, fg: FG.CYAN });
      } else if (line[i] === '(') {
        spans.push({ start, end: i, fg: FG.ACCENT_ALT });
      } else {
        spans.push({ start, end: i, fg: FG.BODY });
      }
      continue;
    }

    i++;
  }

  return spans;
}

export function highlightBashLine(line: string): HighlightSpan[] {
  const spans: HighlightSpan[] = [];
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '#') {
      spans.push({ start: i, end: line.length, fg: FG.MUTED });
      break;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      const start = i++;
      while (i < line.length && line[i] !== q) i++;
      if (i < line.length) i++;
      spans.push({ start, end: i, fg: FG.GREEN });
      continue;
    }
    if (ch === '$') {
      const start = i++;
      while (i < line.length && /[A-Za-z0-9_{}?]/.test(line[i])) i++;
      spans.push({ start, end: i, fg: FG.YELLOW });
      continue;
    }
    if (/[A-Za-z_-]/.test(ch)) {
      const start = i;
      while (i < line.length && /[A-Za-z0-9_-]/.test(line[i])) i++;
      const word = line.slice(start, i);
      if (word.startsWith('-')) {
        spans.push({ start, end: i, fg: FG.CYAN });
      } else if (BASH_KEYWORDS.has(word)) {
        spans.push({ start, end: i, fg: FG.ACCENT, bold: true });
      } else {
        spans.push({ start, end: i, fg: FG.BODY });
      }
      continue;
    }
    i++;
  }
  return spans;
}

export function highlightJsonLine(line: string): HighlightSpan[] {
  const spans: HighlightSpan[] = [];
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '"') {
      const start = i++;
      while (i < line.length && line[i] !== '"') {
        if (line[i] === '\\') i++;
        i++;
      }
      if (i < line.length) i++;
      const rest = line.slice(i).trimStart();
      const isKey = rest.startsWith(':');
      spans.push({ start, end: i, fg: isKey ? FG.CYAN : FG.GREEN });
      continue;
    }
    if (/[0-9-]/.test(ch)) {
      const start = i++;
      while (i < line.length && /[0-9.eE+-]/.test(line[i])) i++;
      spans.push({ start, end: i, fg: FG.YELLOW });
      continue;
    }
    if (line.startsWith('true', i) || line.startsWith('false', i) || line.startsWith('null', i)) {
      const len = line.startsWith('false', i) ? 5 : 4;
      spans.push({ start: i, end: i + len, fg: FG.MAGENTA });
      i += len;
      continue;
    }
    i++;
  }
  return spans;
}

export function highlightCodeLine(filePath: string, line: string): HighlightSpan[] {
  if (filePath.endsWith('.ts') || filePath.endsWith('.js')) return highlightTsLine(line);
  if (filePath.endsWith('.sieve')) return highlightSieveLine(line);
  if (filePath.endsWith('.sh')) return highlightBashLine(line);
  if (filePath.endsWith('.json') || filePath.endsWith('.jsonl')) return highlightJsonLine(line);
  return [];
}
