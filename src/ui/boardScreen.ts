import { CodeBuffer } from '../editor/codeBuffer';
import { terminalSounds } from '../audio/terminalSounds';
import { cases } from '../game/investigation';
import type { Pin } from '../game/journal';
import { contactWidth, contactHeight, readContact } from '../game/contactPrint';
import { wrapText } from '../tui/grid';
import { BG, FG } from '../tui/palette';
import { evidencePhoto } from './sceneArt';
import { clamp, pad, type SceneUI } from './sceneUI';

export class BoardScreen {
  private picked: string[] = [];
  private all = false;
  private page = 0;
  private note = new CodeBuffer('field', '');
  private popup: '' | 'message' | 'inspect' | 'links' | 'tasks' = '';
  private index = 0;
  private enlarged?: Pin;
  private print?: { pin: Pin; image: HTMLCanvasElement };
  private photograph(u: SceneUI, p: Pin, x: number, y: number, w: number, h: number) {
    if (!p.contact) return evidencePhoto(u, x, y, w, h, p.id === 'still');
    u.paint(x, y, w, h, (ctx, width, height) => {
      if (this.print?.pin !== p) {
        const image = document.createElement('canvas');
        image.width = contactWidth;
        image.height = contactHeight;
        const c = image.getContext('2d')!;
        const pixels = c.createImageData(image.width, image.height);
        if (!readContact(p.contact!, pixels.data)) return;
        c.putImageData(pixels, 0, 0);
        this.print = { pin: p, image };
      }
      const { image } = this.print;
      ctx.fillStyle = u.g.activeTheme.bg[BG.VOID];
      ctx.fillRect(0, 0, width, height);
      const scale = Math.min((width - 4) / image.width, (height - 4) / image.height);
      const pw = Math.round(image.width * scale), ph = Math.round(image.height * scale);
      const dx = Math.floor((width - pw) * .5), dy = Math.floor((height - ph) * .5);
      ctx.imageSmoothingEnabled = true;
      ctx.fillStyle = '#e9e2ce';
      ctx.fillRect(dx - 1, dy - 1, pw + 2, ph + 2);
      ctx.drawImage(image, dx, dy, pw, ph);
    });
  }
  dismiss() {
    this.popup = '';
  }
  private show(name: BoardScreen['popup']) {
    this.index = 0;
    this.popup = name;
  }
  private pick(u: SceneUI, id: string) {
    this.picked = this.picked.includes(id)
      ? this.picked.filter((v) => v !== id)
      : [...this.picked.slice(-1), id];
    u.n.report = u.n.notice = '';
  }
  draw(u: SceneUI) {
    const { w, h, n, g } = u,
      file = cases[n.op],
      state = g.getRuntimeState();
    const mid = w - Math.max(37, Math.floor(w * 0.32)),
      end = h - 3,
      rw = w - mid - 5,
      x = mid + 2;
    const visible = n.visiblePins,
      list = visible.filter((p) => this.all || p.op === n.op);
    const labels = new Map(visible.map((p) => [p.id, p.label]));
    this.picked = this.picked.filter((id) => labels.has(id));
    const [a, b] = this.picked,
      ready = !!a && !!b;
    const title = file?.question ?? 'Field notes  /  ' + g.mission.codeName;
    u.box(1, 4, mid - 2, end - 4, title, FG.BRIGHT);
    const nx = u.button(
      'filter',
      3,
      6,
      this.all ? 'All evidence' : 'Current op',
      () => {
        this.all = !this.all;
        this.page = 0;
        this.picked = [];
        n.report = '';
      },
      { fg: FG.CYAN },
    );
    const action = u.button('links', nx, 6, 'Links ' + n.data.links.length, () => this.show('links'), {
      fg: FG.YELLOW,
    });
    if (n.op === 1 && !n.discovered.has('sync'))
      u.button(
        'inspect-log',
        action,
        6,
        mid < 70 ? 'Alert log ↗' : 'Inspect alert log ↗',
        () => {
          g.openFileInEditor('localhost', '/var/log/soc-alerts.log');
          g.activePane = 'editor';
          n.open('desk');
        },
        { primary: true, key: 'Enter' },
      );
    if (n.op === 3 && !n.discovered.has('still'))
      u.button(
        'photo',
        action,
        6,
        mid < 70 ? 'Camera ↗' : 'View lobby camera',
        () => {
          n.inspectPhoto();
          this.page = 0;
        },
        { primary: true, key: 'Enter' },
      );
    const cols = mid >= 100 ? 3 : 2,
      rows = Math.max(1, Math.floor((end - 14) / 9)),
      count = rows * cols;
    const pages = Math.max(1, Math.ceil(list.length / count)),
      go = (v: number) => (this.page = clamp(v, 0, pages - 1));
    go(this.page);
    const cw = Math.floor((mid - 6) / cols),
      ch = Math.floor((end - 14) / rows);
    if (pages > 1) u.pager('pins', mid - 18, 6, this.page, pages, go);
    u.wheel(2, 8, mid - 4, end - 14, (d) => go(this.page + d));
    const shown = list.slice(this.page * count, (this.page + 1) * count);
    const cards = shown.map((pin, i) => ({ pin, x: 3 + (i % cols) * cw, y: 8 + Math.floor(i / cols) * ch }));
    u.paint(2, 8, mid - 4, end - 14, (c, W, H) => {
      c.fillStyle = g.activeTheme.bg[BG.VOID];
      c.fillRect(0, 0, W, H);
      c.fillStyle = g.activeTheme.fg[FG.BORDER];
      for (let y = 3; y < H; y += 8) for (let x = 3; x < W; x += 8) c.fillRect(x, y, 1, 1);
      const thread = (l: string, r: string, color: string) => {
        const a = cards.find((v) => v.pin.id === l),
          b = cards.find((v) => v.pin.id === r);
        if (!a || !b) return;
        c.strokeStyle = color;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo((a.x - 1) * 4, (a.y - 8) * 8 + 3);
        c.lineTo((b.x - 1) * 4, (b.y - 8) * 8 + 3);
        c.stroke();
      };
      for (const [l, r] of n.data.links) thread(l, r, g.activeTheme.fg[FG.YELLOW]);
      if (a && b) thread(a, b, g.activeTheme.fg[FG.ACCENT]);
    });
    if (!cards.length)
      u.para(
        5,
        10,
        mid - 11,
        4,
        'The board is empty. Pin a file, terminal output or a message below.',
        FG.MUTED,
      );
    for (const { pin, x, y } of cards) {
      const id = 'pin:' + pin.id,
        rank = this.picked.indexOf(pin.id),
        chosen = rank >= 0;
      const color = chosen ? FG.ACCENT : u.hot(id) ? FG.CYAN : FG.BORDER;
      const label = (chosen ? '◆ ' + (rank + 1) : '◇') + '  OP ' + pad(pin.op);
      u.box(
        x,
        y + 1,
        cw - 2,
        ch - 1,
        label,
        chosen ? FG.ACCENT : FG.MUTED,
        color,
        chosen ? BG.SELECTION : BG.SURFACE,
      );
      u.text(x + 1, y, '●', chosen ? FG.ACCENT : FG.YELLOW);
      u.text(x + 2, y + 2, pin.label, FG.BRIGHT, cw - 6, undefined, true);
      if (pin.photo || pin.contact) this.photograph(u, pin, x + 2, y + 3, cw - 6, ch - 5);
      else u.para(x + 2, y + 3, cw - 6, ch - 5, pin.body, chosen ? FG.BRIGHT : FG.BODY);
      u.control(id, x, y, cw - 2, ch, () => this.pick(u, pin.id));
      u.button(
        'read:' + pin.id,
        x + cw - 11,
        y + ch - 2,
        'Read ↗',
        () => {
          this.enlarged = pin;
          if (pin.id === 'ticket') terminalSounds.dialogue.play('phone', 'maya_ticket');
          if (pin.id === 'cron') terminalSounds.dialogue.play('tape', 'architect_invite');
          this.show('inspect');
        },
        { fg: FG.CYAN },
      );
    }
    const toolbar = end - 5;
    let pos = u.button(
      'active',
      3,
      toolbar,
      '+ File',
      () => {
        const b = g.activeBuffer;
        if (b) n.clip(b.path, b.getContent());
        this.page = 0;
      },
      { disabled: !g.activeBuffer },
    );
    pos = u.button('terminal', pos, toolbar, '+ Terminal', () => {
      n.clip(
        'Terminal · ' + g.network.currentFrame.host,
        g.shellLines
          .slice(-10)
          .map((l) => l.text)
          .join('\n'),
      );
      this.page = 0;
    });
    u.button('message', pos, toolbar, '+ Message', () => this.show('message'), { disabled: !g.comms.length });
    const submit = () => {
      const text = this.note.getContent().trim();
      if (!text) return;
      n.clip('Field note · ' + Math.floor(n.seconds) + 's', text);
      this.note = new CodeBuffer('field', '');
      this.page = 0;
    };
    u.input('note', 4, end - 2, mid - 20, 1, this.note, 600, submit);
    if (!this.note.getContent() && !u.hot('note'))
      u.text(4, end - 2, 'Write a field note…', FG.MUTED, mid - 22, BG.VOID);
    u.button('add', mid - 14, end - 2, 'Pin note', submit, {
      disabled: !this.note.getContent().trim(),
      fg: FG.CYAN,
    });

    u.box(mid, 4, w - mid - 1, end - 4, 'CONNECT EVIDENCE');
    for (let i = 0; i < 2; i++) {
      const label = labels.get(this.picked[i] ?? '');
      u.text(
        x,
        6 + i * 2,
        (i ? '└─ ' : '◆  ') + (label ?? 'Choose an exhibit'),
        label ? FG.BRIGHT : FG.MUTED,
        rw,
      );
    }
    u.text(x, 7, '│', FG.ACCENT);
    u.button(
      'link',
      x,
      10,
      'Save connection',
      () => {
        if (a && b && n.link(a, b)) {
          n.report = '';
          n.notice = 'Connection saved.';
        }
      },
      { disabled: !ready, fg: FG.YELLOW },
    );
    u.button(
      'clear',
      x + 18,
      10,
      'Clear',
      () => {
        this.picked = [];
        n.report = n.notice = '';
      },
      { disabled: !a },
    );
    let next = 12;
    if (file && !state.flags.deduction) {
      for (const [i, theory] of file.findings.entries()) {
        u.button(
          'theory:' + i,
          x,
          next,
          i + 1 + ' ' + theory,
          () => {
            if (a && b) n.infer(a, b, i);
          },
          { key: String(i + 1), disabled: !ready, width: rw, fg: FG.CYAN },
        );
        next += 2;
      }
    }
    if (n.decoy) {
      u.button('trust', x, next, 'Accept memo', () => n.reviewDispatch(true));
      u.button('flag', x + 15, next, 'Flag as false', () => n.reviewDispatch(false), { fg: FG.YELLOW });
      next += 2;
    }
    const feedback =
      n.report ||
      n.notice ||
      (state.flags.deduction
        ? 'Finding accepted. Finish the remaining steps.'
        : ready
          ? 'Select a finding or save the connection.'
          : 'Pick two cards to compare their stories.');
    const info = u.para(x, next, rw, 4, feedback, n.report && !state.flags.deduction ? FG.YELLOW : FG.CYAN);
    next += info + 1;
    u.button('tasks', x, next, 'Objectives ↗', () => this.show('tasks'), { fg: FG.MUTED });
    next += 2;
    for (const obj of g.mission.objectives) {
      if (next >= end - 4) break;
      const done = obj.check(state);
      next += u.para(
        x,
        next,
        rw,
        end - 4 - next,
        (done ? '✓ ' : '□ ') + obj.label,
        done ? FG.GREEN : FG.BODY,
      );
    }
    u.button('return', x, end - 3, 'F10  Back to terminal', () => n.open('desk'), {
      width: rw,
      primary: true,
    });
    if (this.popup) this.overlay(u, labels);
  }

