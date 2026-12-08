export const FG = {
  VOID: 0,
  BRIGHT: 1,
  BODY: 2,
  MUTED: 3,
  DIM: 4,
  GHOST: 5,
  ACCENT: 6,
  ACCENT_ALT: 7,
  GREEN: 8,
  YELLOW: 9,
  CYAN: 10,
  MAGENTA: 11,
  RED: 12,
  BORDER: 13,
  SELECTION_FG: 14,
  INVERT_FG: 15,
} as const;

export type FgIndex = (typeof FG)[keyof typeof FG];

export const BG = {
  VOID: 0,
  WELL: 1,
  BRIGHT: 2,
  ACCENT: 3,
  GHOST: 4,
  DIM: 5,
  SURFACE: 6,
  ELEVATED: 7,
  SELECTION: 8,
  STATUS_BG: 9,
} as const;

export type BgIndex = (typeof BG)[keyof typeof BG];

export const FG_COUNT = 16;
export const BG_COUNT = 10;

export interface TuiTheme {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly fg: readonly [
    string, string, string, string,
    string, string, string, string,
    string, string, string, string,
    string, string, string, string,
  ];
  readonly bg: readonly [
    string, string, string, string, string,
    string, string, string, string, string,
  ];
  readonly crtTint: {
    readonly primary: string;
    readonly alternate: string;
  };
}

