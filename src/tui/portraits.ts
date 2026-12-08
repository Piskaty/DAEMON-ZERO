import { FG } from './palette';

export interface CharacterPortrait {
  readonly id: string;
  readonly displayName: string;
  readonly roleTag: string;
  readonly accentFg: number;
  readonly secondaryFg: number;
  readonly signalBars: 1 | 2 | 3 | 4 | 5;
  readonly glitchable?: boolean;
  /** 4 rows × 8 cols of crisp Braille/block art */
  readonly art: readonly [string, string, string, string];
}

const PORTRAITS: Record<string, CharacterPortrait> = {
  maya: {
    id: 'maya',
    displayName: 'ml1n (Maya)',
    roleTag: 'VANGUARD SOC',
    accentFg: FG.CYAN,
    secondaryFg: FG.GREEN,
    signalBars: 5,
    art: [
      '  ⢀⣴⣿⣿⣦⡀  ',
      '  ⣿⠟⠉⠉⠻⣿  ',
      '  ⣿ ▀▀  ▀▀ ⣿',
      '  ⠈⢿⣦⣀⣴⡿⠁ ',
    ],
  },
  nadia: {
    id: 'nadia',
    displayName: 'v3ctor (Nadia)',
    roleTag: 'SHADOW CELL',
    accentFg: FG.MAGENTA,
    secondaryFg: FG.ACCENT,
    signalBars: 4,
    art: [
      ' ⢀⣠⣾⣿⣿⣷⣄ ',
      ' ⣾⠟ ▄▄▄▄ ⠻⣷',
      ' ⣿ ▸▀  ▀◂ ⣿',
      ' ▀⣷⣄⣉⣉⣠⣾▀ ',
    ],
  },
  elena: {
    id: 'elena',
    displayName: 'siren_soc (Elena)',
    roleTag: 'SIREN IR-OPS',
    accentFg: FG.RED,
    secondaryFg: FG.YELLOW,
    signalBars: 5,
    art: [
      '╔⣴⣾⣿⣿⣷⣦╗',
      '║⣿ ▀████▀ ⣿║',
      '╚⣿ ◈  ◈ ⣿╝',
      ' ▀⣷⣤▄▄⣤⣾▀ ',
    ],
  },
  architect: {
    id: 'architect',
    displayName: 'ARCHITECT',
    roleTag: 'DAEMON://FORK',
    accentFg: FG.ACCENT,
    secondaryFg: FG.CYAN,
    signalBars: 3,
    glitchable: true,
    art: [
      ' ◢████████◣ ',
      ' █▓▒░██░▒▓█ ',
      ' █ ▸░██░◂ █ ',
      ' ◥███▀▀███◤ ',
    ],
  },
  bounties: {
    id: 'bounties',
    displayName: '#bounties',
    roleTag: 'DARKNET BOARD',
    accentFg: FG.YELLOW,
    secondaryFg: FG.ACCENT,
    signalBars: 4,
    art: [
      ' ╭─━━━━━━─╮ ',
      ' │ ⢀⣴⠿⠿⣦⡀ │ ',
      ' │ ⠘⠿⣤⣤⠿⠃ │ ',
      ' ╰─━[₿₿]━─╯ ',
    ],
  },
  lab: {
    id: 'lab',
    displayName: 'DAEMON://LAB',
    roleTag: 'LOCAL SANDBOX',
    accentFg: FG.GREEN,
    secondaryFg: FG.CYAN,
    signalBars: 5,
    art: [
      ' ╭────────╮ ',
      ' │ ◈ 0x00 │ ',
      ' │ ░░▓▓██ │ ',
      ' ╰────────╯ ',
    ],
  },
  default: {
    id: 'unknown',
    displayName: 'SIGNAL',
    roleTag: 'ENCRYPTED',
    accentFg: FG.MUTED,
    secondaryFg: FG.CYAN,
    signalBars: 3,
    art: [
      ' ╭────────╮ ',
      ' │ ░▒▓██▓ │ ',
      ' │ ▒░ ◈ ░ │ ',
      ' ╰────────╯ ',
    ],
  },
};

export function getSenderPortrait(sender: string): CharacterPortrait {
  const s = sender.toLowerCase();
  if (s.includes('ml1n') || s.includes('maya')) return PORTRAITS.maya;
  if (s.includes('v3ctor') || s.includes('nadia')) return PORTRAITS.nadia;
  if (s.includes('siren') || s.includes('elena')) return PORTRAITS.elena;
  if (s.includes('architect') || s.includes('zero') || s.includes('daemon://0')) return PORTRAITS.architect;
  if (s.includes('bount')) return PORTRAITS.bounties;
  if (s.includes('lab')) return PORTRAITS.lab;
  return { ...PORTRAITS.default, displayName: sender };
}

/** Renders a compact 5-bar signal strength meter (`▂▄▆█` style using atlas blocks). */
export function formatSignalMeter(bars: number, nowMs: number, glitchable = false): string {
  const glyphs = ['▁', '▂', '▄', '▆', '█'];
  // Atlas has '▁','▄','█','░','▒','▓' — use guaranteed atlas glyphs so zero missing boxes!
  const safeGlyphs = ['▁', '▄', '▄', '█', '█'];
  let active = Math.max(1, Math.min(5, bars));
  if (glitchable && Math.floor(nowMs / 420) % 5 === 0) {
    active = Math.max(1, active - 1);
  }
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += i < active ? safeGlyphs[i] : '·';
  }
  void glyphs;
  return out;
}

export interface ActTitleCardSpec {
  readonly kicker: string;
  readonly codeName: string;
  readonly title: string;
  readonly accentFg: number;
  readonly startMs: number;
  readonly durationMs: number;
}

export function buildActTitleCard(
  act: number,
  missionNumber: number,
  codeName: string,
  title: string,
  nowMs: number,
  opts?: { isContract?: boolean; isSandbox?: boolean },
): ActTitleCardSpec {
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'][Math.max(0, Math.min(5, act - 1))];
  const kicker = opts?.isContract
    ? `DARKNET CONTRACT // BOUNTY ${String(missionNumber).padStart(2, '0')}`
    : opts?.isSandbox
      ? 'DAEMON://LAB // FREE SANDBOX'
      : `ACT 0x0${act} (${roman}) // OPERATION ${String(missionNumber).padStart(2, '0')}`;

  const accentFg = opts?.isContract
    ? FG.YELLOW
    : opts?.isSandbox
      ? FG.GREEN
      : act >= 5
        ? FG.RED
        : act >= 3
          ? FG.MAGENTA
          : FG.ACCENT;

  return {
    kicker,
    codeName: codeName.toUpperCase(),
    title,
    accentFg,
    startMs: nowMs,
    durationMs: 2400,
  };
}