  private overlay(u: SceneUI, labels: Map<string, string>) {
    const { g, n } = u;
    const { x, y, w, h } = u.popup(78, 28, this.popup.toUpperCase(), () => this.dismiss());
    const page = (total: number) => {
      const count = Math.max(1, total);
      const go = (i: number) => (this.index = clamp(i, 0, count - 1));
      go(this.index);
      u.pager('page', x + w - 15, y + h - 1, this.index, count, go);
      u.wheel(x, y, w, h, (d) => go(this.index + d));
    };
    if (this.popup === 'inspect' && this.enlarged) {
      const p = this.enlarged;
      u.text(x, y, p.label, FG.CYAN, w);
      const hasPhoto = p.photo || p.contact;
      if (hasPhoto) this.photograph(u, p, x, y + 2, 58, 12);
      const rows = hasPhoto ? 7 : h - 5;
      const lines = wrapText(p.body, w);
      page(Math.ceil(lines.length / rows));
      lines
        .slice(this.index * rows, (this.index + 1) * rows)
        .forEach((l, i) => u.text(x, y + (hasPhoto ? 15 : 2) + i, l));
      u.button(
        'select',
        x,
        y + h - 1,
        this.picked.includes(p.id) ? 'Deselect' : 'Select exhibit',
        () => {
          this.pick(u, p.id);
          this.dismiss();
        },
        { primary: true },
      );
      if (p.id.startsWith('clip:'))
        u.button(
          'unpin',
          x + 21,
          y + h - 1,
          'Unpin',
          () => {
            n.removePin(p.id);
            this.dismiss();
          },
          { fg: FG.RED },
        );
    } else if (this.popup === 'message') {
      page(g.comms.length);
      const msg = g.comms[g.comms.length - 1 - this.index];
      if (!msg) return;
      u.text(x, y, msg.timestamp + ' · ' + msg.sender, FG.CYAN, w);
      u.para(x, y + 2, w, 18, msg.text, FG.BRIGHT);
      u.button(
        'pin-msg',
        x,
        y + h - 1,
        'Pin message',
        () => {
          n.clip(msg.timestamp + ' · ' + msg.sender, msg.text);
          this.page = 0;
          this.dismiss();
        },
        { primary: true },
      );
    } else if (this.popup === 'links') {
      const links = n.data.links.filter(([a, b]) => labels.has(a) && labels.has(b));
      page(Math.ceil(links.length / 7));
      if (!links.length) u.text(x, y, 'No connections saved yet.');
      links.slice(this.index * 7, this.index * 7 + 7).forEach((pair, i) => {
        const [l, r] = pair;
        u.button(
          'pair:' + i,
          x,
          y + i * 3,
          (labels.get(l) ?? '').slice(0, 25) + ' ── ' + (labels.get(r) ?? '').slice(0, 25),
          () => {
            this.all = true;
            this.picked = [l, r];
            this.dismiss();
          },
          { fg: FG.CYAN },
        );
        u.button(
          'delete:' + i,
          x + w - 10,
          y + i * 3,
          'Unlink',
          () => {
            n.data.links = n.data.links.filter((it) => it !== pair);
            g.persistSave();
          },
          { fg: FG.RED },
        );
      });
    } else {
      const lines = g.mission.objectives.flatMap((o) =>
        wrapText((o.check(g.getRuntimeState()) ? '✓ ' : '□ ') + o.label + '\n', w),
      );
      page(Math.ceil(lines.length / 21));
      lines.slice(this.index * 21, this.index * 21 + 21).forEach((line, i) => u.text(x, y + i, line));
    }
  }
}
