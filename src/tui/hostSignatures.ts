import { FG } from './palette';
import type { ShellOutputLine } from '../sim/bashRuntime';

export type HostZoneKind =
  | 'local'
  | 'dmz'
  | 'corp'
  | 'vault'
  | 'darknet'
  | 'honeypot';

export interface HostZoneProfile {
  readonly zone: HostZoneKind;
  readonly tag: string;
  readonly tierLabel: string;
  readonly borderFg: number;
  readonly accentFg: number;
  readonly emblem: string;
  readonly shellTone: ShellOutputLine['tone'];
}

const ZONE_PROFILES: Record<HostZoneKind, HostZoneProfile> = {
  local: {
    zone: 'local',
    tag: 'LOCAL',
    tierLabel: 'WORKSTATION // KVALE',
    borderFg: FG.ACCENT,
    accentFg: FG.GREEN,
    emblem: '◈',
    shellTone: 'green',
  },
  dmz: {
    zone: 'dmz',
    tag: 'DMZ',
    tierLabel: 'PERIMETER // EDGE GATEWAY',
    borderFg: FG.YELLOW,
    accentFg: FG.YELLOW,
    emblem: '◇',
    shellTone: 'yellow',
  },
  corp: {
    zone: 'corp',
    tag: 'CORP',
    tierLabel: 'INTERNAL // CORPORATE NODE',
    borderFg: FG.CYAN,
    accentFg: FG.CYAN,
    emblem: '◆',
    shellTone: 'cyan',
  },
  vault: {
    zone: 'vault',
    tag: 'VAULT',
    tierLabel: 'RESTRICTED // CORE VAULT',
    borderFg: FG.RED,
    accentFg: FG.RED,
    emblem: '▲',
    shellTone: 'red',
  },
  darknet: {
    zone: 'darknet',
    tag: 'SHADOW',
    tierLabel: 'DARKNET // SHADOW RELAY',
    borderFg: FG.MAGENTA,
    accentFg: FG.MAGENTA,
    emblem: '❖',
    shellTone: 'accent',
  },
  honeypot: {
    zone: 'honeypot',
    tag: 'TRAP',
    tierLabel: 'HOSTILE // HONEYPOT SENSOR',
    borderFg: FG.RED,
    accentFg: FG.YELLOW,
    emblem: '⚡',
    shellTone: 'red',
  },
};

/**
 * Classifies a virtual network host into a security-tier visual signature
 * so the player immediately feels where they are in the network.
 */
export function classifyHostZone(
  hostname: string,
  role = '',
  user = '',
  isHoneypot = false,
): HostZoneProfile {
  if (isHoneypot) return ZONE_PROFILES.honeypot;
  const h = hostname.toLowerCase();
  const r = role.toLowerCase();

  if (h === 'localhost' || h.includes('workstation')) {
    return ZONE_PROFILES.local;
  }

  if (
    h.includes('onion') ||
    h.includes('shadow') ||
    h.includes('dark') ||
    h.includes('v3ctor') ||
    h.includes('ghost') ||
    h.includes('dead-drop') ||
    r.includes('darknet') ||
    r.includes('relay')
  ) {
    return ZONE_PROFILES.darknet;
  }

  if (
    h.includes('vault') ||
    h.includes('core') ||
    h.includes('zero') ||
    h.includes('hsm') ||
    h.includes('db') ||
    h.includes('architect') ||
    h.includes('ledger') ||
    user === 'root' ||
    r.includes('vault') ||
    r.includes('core') ||
    r.includes('database')
  ) {
    return ZONE_PROFILES.vault;
  }

  if (
    h.includes('edge') ||
    h.includes('gw') ||
    h.includes('dmz') ||
    h.includes('proxy') ||
    h.includes('bastion') ||
    h.includes('mail') ||
    h.includes('cdn') ||
    r.includes('gateway') ||
    r.includes('edge') ||
    r.includes('dmz')
  ) {
    return ZONE_PROFILES.dmz;
  }

  return ZONE_PROFILES.corp;
}

export interface HostBannerInput {
  readonly hostname: string;
  readonly ip: string;
  readonly subnet: string;
  readonly role: string;
  readonly user: string;
  readonly isHoneypot?: boolean;
}

/**
 * Builds a crisp ASCII security-tier MOTD crest displayed inside Bash on SSH login.
 */
export function buildHostMotdBanner(host: HostBannerInput): ShellOutputLine[] {
  const prof = classifyHostZone(host.hostname, host.role, host.user, host.isHoneypot);
  const topHeader = `${prof.emblem} ${prof.tierLabel}`;
  const midInfo = `HOST: ${host.hostname} (${host.ip})  SUBNET: ${host.subnet}  AUTH: ${host.user}`;
  const roleInfo = `ROLE: ${host.role || 'Network Node'}`;
  const innerW = Math.min(68, Math.max(42, topHeader.length + 4, midInfo.length + 2, roleInfo.length + 2));

  const padLine = (s: string) => {
    const clipped = s.length > innerW - 2 ? s.slice(0, innerW - 3) + '…' : s;
    return `│ ${clipped.padEnd(innerW - 2, ' ')} │`;
  };

  const rule = '─'.repeat(innerW);
  return [
    { text: `╭${rule}╮`, tone: prof.shellTone, bold: true },
    { text: padLine(topHeader), tone: prof.shellTone, bold: true },
    { text: padLine(midInfo), tone: 'bright' },
    { text: padLine(roleInfo), tone: 'muted' },
    { text: `╰${rule}╯`, tone: prof.shellTone },
  ];
}
