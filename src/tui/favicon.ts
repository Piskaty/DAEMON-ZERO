import { BG, FG, type TuiTheme } from './palette';

const ZERO_PATH = 'M22 14 H46 L50 18 V46 L46 50 H22 L18 46 V18 Z M27 21 V43 H41 V21 Z';
const ZERO_SLASH = '25,42 39,20 43,22 29,44';

export function buildFaviconSvg(theme: TuiTheme): string {
  const voidBg = theme.bg[BG.VOID];
  const border = theme.fg[FG.BORDER];
  const accent = theme.fg[FG.ACCENT];
  const bright = theme.fg[FG.BRIGHT];
  const live = theme.fg[FG.GREEN];

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">',
    '<defs>',
    '<clipPath id="t"><rect x="0" y="0" width="64" height="32"/></clipPath>',
    '<clipPath id="b"><rect x="0" y="32" width="64" height="32"/></clipPath>',
    '</defs>',
    `<rect x="1" y="1" width="62" height="62" rx="10" fill="${voidBg}" stroke="${border}" stroke-width="2"/>`,
    `<rect x="6" y="11" width="4" height="42" rx="1.5" fill="${accent}"/>`,
    `<g fill="${accent}" clip-path="url(#t)"><path fill-rule="evenodd" d="${ZERO_PATH}"/><polygon points="${ZERO_SLASH}"/></g>`,
    `<g fill="${bright}" clip-path="url(#b)"><path fill-rule="evenodd" d="${ZERO_PATH}"/><polygon points="${ZERO_SLASH}"/></g>`,
    `<rect x="53" y="10" width="5" height="5" rx="1" fill="${live}"/>`,
    '</svg>',
  ].join('');
}

export function syncFavicon(theme: TuiTheme): void {
  if (typeof document === 'undefined') return;
  const svg = buildFaviconSvg(theme);
  const href = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    document.head.appendChild(link);
  }
  link.href = href;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = theme.bg[BG.VOID];
  }
}
