import { home } from '../world/story';
import { CodeBuffer } from '../editor/codeBuffer';
import { capacity, parseWatch, type Program } from '../game/journal';
import { FG, BG } from '../tui/palette';
import { clamp, pad, type SceneUI } from './sceneUI';
import { wrapText } from '../tui/grid';

const defaultWatch = 'watch trace >= 30 every 2s';
export class ProgramsScreen {
  private name = new CodeBuffer('name', 'pulse.watch');
  private code = new CodeBuffer('draft', defaultWatch);
  private page = 0;
  private selected = '';
  private confirmation = '';
  private previewPage = 0;
  private dirty = false;
  private pending?: { name: string; source: string };
  dismiss() {
    this.confirmation = '';
    this.pending = undefined;
  }
  private draft(u: SceneUI, name: string, source: string) {
    if (this.dirty) {
      this.pending = { name, source };
      return;
    }
    this.name = new CodeBuffer('name', name);
    this.code = new CodeBuffer('draft', source);
    this.selected = this.confirmation = u.n.notice = '';
    u.edit('name');
    this.name.selectAll();
  }
  private save(u: SceneUI, start = false) {
    const n = u.n,
      name = this.name.getContent().trim();
    if (n.program(name) && this.confirmation !== 'replace:' + name) {
      this.confirmation = 'replace:' + name;
      return;
    }
    if (!n.archive(name, this.code.getContent())) return;
    if (start) n.monitor(name);
    this.dirty = false;
    this.confirmation = '';
    this.selected = name;
    this.page = this.previewPage = 0;
  }
  draw(u: SceneUI) {
    const { w, h, g, n, fb } = u;
    const end = h - 3,
      mid = Math.max(32, Math.floor(w * 0.32));
    const programs = n.data.programs,
      program = n.program(this.selected);
    const stride = h < 40 && n.data.monitors.length > 2 ? 1 : 2;
    const top = 10 + Math.max(1, n.data.monitors.length) * stride;
    const count = Math.floor((end - top - 5) / 2);
    const pages = Math.max(1, Math.ceil(programs.length / count));
    const go = (i: number) => (this.page = clamp(i, 0, pages - 1));
    go(this.page);
    const meter = (x: number, label: string, v: number, max: number) => {
      u.text(x, 6, `${label} ${v}/${max}`, FG.BRIGHT);
      fb.drawProgressBar(x + 10, 6, 14, v / max, v === max ? FG.YELLOW : FG.CYAN);
    };
    u.box(1, 4, w - 2, top - 5, 'BACKGROUND PROCESSES', FG.CYAN);
    meter(4, 'CPU', n.usage.cpu, capacity.cpu);
    meter(32, 'RAM', n.usage.ram, n.ramLimit);
    u.text(60, 6, `${n.data.monitors.length} RUNNING  /  ${n.monitorReadout || 'IDLE'}`, FG.GREEN, w - 65);
    if (!n.data.monitors.length)
      u.text(
        4,
        8,
        'Start a .watch rule to see live readings here. Rules resume across operations.',
        FG.MUTED,
        w - 8,
      );
    n.data.monitors.forEach((name, i) => {
      const sample = n.samples.get(name);
      const y = 8 + stride * i;
      u.text(4, y, (sample?.alert ? '! ' : '● ') + name, sample?.alert ? FG.YELLOW : FG.GREEN, 23);
      u.text(28, y, n.program(name)?.source ?? '', FG.BODY, 31);
      const history = sample?.history ?? [];
      const values = [...new Array<number>(Math.max(0, 24 - history.length)).fill(0), ...history];
      if (w > 112) fb.drawBrailleChart(60, y - stride + 1, w - 109, stride, values, FG.CYAN, BG.WELL);
      const flat = home(n);
      u.button(
        'route:' + name,
        Math.max(58, w - 47),
        y,
        flat.rule === name ? '→ ' + flat.output : 'Route',
        () => n.routeMonitor(name),
        { fg: FG.YELLOW },
      );
      if (flat.rule === name)
        u.button('test:' + name, Math.max(69, w - 34), y, 'Test', () => {
          n.notice = 'Preview · ' + name + ' → ' + flat.output;
          n.onOutput?.(name, true);
        });
      u.text(w - 21, y, String(sample?.value ?? '…'), FG.BRIGHT, 9);
      u.button('stop:' + name, w - 11, y, 'Stop', () => n.monitor(name), { fg: FG.RED });
    });
    u.box(1, top, mid - 2, end - top, 'SHELF  /  ' + programs.length);
    u.wheel(2, top + 1, mid - 4, end - top - 2, (d) => go(this.page + d));
    if (!programs.length)
      u.para(
        4,
        top + 3,
        mid - 8,
        8,
        'Finish an operation to keep your script here. Or save your own program on the right.',
        FG.MUTED,
      );
    programs.slice(this.page * count, (this.page + 1) * count).forEach((p, i) => {
      const active = n.data.monitors.includes(p.name);
      u.button(
        'program:' + p.name,
        3,
        top + 2 + 2 * i,
        (active ? '● ' : '') + pad(p.op) + '  ' + p.name,
        () => {
          this.selected = p.name;
          this.confirmation = n.notice = '';
          this.previewPage = 0;
        },
        { width: mid - 6, active: p.name === this.selected, fg: active ? FG.GREEN : FG.BODY },
      );
    });
    if (pages > 1) u.pager('programs', 3, end - 3, this.page, pages, go);
    if (program)
      u.button('draft', mid - 14, end - 3, 'Draft ↗', () => {
        this.selected = this.confirmation = n.notice = '';
      });
    u.box(
      mid,
      top,
      w - mid - 1,
      end - top,
      program
        ? 'PROGRAM  /  ' + program.name
        : 'WORKBENCH  /  ' + (this.dirty ? 'UNSAVED DRAFT' : 'LOCAL COPY'),
      FG.ACCENT,
    );
    const x = mid + 2,
      rw = w - mid - 5;
    let pos = u.button('monitor', x, top + 2, 'New monitor', () =>
      this.draft(u, 'pulse.watch', defaultWatch),
    );
    pos = u.button('script', pos, top + 2, 'New script', () =>
      this.draft(u, 'notebook.ts', 'export function double(n: number) {\n  return n * 2;\n}'),
    );
    u.button(
      'copy',
      pos,
      top + 2,
      'Copy active buffer',
      () => {
        const b = g.activeBuffer;
        if (b) this.draft(u, b.path.split('/').pop()!, b.getContent());
      },
      { disabled: !g.activeBuffer },
    );
    if (program) this.preview(u, program, x, top + 4, rw, end);
    else this.editor(u, x, top + 4, rw, end);
    if (n.notice) u.text(x, end - 2, n.notice, FG.CYAN, rw);
    if (this.pending) {
      const p = u.popup(62, 11, 'UNSAVED DRAFT', () => (this.pending = undefined));
      u.para(
        p.x,
        p.y,
        p.w,
        3,
        'Replace the unsaved workbench draft with ' + this.pending.name + '?',
        FG.YELLOW,
      );
      u.button(
        'replace',
        p.x,
        p.y + 5,
        'Replace draft',
        () => {
          const pending = this.pending!;
          this.dirty = false;
          this.pending = undefined;
          this.draft(u, pending.name, pending.source);
        },
        { fg: FG.YELLOW },
      );
      u.button('cancel', p.x + 20, p.y + 5, 'Keep draft', () => (this.pending = undefined));
    }
  }
  private editor(u: SceneUI, x: number, y: number, w: number, end: number) {
    const name = this.name.getContent().trim(),
      watch = name.endsWith('.watch');
    const rule = watch ? parseWatch(this.code.getContent()) : null;
    const change = () => {
      this.confirmation = u.n.notice = '';
      this.dirty = true;
    };
    u.text(x, y, 'NAME', FG.MUTED);
    u.input('name', x + 6, y, w - 6, 1, this.name, 69, () => u.edit('code'), change);
    const codeH = Math.max(1, end - y - 11);
    u.text(x, y + 2, 'SOURCE   /   Ctrl+S save   ·   Tab next field', FG.MUTED, w);
    u.input('code', x, y + 3, w, codeH, this.code, 64000, () => this.save(u), change);
    const example = rule
      ? `Cost ${rule.cpu} CPU / ${rule.ram} RAM. Sample every ${rule.period}s.`
      : 'Example · ' + defaultWatch;
    u.para(
      x,
      end - 8,
      w,
      3,
      watch
        ? 'watch trace / packets / leaks / streak / evidence / seconds   >=, <= or ==   N every 1s–10s. ' +
            example
        : 'Use .ts, .sh or .sieve. Open a copy in the terminal to run it. Only .watch rules run in the background.',
      FG.MUTED,
    );
    const pos = u.button(
      'save',
      x,
      end - 4,
      this.confirmation === 'replace:' + name ? 'Confirm replacement' : 'Save to shelf',
      () => this.save(u),
      { primary: true },
    );
    if (rule && !u.n.program(name))
      u.button('start', pos, end - 4, 'Save & start', () => this.save(u, true), { fg: FG.GREEN });
  }
  private preview(u: SceneUI, p: Program, x: number, y: number, w: number, end: number) {
    const { n } = u,
      watch = p.name.endsWith('.watch'),
      running = n.data.monitors.includes(p.name);
    const rows = end - y - 8,
      lines = wrapText(p.source, w - 2);
    const pages = Math.max(1, Math.ceil(lines.length / rows)),
      go = (v: number) => (this.previewPage = clamp(v, 0, pages - 1));
    go(this.previewPage);
    u.fb.fillRect(x, y, w, rows, BG.VOID);
    lines
      .slice(rows * this.previewPage, rows * (this.previewPage + 1))
      .forEach((line, i) => u.text(x + 1, y + i, line, FG.BODY, w - 2));
    u.wheel(x, y, w, rows, (d) => go(this.previewPage + d));
    if (pages > 1) u.pager('source', x + w - 15, end - 7, this.previewPage, pages, go);
    u.button('open', x, end - 6, 'Open copy ↗', () => n.useProgram(p.name), { primary: true, key: 'Enter' });
    u.button('edit', x + 15, end - 6, 'Edit', () => this.draft(u, p.name, p.source));
    if (watch)
      u.button('toggle', x + 24, end - 6, running ? 'Stop' : 'Start', () => n.monitor(p.name), {
        fg: FG.GREEN,
      });
    else
      u.button('insert', x + 24, end - 6, 'Insert at cursor', () => n.useProgram(p.name, true), {
        fg: FG.CYAN,
      });
    const remove = this.confirmation === 'remove:' + p.name;
    u.button(
      'remove',
      x,
      end - 4,
      remove ? 'Confirm removal' : 'Remove',
      () => {
        if (remove) {
          n.removeProgram(p.name);
          this.confirmation = this.selected = '';
        } else this.confirmation = 'remove:' + p.name;
      },
      { fg: FG.RED },
    );
  }
}