export const THEMES: readonly TuiTheme[] = [
  {
    id: 'obsidian-noir',
    name: 'Obsidian Phosphor',
    description: 'Deep obsidian void, bone typography, vermilion & phosphor accents',
    fg: [
      '#09090B', // 0 VOID
      '#F2EFE9', // 1 BRIGHT
      '#BEBDB8', // 2 BODY
      '#84837E', // 3 MUTED
      '#58585E', // 4 DIM
      '#282830', // 5 GHOST
      '#FF4D1C', // 6 ACCENT (vermilion)
      '#FF8A4C', // 7 ACCENT_ALT
      '#4ADE80', // 8 GREEN
      '#FBBF24', // 9 YELLOW
      '#38BDF8', // 10 CYAN
      '#C084FC', // 11 MAGENTA
      '#F43F5E', // 12 RED
      '#2E2E38', // 13 BORDER
      '#F8FAFC', // 14 SELECTION_FG
      '#09090B', // 15 INVERT_FG
    ],
    bg: [
      '#09090B', // 0 VOID
      '#0D0D11', // 1 WELL
      '#F2EFE9', // 2 BRIGHT
      '#FF4D1C', // 3 ACCENT
      '#1C1C24', // 4 GHOST
      '#272732', // 5 DIM
      '#121218', // 6 SURFACE
      '#181820', // 7 ELEVATED
      '#28384D', // 8 SELECTION
      '#101015', // 9 STATUS_BG
    ],
    crtTint: { primary: '#FF4D1C', alternate: '#38BDF8' },
  },
  {
    id: 'phosphor-crt',
    name: 'Phosphor Green CRT',
    description: 'Classic P31 monochrome green tube with amber alerts',
    fg: [
      '#050A06', '#A6FFBA', '#6CE088', '#3F9654',
      '#265E34', '#13301A', '#33FF66', '#80FF9E',
      '#33FF66', '#FFB000', '#5CE6B8', '#99FFCC',
      '#FF5544', '#1B4424', '#050A06', '#050A06',
    ],
    bg: [
      '#050A06', '#070E08', '#33FF66', '#33FF66', '#0F2213',
      '#16301C', '#0A160D', '#102215', '#1C4B28', '#08120A',
    ],
    crtTint: { primary: '#33FF66', alternate: '#FFB000' },
  },
  {
    id: 'amber-vt220',
    name: 'Amber VT220',
    description: 'Warm P3 amber phosphor terminal with burnt crimson warnings',
    fg: [
      '#0D0804', '#FFE082', '#E5B24C', '#9E7628',
      '#664B18', '#33240B', '#FFB000', '#FFD166',
      '#C8E05C', '#FFD166', '#F4A261', '#E76F51',
      '#FF5533', '#3D2B10', '#0D0804', '#0D0804',
    ],
    bg: [
      '#0D0804', '#120B05', '#FFB000', '#FFB000', '#241809',
      '#33220E', '#171007', '#21170B', '#4A3413', '#120C06',
    ],
    crtTint: { primary: '#FFB000', alternate: '#FF5533' },
  },
  {
    id: 'tokyo-night',
    name: 'Tokyo Night',
    description: 'Midnight indigo canvas with electric blue and lilac highlights',
    fg: [
      '#16161E', '#C0CAF5', '#A9B1D6', '#787C99',
      '#565F89', '#2E344D', '#7AA2F7', '#BB9AF7',
      '#9ECE6A', '#E0AF68', '#7DCFFF', '#BB9AF7',
      '#F7768E', '#333952', '#C0CAF5', '#16161E',
    ],
    bg: [
      '#16161E', '#1A1B26', '#C0CAF5', '#7AA2F7', '#24283B',
      '#2F3549', '#1D202F', '#24283B', '#33467C', '#13141C',
    ],
    crtTint: { primary: '#7AA2F7', alternate: '#BB9AF7' },
  },
  {
    id: 'gruvbox-dark',
    name: 'Gruvbox Dark',
    description: 'Retro warm charcoal with burnt orange, sage, and ochre tones',
    fg: [
      '#1D2021', '#FBF1C7', '#EBDBB2', '#BDAE93',
      '#7C6F64', '#3C3836', '#FE8019', '#FABD2F',
      '#B8BB26', '#FABD2F', '#83A598', '#D3869B',
      '#FB4934', '#46403B', '#FBF1C7', '#1D2021',
    ],
    bg: [
      '#1D2021', '#232627', '#FBF1C7', '#FE8019', '#32302F',
      '#3C3836', '#282828', '#32302F', '#504945', '#1A1C1D',
    ],
    crtTint: { primary: '#FE8019', alternate: '#FABD2F' },
  },
  {
    id: 'catppuccin-mocha',
    name: 'Catppuccin Mocha',
    description: 'Velvet espresso surface with pastel mauve, peach, and mint',
    fg: [
      '#181825', '#CDD6F4', '#BAC2DE', '#9399B2',
      '#6C7086', '#313244', '#CBA6F7', '#FAB387',
      '#A6E3A1', '#F9E2AF', '#89DCEB', '#F5C2E7',
      '#F38BA8', '#3D3E52', '#CDD6F4', '#181825',
    ],
    bg: [
      '#181825', '#1E1E2E', '#CDD6F4', '#CBA6F7', '#28283B',
      '#313244', '#1F1F30', '#27273A', '#45475A', '#141420',
    ],
    crtTint: { primary: '#CBA6F7', alternate: '#89DCEB' },
  },
  {
    id: 'nord',
    name: 'Nord',
    description: 'Arctic polar night with frost cyan and glacier snow ink',
    fg: [
      '#242933', '#ECEFF4', '#D8DEE9', '#A5B1C2',
      '#6F7E94', '#3B4252', '#88C0D0', '#81A1C1',
      '#A3BE8C', '#EBCB8B', '#8FBCBB', '#B48EAD',
      '#BF616A', '#434C5E', '#ECEFF4', '#242933',
    ],
    bg: [
      '#242933', '#292E39', '#ECEFF4', '#88C0D0', '#333A47',
      '#3B4252', '#2E3440', '#373E4D', '#4C566A', '#20242D',
    ],
    crtTint: { primary: '#88C0D0', alternate: '#81A1C1' },
  },
  {
    id: 'dracula',
    name: 'Dracula',
    description: 'Deep nocturnal violet-slate with electric purple, pink, and mint',
    fg: [
      '#1E1F29', '#F8F8F2', '#DCDDE6', '#9CA3BA',
      '#6272A4', '#343746', '#BD93F9', '#FF79C6',
      '#50FA7B', '#F1FA8C', '#8BE9FD', '#FF79C6',
      '#FF5555', '#44475A', '#F8F8F2', '#1E1F29',
    ],
    bg: [
      '#1E1F29', '#242633', '#F8F8F2', '#BD93F9', '#303344',
      '#3B3E52', '#282A36', '#313444', '#44475A', '#191A22',
    ],
    crtTint: { primary: '#BD93F9', alternate: '#FF79C6' },
  },
  {
    id: 'kanagawa',
    name: 'Kanagawa Wave',
    description: 'Sumi ink dark paper with wave red, crystal blue, and lotus gold',
    fg: [
      '#16161D', '#DCD7BA', '#C8C093', '#8E8B78',
      '#5F5E55', '#2E2E3B', '#E46876', '#FFA066',
      '#98BB6C', '#E6C384', '#7E9CD8', '#957FB8',
      '#FF5D62', '#363646', '#DCD7BA', '#16161D',
    ],
    bg: [
      '#16161D', '#1B1B24', '#DCD7BA', '#E46876', '#252532',
      '#2E2E3D', '#1F1F28', '#2A2A37', '#2D4F67', '#131319',
    ],
    crtTint: { primary: '#E46876', alternate: '#7E9CD8' },
  },
  {
    id: 'solarized-dark',
    name: 'Solarized Dark',
    description: 'Precision low-contrast base03 teal slate with cyan and amber accents',
    fg: [
      '#002B36', '#FDF6E3', '#93A1A1', '#657B83',
      '#586E75', '#11414D', '#2AA198', '#CB4B16',
      '#859900', '#B58900', '#268BD2', '#D33682',
      '#DC322F', '#184A57', '#FDF6E3', '#002B36',
    ],
    bg: [
      '#002B36', '#04323E', '#FDF6E3', '#2AA198', '#0D3E4B',
      '#134957', '#073642', '#0D404D', '#1A5463', '#00242E',
    ],
    crtTint: { primary: '#2AA198', alternate: '#B58900' },
  },
];

export const DEFAULT_THEME_ID = 'obsidian-noir';

export function getThemeById(id: string): TuiTheme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export function hexToRgbaFloats(hex: string): [number, number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean;
  const n = parseInt(full, 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return [r, g, b, 1];
}

export function buildPaletteUniforms(theme: TuiTheme): {
  fg: Float32Array;
  bg: Float32Array;
} {
  const fg = new Float32Array(FG_COUNT * 4);
  for (let i = 0; i < FG_COUNT; i++) {
    const [r, g, b, a] = hexToRgbaFloats(theme.fg[i]);
    fg[i * 4] = r;
    fg[i * 4 + 1] = g;
    fg[i * 4 + 2] = b;
    fg[i * 4 + 3] = a;
  }
  const bg = new Float32Array(BG_COUNT * 4);
  for (let i = 0; i < BG_COUNT; i++) {
    const [r, g, b, a] = hexToRgbaFloats(theme.bg[i]);
    bg[i * 4] = r;
    bg[i * 4 + 1] = g;
    bg[i * 4 + 2] = b;
    bg[i * 4 + 3] = a;
  }
  return { fg, bg };
}
