import { bearings } from '../world/space';
import { lights } from '../world/state';
import { home } from '../world/story';
import { classifyHostZone } from '../tui/hostSignatures';
import { type SceneUI, clamp, pad } from './sceneUI';
import { portrait } from './sceneArt';
import { FG, BG } from '../tui/palette';
import { CAMPAIGN_MISSIONS } from '../game/campaign';
import { reactions, type Pathway } from '../game/journal';
import { routes } from '../game/night';

const nodes: [string, number, number][] = [
  ['localhost', 10, 49],
  ['edge-gw-01', 26, 28],
  ['jump-nyc-04', 26, 70],
  ['ledger-api-02', 45, 13],
  ['settle-worker-01', 45, 47],
  ['vault-mirror-09', 45, 84],
  ['vault-core-07', 62, 68],
  ['kms-core-01', 62, 29],
  ['dmz-proxy', 78, 13],
  ['ci-runner', 79, 49],
  ['meridian-db', 79, 85],
  ['backup-tape-01', 92, 30],
  ['meridian-prime', 92, 68],
];
const edges = [
  [0, 1],
  [0, 2],
  [1, 2],
  [1, 3],
  [2, 4],
  [2, 5],
  [3, 4],
  [3, 7],
  [4, 6],
  [4, 7],
  [5, 6],
  [6, 7],
  [6, 10],
  [7, 8],
  [7, 9],
  [8, 9],
  [8, 11],
  [9, 10],
  [9, 11],
  [10, 12],
  [11, 12],
  [9, 12],
] as const;

