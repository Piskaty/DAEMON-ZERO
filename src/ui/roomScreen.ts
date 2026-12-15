import { home, coffee, sip, civic, tuneRadio, missing, pin, clock as storyClock } from '../world/story';
import { cassette, hearMessage } from '../audio/storyDialogue';
import { adjustBlinds, adjustLight, stations } from '../world/state';
import { CodeBuffer } from '../editor/codeBuffer';
import { terminalSounds } from '../audio/terminalSounds';
import { cases, nightLines } from '../game/investigation';
import { FG, BG } from '../tui/palette';
import { formatSignalMeter } from '../tui/portraits';

import { createApartment } from './apartment';
import { evidencePhoto, portrait } from './sceneArt';
import { clamp, type SceneUI } from './sceneUI';

export class RoomScreen {
  private detail: '' | 'door' | 'inbox' | 'call' | 'drawer' | 'draft' | 'objects' = '';
  private message = 0;
  private drawCity?: ReturnType<typeof createApartment>;
  private lighting = '';
  private draft = new CodeBuffer('reply', '');
  private lastTyped = 0;
  private lastGhost = 0;
  private notes: number[] = [];
  private changedAt = 0;
  private echo: number[] = [];
  private suffix = ' …already made the decision.';

  dismiss() {
    if (this.detail === 'call' || this.detail === 'inbox') terminalSounds.dialogue.stop();
    this.detail = '';
  }
  draw(u: SceneUI, spatial = false) {
    const { w, h, n, g } = u,
      op = n.op,
      signal = n.view === 'signal',
      result = n.resolution;
    const top = 4,
      base = h - 3,
      roomH = clamp(Math.round(w * 0.16), Math.floor((h - 8) * 0.5), h - (signal || result ? 22 : 21));
    const dialogue = top + roomH + 1;
    const clock =
      op === 9
        ? n.seconds < 2 && !n.data.choices.clock && !signal
          ? '01:17'
          : '04:17'
        : (g.mission.openingComms[0]?.timestamp.slice(0, 5) ?? '02:14');
    const caption =
      spatial && result
        ? 'ARCHIVE    /    ' + g.mission.codeName
        : op === 9
          ? clock === '01:17'
            ? 'LAST SEEN'
            : '3 HOURS MISSING'
          : n.view === 'handset'
            ? 'HANDSET   /   4B'
            : '4B   /   ILLUSTRATED';
    const illuminated = String(n.offline) + op;
    if (spatial) {
      // On the handset show the real recent conversation and retained evidence.
      // Keep the illustrated room for the alternate renderer.
      u.box(1, top, w - 2, roomH, result ? 'FILED EVIDENCE' : 'HANDSET   /   RECENT', FG.MUTED);
      const rows = Math.floor((roomH - 3) / 3);
      const pinned = n.visiblePins.filter((p) => p.op === op);
      const messages =
        result && pinned.length
          ? pinned.map((p) => ({ sender: p.label, text: p.body, timestamp: clock }))
          : g.comms;
      messages
        .slice(-rows)
        .reverse()
        .forEach((m, i) => {
          const y = top + 3 + i * 3;
          u.text(4, y, m.timestamp.slice(0, 5), FG.MUTED);
          u.text(12, y, m.sender, FG.CYAN, 22);
          u.para(36, y, w - 40, 2, m.text, FG.BRIGHT);
        });
    } else
      u.paint(1, top, w - 2, roomH, (ctx, W, H) => {
        if (!this.drawCity || this.lighting !== illuminated) {
          this.lighting = illuminated;
          this.drawCity = createApartment(n);
        }
        const city = this.drawCity(u.time);
        const ratio = Math.max(W / city.width, H / city.height);
        const aw = Math.round(city.width * ratio),
          ah = Math.round(city.height * ratio);
        // Keep Kieran, the blinking handset and the neon sign visible on wider displays.
        if (aw > W * 1.1 || ah > H * 1.22) ctx.drawImage(city, 0, 0, W, H);
        else ctx.drawImage(city, Math.floor((W - aw) * 0.66), Math.floor((H - ah) * 0.6), aw, ah);
        const shade = ctx.createLinearGradient(0, 0, 0, H);
        shade.addColorStop(0, '#03060a66');
        shade.addColorStop(0.26, '#00000000');
        shade.addColorStop(0.78, '#00000000');
        shade.addColorStop(1, '#03060b99');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, W, H);
        if (n.offline) {
          ctx.fillStyle = '#ff623c44';
          ctx.fillRect(0, Math.floor(u.time / 23) % H, W, 1);
        }
      });
    const clockText = `${clock} AM  /  ${caption}`;
    if (!result && !signal && [9, 12].includes(op))
      u.button('clock', 3, top + 1, clockText, () => n.checkClock(), { fg: FG.YELLOW });
    else u.text(3, top + 1, ' ' + clockText + ' ', FG.BRIGHT, Math.min(64, w - 32), BG.STATUS_BG);
    const status = n.offline ? '× NO CARRIER' : g.defense.trace >= 40 ? '◆ PATROL NEARBY' : '● LINK UP';
    u.text(
      w - 5 - status.length,
      top + 1,
      ' ' + status + ' ',
      n.offline || g.defense.trace >= 40 ? FG.RED : FG.GREEN,
      20,
      BG.STATUS_BG,
    );
    if (!spatial && !signal && !result) {
      const hotspot = (id: string, label: string, x: number, y: number, run: () => void, color: number) => {
        const col = clamp(Math.round(w * x - label.length / 2), 2, w - label.length - 5),
          row = top + Math.floor(roomH * y);
        const hot = u.hot(id);
        const len = u.text(
          col,
          row,
          ' ' + label + ' ',
          hot ? FG.INVERT_FG : color,
          label.length + 2,
          hot ? BG.BRIGHT : BG.STATUS_BG,
          true,
        );
        const width = id === 'monitor' ? Math.round(w * 0.22) : id === 'drawer' ? Math.round(w * 0.15) : len;
        const height =
          id === 'monitor' ? Math.round(roomH * 0.35) : id === 'handset' ? Math.round(roomH * 0.24) : 3;
        u.control(id, col - Math.floor((width - len) / 2), row - 1, width, height, run);
      };
      hotspot('monitor', '▸ Terminal', 0.56, 0.43, () => n.open('desk'), FG.BRIGHT);
      hotspot(
        'handset',
        n.incoming ? '◆ Incoming' : '◇ Phone',
        0.88,
        0.63,
        () => {
          if (n.incoming) {
            n.pickUp();
            this.detail = 'call';
          } else if (n.hasSignal) n.open('signal');
          else this.readMessage(u, 0);
        },
        n.incoming && u.blink ? FG.BRIGHT : FG.CYAN,
      );
      if (n.story && op >= 9)
        hotspot(
          'drawer',
          '▾ Drawer',
          0.46,
          0.86,
          () => {
            n.drawer();
            this.detail = 'drawer';
          },
          FG.YELLOW,
        );
      if (n.knock) hotspot('door', '! Knock', 0.9, 0.32, () => (this.detail = 'door'), FG.YELLOW);
    }
    if (!spatial && !result && !signal) {
      const f = home(n);
      const y = top + roomH - 2;
      const x = u.button('objects', 3, y, '4B Objects', () => (this.detail = 'objects'), { key: 'o' });
      const change = (key: string) => {
        if (key === 'q') adjustBlinds(f);
        else adjustLight(f, key === 'z' ? -1 : 1);
        g.persistSave();
      };
      const next = u.button('blinds', x, y, 'Q Blinds', () => change('q'), { key: 'q' });
      u.button('dim', next, y, 'Z -', () => change('z'), { key: 'z' });
      u.button('brighten', next + 6, y, 'X +', () => change('x'), { key: 'x' });
      u.text(next + 12, y, f.roomLight + '%', FG.BRIGHT);
    }
    if (this.detail === 'objects' && (result || signal)) this.dismiss();
    if (result) this.resolution(u, dialogue, base);
    else if (signal) this.signal(u, dialogue, base);
    else this.call(u, dialogue, base);
    if (this.detail === 'call' && n.call) {
      const [name, words] = n.call;
      const { x, y, w } = u.popup(70, 20, 'PRIVATE LINE  /  ' + clock, () => this.dismiss());
      portrait(u, x, y, name, 22, 11);
      const color = name === 'Maya' ? FG.CYAN : FG.MAGENTA;
      u.text(x + 25, y + 1, name.toUpperCase() + '    ' + formatSignalMeter(5, u.time, false), color);
      u.para(x + 25, y + 3, w - 26, 7, words, FG.BRIGHT);
      this.replies(u, x, y + 13);
    }
    if (this.detail === 'drawer') {
      const { x, y, w } = u.popup(72, 25, 'BOTTOM DRAWER  /  CLARA', () => this.dismiss());
      evidencePhoto(u, x, y, w, 14, false);
      u.para(x, y + 15, w, 3, n.notice, FG.BRIGHT);
      u.button('close-drawer', x, y + 19, 'Enter  Close drawer', () => this.dismiss(), {
        primary: true,
        key: 'Enter',
      });
      u.text(x + 26, y + 19, '◆ Filed in evidence', FG.CYAN);
    }
    if (this.detail === 'objects') {
      const { x, y, w } = u.popup(78, 26, '4B   /   OBJECTS', () => this.dismiss());
      const f = home(n);
      const actions: [string, () => string][] = [
        ['Coffee maker', () => coffee(f, 'counter', storyClock(n))],
        ['Mug at desk', () => coffee(f, 'desk', storyClock(n))],
        ['Mug on sill', () => coffee(f, 'sill', storyClock(n))],
        ['Sip', () => sip(f)],
        ['Lamp', () => ((f.lamp = !f.lamp) ? 'Lamp on' : 'Lamp off')],
        ['Blinds', () => 'Blinds   ' + adjustBlinds(f)],
        ['Radio', () => tuneRadio(n) || stations[f.radio]!],
        ['Headphones', () => ((f.phones = !f.phones) ? 'Headphones on' : 'Room speakers')],
        [
          'Cassette',
          () => {
            cassette(n);
            return pin(
              n,
              'Cassette ' + n.op,
              f.delivery === 'tape'
                ? 'The courier. Then my own voice, inside the room.'
                : n.op >= 9
                  ? missing(n)
                  : 'A train under the scheduled broadcast. The sign still read SERVICE SUSPENDED.',
            );
          },
        ],
        ['Look outside', () => pin(n, 'View ' + n.op, civic(n))],
        [
          'Rest',
          () =>
            n.live ? 'The line is still live.' : 'The drum downstairs goes quiet. Rain against the awning.',
        ],
        [
          'Photo',
          () => {
            n.inspectPhoto();
            return n.notice || 'Clara and me on the East platform.';
          },
        ],
      ];
      actions.forEach(([label, run], i) =>
        u.button('object' + i, x + (i % 3) * 23, y + 1 + Math.floor(i / 3) * 3, label, () => {
          n.notice = run();
          g.persistSave();
          n.update();
        }),
      );
      u.para(x, y + 14, w, 6, n.notice, FG.BRIGHT);
    }
    if (this.detail === 'draft') this.ghost(u);
    if (this.detail === 'inbox') this.inbox(u);
    if (this.detail === 'door') this.door(u);
  }
  private replies(u: SceneUI, x: number, y: number) {
    const reply = (second: boolean) => {
      this.dismiss();
      u.n.reply(second);
    };
    const call = u.n.call!;
    const next = u.button('reply1', x, y, '1  ' + call[2], () => reply(false), { key: '1', primary: true });
    u.button('reply2', next, y, '2  ' + call[3], () => reply(true), { key: '2' });
  }
  private call(u: SceneUI, top: number, end: number) {
    const { n, g, w } = u,
      op = n.op,
      call = n.call;
    const mid = Math.floor(w * 0.56);
    const self =
      n.notice &&
      (n.notice.startsWith('A photo') ||
        n.notice.startsWith('The clock') ||
        n.notice.startsWith('A handwritten'));
    const who = self
      ? 'Kieran'
      : (n.incoming || n.notice === call?.[4]) && call
        ? call[0]
        : g.mission.psychGlitch && op !== 9
          ? 'ARCHITECT'
          : 'Kieran';
    const fg =
      who === 'ARCHITECT' ? FG.ACCENT : who === 'Nadia' ? FG.MAGENTA : who === 'Maya' ? FG.CYAN : FG.BODY;
    const words = n.notice || (n.incoming ? call![1] : (nightLines[op] ?? g.mission.title));
    const label =
      who === 'Kieran'
        ? 'KIERAN VALE  /  LOCAL'
        : who.toUpperCase() + '  /  ' + (who === 'ARCHITECT' ? '0x00' : 'PRIVATE LINE');
    const y = top + 2;
    u.box(1, top, mid - 2, end - top, '01  /  ' + (n.incoming ? 'INCOMING CALL' : 'PRIVATE CHANNEL'), fg);
    portrait(u, 3, y, who);
    u.text(19, y, label, fg, mid - 22, undefined, true);
    u.para(19, y + 2, mid - 22, 5, words, FG.BRIGHT);
    const actions = top + 9;
    if (n.incoming) {
      this.replies(u, 4, actions);
    } else {
      u.button(
        'messages',
        4,
        actions,
        n.hasSignal ? '1  Sound check' : '1  Read messages',
        () => {
          if (n.hasSignal) n.open('signal');
          else this.readMessage(u, 0);
        },
        { key: '1', fg: FG.CYAN },
      );
    }
    if (n.knock)
      u.button('answerDoor', 4, actions + 2, 'Answer the door', () => (this.detail = 'door'), {
        fg: FG.YELLOW,
      });
    else if (op === 12)
      u.button(
        'echo',
        4,
        actions + 2,
        'Read the altered copy ↗',
        () => {
          g.openFileInEditor('localhost', '/home/kvale/ops/echo.ts');
          g.activePane = 'editor';
          n.open('desk');
        },
        { fg: FG.ACCENT },
      );
    else if (op === 17 && !n.data.choices.echo) {
      u.button('draft', 4, actions + 2, 'Draft a reply to yourself', () => this.detailReply(u), {
        fg: FG.YELLOW,
      });
    } else if (end - top >= 13) {
      u.text(4, end - 2, 'SIGNAL  ' + formatSignalMeter(5, u.time, who === 'ARCHITECT'), fg);
      u.fb.drawBrailleChart(
        20,
        end - 3,
        mid - 24,
        2,
        Array.from(
          { length: 64 },
          (_, i) =>
            0.5 + 0.31 * Math.sin(i * 0.48 + u.time * 0.004) * Math.sin(i * 0.23) + 0.12 * Math.sin(i * 3),
        ),
        fg,
        BG.WELL,
        1,
      );
    }
    u.box(mid, top, w - mid - 1, end - top, n.hasClock ? '02  /  LINE STATUS' : '02  /  CURRENT LEAD');
    const col = mid + 3,
      width = w - mid - 7;
    const heading = cases[op]?.question ?? g.mission.title;
    const lines = u.para(col, y, width, 2, heading, FG.BRIGHT);
    const state = g.getRuntimeState();
    const lead =
      cases[op] || n.hasSignal || n.hasClock
        ? n.lead
        : (g.mission.objectives.find((o) => !o.optional && !o.check(state))?.label ?? g.mission.brief);
    u.para(col, y + lines + 1, width, Math.min(4, end - y - lines - 5), lead ?? g.mission.brief);
    const next = u.button('enter-terminal', col, end - 4, 'Enter  Terminal', () => n.open('desk'), {
      key: 'Enter',
      primary: !n.incoming,
    });
    u.button(
      'lead',
      next,
      end - 4,
      n.hasClock ? 'F4 Plan route' : 'F6 Case board',
      () => n.open(n.hasClock ? 'network' : 'case'),
      { fg: FG.CYAN },
    );
    const goals = g.mission.objectives.filter((o) => !o.optional);
    const count = goals.filter((o) => o.check(state)).length;
    u.text(col, end - 2, `${count}/${goals.length} OBJECTIVES`, FG.MUTED);
    u.fb.drawProgressBar(col + 16, end - 2, width - 16, count / Math.max(1, goals.length), FG.ACCENT);
  }
  private detailReply(u: SceneUI) {
    this.detail = 'draft';
    u.edit('ghost');
  }
  private ghost(u: SceneUI) {
    const { n, g } = u;
    const { x, y, w } = u.popup(68, 14, 'UNSENT  /  kvale → kvale', () => this.dismiss());
    u.text(x, y, 'Draft a reply to yourself', FG.MUTED);
    const text = this.draft.getContent().trim();
    const length = text
      ? u.motion
        ? clamp(Math.floor((u.time - this.lastTyped) / 64), 0, this.suffix.length)
        : this.suffix.length
      : 0;
    if (length !== this.lastGhost && length % 3 === 0) terminalSounds.play('key');
    this.lastGhost = length;
    const complete = () => {
      if (!text || length < this.suffix.length) return;
      n.data.choices.echo = 'sent';
      n.notice = text + this.suffix;
      n.message('kvale (you)', n.notice, 'architect_ghost', 'speak');
      this.dismiss();
      g.persistSave();
      n.update();
    };
    u.input('ghost', x, y + 2, w, 1, this.draft, 55, complete, () => (this.lastTyped = performance.now()));
    if (text) {
      u.text(x, y + 4, 'ARCHITECT  /  autocomplete', FG.ACCENT);
      u.para(x, y + 5, w, 2, text + this.suffix.slice(0, length), FG.BRIGHT);
      u.button('complete', x, y + 8, 'Accept suggestion', complete, {
        disabled: length !== this.suffix.length,
        primary: true,
      });
    }
  }
  private readMessage(u: SceneUI, index: number) {
    const next = clamp(index, 0, u.g.comms.length - 1);
    if (this.detail === 'inbox' && this.message === next) return;
    this.detail = 'inbox';
    this.message = next;
    hearMessage(u.g.comms.at(-1 - this.message));
  }
  private inbox(u: SceneUI) {
    const { x, y, w, h } = u.popup(76, 20, 'HANDSET  /  MESSAGES', () => this.dismiss());
    const messages = u.g.comms;
    const show = (i: number) => this.readMessage(u, i);
    const msg = messages[messages.length - 1 - this.message];
    if (!msg) {
      u.text(x, y, 'No messages yet.');
      return;
    }
    u.text(x, y, msg.sender + '  /  ' + msg.timestamp, FG.CYAN, w);
    u.para(x, y + 2, w, 9, msg.text, FG.BRIGHT);
    u.button('pin-message', x, y + h - 2, '+ Pin to board', () => {
      u.n.clip(msg.sender, msg.text);
      this.detail = '';
    });
    u.pager('msg', x + w - 15, y + h - 2, this.message, messages.length, show);
    u.wheel(x, y, w, h, (d) => show(this.message + d));
  }
  private door(u: SceneUI) {
    const { x, y, w } = u.popup(64, 14, 'APARTMENT 4B  /  LANDING', () => (this.detail = ''));
    u.para(x, y, w, 3, 'Three knocks, then two. Someone’s on the landing. The chain is still on.', FG.YELLOW);
    for (const [i, answer] of ['Open the door', 'Stay quiet'].entries())
      u.button(
        'door' + i,
        x + i * 25,
        y + 6,
        i + 1 + '  ' + answer,
        () => {
          this.detail = '';
          u.n.answerDoor(!i);
        },
        { key: String(i + 1), primary: !i },
      );
  }
  private resolution(u: SceneUI, top: number, end: number) {
    const { n, g, w } = u,
      d = g.debrief!,
      told = n.data.choices.signal === 'maya';
    const words: Record<number, string> = {
      1: 'Four seconds. That’s all they needed. I opened the gateway for you.',
      2: 'Kieran, why is Clara’s name in a message addressed to you?',
      3: 'My badge just turned green. I owe you a coffee. Actually, two.',
      9: told
        ? 'Stay on the line. I’m coming up. Don’t touch the other keyboard.'
        : 'Thanks for keeping our secret. Now open the drawer.',
    };
    const arch = n.hasSignal && !told;
    const mid = Math.floor(w * 0.46);
    u.box(1, top, mid - 1, end - top, 'OPERATION COMPLETE', FG.GREEN);
    portrait(u, 3, top + 2, arch ? 'ARCHITECT' : 'Maya', 12, 6);
    u.text(17, top + 2, arch ? 'ARCHITECT' : 'MAYA LIN', arch ? FG.ACCENT : FG.CYAN);
    u.para(17, top + 4, mid - 19, 5, words[n.op] ?? g.mission.title, FG.BRIGHT);
    u.text(
      3,
      end - 4,
      `${d.rank} · ${d.elapsedSec}s · Peak ${d.maxTrace}% · Hints ${d.hintsUsed}`,
      FG.GREEN,
      mid - 5,
    );
    u.button(
      'next',
      3,
      end - 2,
      'Enter Next operation',
      () => {
        if (d.nextMissionId) g.loadMission(d.nextMissionId);
      },
      { key: 'Enter', primary: true },
    );
    u.button('stay', 26, end - 2, 'Stay in shell', () => {
      g.modal = 'none';
      n.open('desk');
    });
    u.box(mid + 1, top, w - mid - 2, end - top, 'DEBRIEF  /  ' + d.mission.codeName);
    u.para(mid + 4, top + 2, w - mid - 8, end - top - 3, d.mission.debriefLines.join('\n\n'), FG.BRIGHT);
  }
  private signal(u: SceneUI, top: number, end: number) {
    const { n, w } = u;
    if (this.notes !== n.notes) {
      this.notes = n.notes;
      this.changedAt = u.time;
      if (n.offline || n.signalSolved || !n.notes.length) this.echo = [];
    }
    if (!n.offline && !n.signalSolved && (!u.motion || u.time - this.changedAt >= 125)) this.echo = n.notes;
    const count = n.notes.length,
      found = n.offline && count > 0,
      done = n.signalSolved,
      tell = n.data.choices.signal === 'maya';
    const words = done
      ? tell
        ? 'That came from inside your apartment. Stay on the line. I’m coming up.'
        : 'Good. Open the bottom drawer, Kieran. The one you taped shut.'
      : found
        ? 'You can stop playing now, Kieran.'
        : n.offline
          ? 'Cable disconnected. Run the same sound check.'
          : count >= 2
            ? 'Zero milliseconds? F3 to reach the right speaker, or C to pull its cable.'
            : count
              ? 'Hang on. Play another one.'
              : 'Play a few notes, Kieran. I want to check the delay on this call.';
    const who = done ? (tell ? 'Maya' : 'ARCHITECT') : found ? 'ARCHITECT' : n.offline ? 'Kieran' : 'Maya';
    u.box(1, top, w - 2, end - top, '04:17  /  LOOPBACK TEST', FG.CYAN);
    u.text(4, top + 2, who.toUpperCase(), who === 'ARCHITECT' ? FG.ACCENT : FG.CYAN);
    u.para(17, top + 2, w - 21, 2, words, FG.BRIGHT);
    for (const [i, line] of ['LOCAL', 'MAYA', 'ARCHITECT'].entries()) {
      const y = top + 5 + i * 2,
        fg = [FG.BRIGHT, FG.CYAN, FG.ACCENT][i]!;
      const pattern = i === 1 ? this.echo : n.notes;
      u.text(4, y, line, fg);
      const width = w - 34;
      // A note occupies one division. The echo stays empty until the return signal arrives.
      u.paint(17, y - 1, width, 2, (ctx, W, H) => {
        const palette = u.g.activeTheme;
        const color = palette.fg[fg];
        ctx.fillStyle = palette.bg[BG.WELL];
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = palette.fg[FG.BORDER];
        for (let x = 0; x < W; x += 4) ctx.fillRect(x, H / 2, 1, 1);
        for (let j = 0; j <= 8; j++) ctx.fillRect(Math.floor((j * W) / 8), 2, 1, H - 4);
        ctx.fillStyle = color;
        let last = H / 2;
        for (let x = 0; x < (pattern.length * W) / 8; x++) {
          const phase = (x / W) * 8,
            index = Math.floor(phase),
            t = phase - index;
          const note = pattern[index]!;
          const amp = Math.sin(t * Math.PI) * Math.sin(t * (note + 1) * Math.PI * 2);
          const point = Math.round(H / 2 + amp * (H / 2 - 2));
          ctx.fillRect(x, Math.min(point, last), 1, Math.abs(point - last) + 1);
          last = point;
        }
        if (pattern.length && u.motion) {
          const x = Math.floor((u.time / 8) % W);
          ctx.fillStyle = color + '55';
          ctx.fillRect(x, 1, 1, H - 2);
        }
      });
      const readout =
        i === 1 && (n.offline || done)
          ? done && tell
            ? 'DM OPEN'
            : 'OFFLINE'
          : pattern.length
            ? i === 0
              ? pattern.map((v) => 'ASD'[v]).join('')
              : i === 1
                ? '+125 ms'
                : '+0 ms'
            : n.offline
              ? '—'
              : 'READY';
      u.text(w - 14, y, readout, fg);
    }
    const y = end - 3;
    if (!done) {
      for (const [i, label] of ['A  ▁', 'S  ▄', 'D  █'].entries())
        u.button('note' + i, 4 + i * 8, y, label, () => n.sound(i), { key: label[0], fg: FG.CYAN });
      if (!n.offline)
        u.button('cable', w - 26, y, 'C  Pull cable', () => n.cable(), {
          key: 'c',
          disabled: !count,
          primary: true,
        });
      if (found) {
        u.button('tell', w - 55, y, '1 Reconnect & tell Maya', () => n.decide('maya'), {
          key: '1',
          primary: true,
        });
        u.button('quiet', w - 28, y, '2 Keep it quiet', () => n.decide('quiet'), { key: '2' });
      }
    } else
      u.button('timeline', 4, y, 'Reconstruct timeline ↗', () => n.open('desk'), {
        primary: true,
        key: 'Enter',
      });
    u.button('back', w - 9, y, 'Room', () => n.open('room'));
  }
}
