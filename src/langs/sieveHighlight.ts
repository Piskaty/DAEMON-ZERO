import { FG } from '../tui/palette';

export interface HighlightSpan {
  readonly start: number;
  readonly end: number;
  readonly fg: number;
  readonly bold?: boolean;
}

const KEYWORDS = new Set(['define', 'rule', 'on', 'when', 'do', 'and', 'or', 'not']);
const ACTIONS = new Set([
  'forward',
  'drop',
  'tag',
  'rewrite',
  'jitter',
  'spoof_ack',
  'mirror',
  'alert',
]);
const PROTOS = new Set(['TCP', 'UDP', 'HTTP', 'ICMP', 'ANY']);

export function highlightSieveLine(line: string): HighlightSpan[] {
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
      while (i < line.length && line[i] !== q) {
        if (line[i] === '\\') i++;
        i++;
      }
      if (i < line.length) i++;
      spans.push({ start, end: i, fg: FG.GREEN });
      continue;
    }

    if (/[0-9]/.test(ch)) {
      const start = i;
      while (i < line.length && /[0-9a-fA-FxX./ms]/.test(line[i])) i++;
      spans.push({ start, end: i, fg: FG.YELLOW });
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < line.length && /[A-Za-z0-9_-]/.test(line[i])) i++;
      const word = line.slice(start, i);
      if (KEYWORDS.has(word)) {
        spans.push({ start, end: i, fg: FG.MAGENTA, bold: true });
      } else if (ACTIONS.has(word)) {
        spans.push({ start, end: i, fg: FG.ACCENT, bold: true });
      } else if (PROTOS.has(word)) {
        spans.push({ start, end: i, fg: FG.CYAN, bold: true });
      } else if (word === 'true' || word === 'false') {
        spans.push({ start, end: i, fg: FG.YELLOW });
      } else {
        spans.push({ start, end: i, fg: FG.BODY });
      }
      continue;
    }

    if ('->=!<~'.includes(ch)) {
      const start = i++;
      if (i < line.length && '>=~'.includes(line[i])) i++;
      spans.push({ start, end: i, fg: FG.ACCENT_ALT });
      continue;
    }

    i++;
  }

  return spans;
}