export class NetworkScreen {
  private selected = '';
  private history = false;
  private skyline = false;
  dismiss() {
    this.skyline = false;
    this.history = false;
  }
  draw(u: SceneUI) {
    const { w, h, g, n, fb } = u;
    const end = h - 3,
      mid = w - Math.max(36, Math.floor(w * 0.31)),
      height = end - 4;
    this.selected ||= n.target;
    const selected = this.selected,
      host = g.network.hosts.get(selected);
    const known = (id: string) => g.network.hosts.get(id)?.discovered || n.data.known.includes(id);
    const map = n.story
      ? nodes
      : [...g.network.hosts.values()]
          .filter((s) => s.discovered)
          .map((s, i): [string, number, number] => [
            s.hostname,
            12 + (i * 74) / Math.max(1, g.network.hosts.size - 1),
            50,
          ]);
    const area = mid - 4,
      rows = height - 10;
    const points = map.map(([id, x, y]) => ({
      id,
      here: g.network.hosts.get(id)?.discovered,
      known: known(id),
      x: Math.round(4 + ((area - 8) * x) / 100),
      y: Math.round(1 + ((rows - 5) * y) / 100),
    }));
    const live = n.live && !g.missionCompleted;
    u.box(
      1,
      4,
      mid - 2,
      height,
      `HELION  /  ${points.filter((s) => s.known).length} OF ${points.length} SITES MAPPED`,
    );
    u.paint(2, 5, area, rows, (ctx, W, H) => {
      const theme = g.activeTheme;
      ctx.fillStyle = theme.bg[BG.WELL];
      ctx.fillRect(0, 0, W, H);
      // A street grid and a dark river sit beneath the circuit traces.
      for (let y = 0; y < H; y += 8)
        for (let x = 0; x < W; x += 10) {
          const seed = (x * 43 + y * 17 + x * y) % 137;
          if (Math.abs(x - W * 0.57 + Math.sin(y / 36) * 18) < 10) continue;
          ctx.fillStyle = theme.fg[FG.CYAN] + (seed % 4 === 0 ? '10' : '08');
          ctx.fillRect(x, y, seed % 2 === 0 ? 8 : 4, 6);
          if (seed % 7 === 0) {
            ctx.fillStyle = theme.fg[FG.CYAN] + '55';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      const line = (i: number, j: number, color: string, offset = 0) => {
        const a = points[i]!,
          b = points[j]!;
        const x = a.x * 4 + 2,
          y = a.y * 8 + 4,
          tx = b.x * 4 + 2,
          ty = b.y * 8 + 4;
        const bend = offset || Math.round((tx + x) / 2);
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(bend, y);
        ctx.lineTo(bend, ty);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      };
      if (n.story)
        for (const [a, b] of edges)
          line(a, b, theme.fg[FG.CYAN] + (points[a]!.known && points[b]!.known ? '88' : '24'));
      const to = points.find((p) => p.id === n.target),
        from = points[0]!;
      if (to && to !== from) {
        const startX = from.x * 4 + 2,
          startY = from.y * 8 + 4,
          tx = to.x * 4 + 2,
          ty = to.y * 8 + 4;
        const bend = n.route === 'direct' ? (startY + ty) / 2 : n.route === 'relay' ? 4 : H - 5;
        const path = (t: number) => {
          const a = (1 - t) * (1 - t),
            b = 2 * t * (1 - t),
            c = t * t;
          return [startX * (1 - t) + tx * t, a * startY + b * bend + c * ty] as const;
        };
        const color = theme.fg[live ? FG.CYAN : FG.ACCENT];
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo((tx + startX) / 2, bend, tx, ty);
        ctx.stroke();
        const trace = g.defense.trace / 100;
        if (trace > 0) {
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          for (let t = 0; t <= trace; t += 0.005) ctx.lineTo(...path(1 - t));
          ctx.strokeStyle = theme.fg[FG.RED];
          ctx.lineWidth = 2;
          ctx.stroke();
          const [a, b] = path(1 - trace);
          ctx.fillStyle = theme.fg[FG.RED];
          ctx.fillRect(a - 3, b - 3, 6, 6);
        }
        if (live)
          for (let i = 0; i < 3; i++) {
            const [a, b] = path(((u.time * n.speed) / 1900 + i / 3) % 1);
            ctx.fillStyle = theme.fg[FG.BRIGHT];
            ctx.fillRect(a - 1, b - 1, 3, 3);
          }
      }
      for (const p of points) {
        const selected = p.id === this.selected || u.hot('site:' + p.id),
          pulse = p.id === n.pulse.host && n.seconds - n.pulse.at < 2;
        const c = theme.fg[selected ? FG.ACCENT : p.here ? FG.CYAN : p.known ? FG.MUTED : FG.BORDER];
        const x = p.x * 4 + 2,
          y = p.y * 8 + 4,
          r = selected ? 7 : p.known ? 5 : 3;
        if (selected || pulse) {
          const glow = ctx.createRadialGradient(x, y, 0, x, y, 23);
          glow.addColorStop(0, c + '88');
          glow.addColorStop(1, c + '00');
          ctx.fillStyle = glow;
          ctx.fillRect(x - 23, y - 23, 46, 46);
          ctx.strokeStyle = c + '90';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(x, y, r + 3 + (u.time % 1400) / 270, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = c;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        ctx.fillStyle = theme.bg[BG.VOID];
        ctx.fillRect(x - r + 1, y - r + 1, r * 2 - 2, r * 2 - 2);
        if (p.known) {
          ctx.fillStyle = c;
          ctx.fillRect(x - 2, y - 2, 4, 4);
        }
      }
    });
    for (const p of points) {
      const site = g.network.hosts.get(p.id),
        label = p.known ? (site?.locked ? '× ' : '') + p.id : '???';
      const x = clamp(2 + p.x - (label.length >> 1), 2, area + 2 - label.length),
        y = 5 + p.y;
      const active = selected === p.id || u.hot('site:' + p.id);
      u.text(
        x,
        y + 2,
        label,
        active ? FG.INVERT_FG : p.here ? FG.CYAN : p.known ? FG.BODY : FG.DIM,
        label.length,
        active ? BG.ACCENT : BG.WELL,
      );
      if (p.known)
        u.control('site:' + p.id, x, y - 1, label.length, 4, () => {
          this.selected = p.id;
          n.notice = '';
          if (p.here && !n.live) n.plan(n.route, p.id);
        });
    }
    const hist = CAMPAIGN_MISSIONS.filter(
      (m) =>
        m.id !== g.mission.id &&
        g.save.completedMissions[m.id]?.completed &&
        m.hosts.some((h) => h.hostname === selected),
    );
    fb.drawRule(2, end - 9, area, FG.BORDER);
    u.text(
      4,
      end - 8,
      selected +
        '  /  ' +
        (host ? classifyHostZone(selected, host.role).tag + '   ' + host.ip : 'REMEMBERED'),
      FG.BRIGHT,
      area - 4,
      undefined,
      true,
    );
    const local = selected === 'localhost';
    u.text(
      4,
      end - 6,
      !host?.discovered
        ? 'Out of range this operation'
        : host.locked
          ? 'Locked by the current operation'
          : g.network.currentFrame.host === selected
            ? 'Current shell'
            : host.role,
      FG.MUTED,
      area - 4,
    );
    if (host?.discovered && !host.locked && (local || host.ports.some((p) => p.port === 22))) {
      u.button(
        'connect',
        4,
        end - 4,
        'Enter Open terminal here',
        async () => {
          const network = g.network;
          if (local) {
            for (let i = network.sshStack.length; i > 1 && g.network === network; i--)
              await g.submitShellCommand('exit');
          } else if (network.currentFrame.host !== selected)
            await g.submitShellCommand(`ssh ${host.user}@${selected}`);
          if (network === g.network) {
            g.activePane = 'shell';
            n.open('desk');
          }
        },
        { key: 'Enter', fg: FG.CYAN },
      );
    }
    if (hist.length)
      u.button('history', 32, end - 4, 'Revisit (' + hist.length + ')', () => (this.history = true));
    const last = g.packetBus.history.at(-1);
    u.button('skyline', area - 11, end - 2, 'W  Window', () => (this.skyline = true), {
      fg: FG.CYAN,
      key: 'w',
    });
    u.text(
      4,
      end - 2,
      last
        ? `#${last.frame.id}  ${last.frame.flags.join(' ') || last.frame.proto}   ${last.statusTag}`
        : '◆ In range    × Locked    ◇ Remembered',
      last?.statusTag === 'LEAK!' ? FG.RED : FG.MUTED,
      area - 16,
    );
    const x = mid + 2,
      rw = w - mid - 5;
    u.box(mid, 4, w - mid - 1, height, 'SIREN  /  ELENA PARK', FG.RED);
    portrait(u, x, 6, 'Elena', 10, 5);
    u.text(x + 12, 6, n.rival.toUpperCase(), FG.RED, rw - 12, undefined, true);
    u.para(x + 12, 7, rw - 12, 5, n.story ? reactions[n.rival] : 'Campaign memory is paused.');
    if (n.story) {
      const y = 13;
      u.text(
        x,
        y,
        (g.missionCompleted ? 'FILED' : live ? 'COMMITTED' : 'PLAN') + '  /  ' + n.target,
        FG.ACCENT,
        rw,
      );
      for (const [i, key] of (Object.keys(routes) as Pathway[]).entries()) {
        const route = routes[key],
          active = n.route === key;
        u.button(
          'route:' + key,
          x,
          y + 2 + i * 3,
          `${active ? '◆' : '◇'} ${i + 1}  ${route.label}`,
          () => n.plan(key, n.target),
          {
            active,
            width: rw,
            fg: active ? FG.BRIGHT : FG.BODY,
            key: String(i + 1),
            disabled:
              (!active && (live || g.missionCompleted)) || (key === 'witness' && n.rival === 'inside'),
          },
        );
        u.text(
          x,
          y + 3 + i * 3,
          key === 'witness'
            ? n.rival === 'inside'
              ? 'Maya under review'
              : `${n.cover} cover · 2 RAM`
            : route.detail,
          FG.MUTED,
          rw,
        );
      }
      u.text(
        x,
        y + 11,
        `RAM ${n.usage.ram}/${n.ramLimit}   ${n.speed}× clock${n.shield ? '  +' + n.shield : ''}`,
        FG.CYAN,
        rw,
      );
      const warning =
        n.rival === 'pursuit'
          ? 'Pursuit · +6 trace on launch.'
          : n.prediction
            ? 'Elena expects this route. +10 trace.'
            : '';
      if (n.decoy)
        u.button('dispatch', x, y + 13, 'Review dispatch ↗', () => n.open('case'), { fg: FG.YELLOW });
      else
        u.para(
          x,
          y + 13,
          rw,
          Math.max(2, end - 29),
          n.notice ||
            (live
              ? n.pulseCue || n.alert
              : warning ||
                (n.prior
                  ? `Previous · ${routes[n.prior.route].label} / ${n.prior.peak}% / ${n.prior.seconds}s`
                  : 'Choose a route before launch.')),
          warning ? FG.YELLOW : FG.BODY,
        );
      if (end > 39 && n.prior)
        u.text(x, end - 6, `Last run  ${n.prior.peak}% peak · ${n.prior.seconds}s`, FG.MUTED, rw);
      if (!n.live && !g.missionCompleted)
        u.button('launch', x, end - 3, 'F8  Commit route', () => n.launch(), { width: rw, primary: true });
      else
        u.button('return', x, end - 3, 'Back to terminal', () => n.open('desk'), {
          width: rw,
          primary: true,
        });
    }
    if (this.skyline) {
      const p = u.popup(78, 23, '4B  /  VIEW FROM THE WINDOW', () => (this.skyline = false));
      const flat = home(n);
      const [rail, homes, crown, block] = lights(flat);
      const readings = [
        block ? 'Open' : 'Dark',
        rail ? (flat.platform ? 'Arriving' : 'Suspended') : 'Stopped',
        homes ? 'Lit' : flat.witness ? 'Occupied' : 'Dark',
        block && homes && rail ? 'Lit' : 'Reserve',
        crown ? (flat.amber && flat.phase !== 'restored' ? 'Amber' : 'Lit') : 'Dark',
      ];
      u.text(p.x, p.y, 'Landmarks outside the window. Selecting one leaves your route intact.', FG.BODY);
      u.fb.drawRule(p.x, p.y + 2, p.w, FG.BORDER);
      for (const [i, site] of bearings.entries()) {
        const y = p.y + 4 + i * 3;
        u.button(
          'look:' + i,
          p.x,
          y,
          String(i + 1) + '  ' + site.name,
          () => {
            n.bearing = i;
            n.open('room');
            n.notice = site.name + '   /   ' + site.detail;
          },
          { width: 16, key: String(i + 1), fg: FG.CYAN },
        );
        u.text(p.x + 17, y, readings[i]!, FG.YELLOW);
        u.para(p.x + 28, y, p.w - 28, 2, site.detail);
      }
      u.text(p.x, p.y + 19, '1–5  Return to 4B     Esc  Back to routes', FG.MUTED);
    }
    if (this.history) {
      const p = u.popup(58, hist.length + 6, 'REVISIT  /  ' + selected, () => (this.history = false));
      hist.forEach((m, i) =>
        u.button(
          'replay:' + m.id,
          p.x,
          p.y + i + 1,
          'OP ' + pad(m.number) + '   ' + m.codeName,
          () => g.loadMission(m.id),
          { width: p.w },
        ),
      );
    }
  }
}
