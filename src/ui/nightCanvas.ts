import { coda, hasCoda } from '../world/story';
import { lights } from '../world/state';
import { createApartment } from './apartment';
import type { AsciiFramebuffer } from '../tui/framebuffer';
import type { HitTestRegistry } from '../tui/hitTest';
import { FG, BG } from '../tui/palette';
import { terminalSounds } from '../audio/terminalSounds';
import type { NightShift } from '../game/night';
import { SceneUI, pad } from './sceneUI';
import { RoomScreen } from './roomScreen';
import { NetworkScreen } from './networkScreen';
import { BoardScreen } from './boardScreen';
import { ProgramsScreen } from './programsScreen';

const tabs = [
  ['room', 'F3', 'Apartment'],
  ['network', 'F4', 'Network'],
  ['case', 'F6', 'Evidence'],
  ['kit', 'F7', 'Programs'],
] as const;

export class NightCanvas {
  readonly ui: SceneUI;
  private room = new RoomScreen();
  private map = new NetworkScreen();
  private board = new BoardScreen();
  private programs = new ProgramsScreen();
  private session?: object;
  private scene = '';
  private rain = false;
  private codaArt?: ReturnType<typeof createApartment>;
  spatial = false;
  constructor(readonly n: NightShift) {
    this.ui = new SceneUI(n);
  }

  get active() {
    return this.n.show || hasCoda(this.n);
  }
  get needsAnimation() {
    if (hasCoda(this.n)) return true;
    return (
      this.active &&
      !this.n.game.crtSettings.reducedMotion &&
      (this.n.resolution || ['room', 'signal', 'network'].includes(this.n.view))
    );
  }
  sync() {
    const n = this.n,
      g = n.game;
    if (this.session !== g.network) {
      this.session = g.network;
      this.room = new RoomScreen();
      this.codaArt = undefined;
      this.board = new BoardScreen();
      this.map = new NetworkScreen();
      this.scene = '';
    }
    const scene = n.resolution ? 'result' : n.show ? n.view : 'desk';
    if (scene !== this.scene) {
      this.scene = scene;
      this.ui.reset();
      this.room.dismiss();
      this.programs.dismiss();
      this.board.dismiss();
      this.map.dismiss();
    }
    const rain = !this.spatial && ['room', 'signal', 'result'].includes(scene) && !g.save.soundMuted;
    if (rain !== this.rain) {
      this.rain = rain;
      terminalSounds.setRain(rain);
    }
  }
  gesture() {
    if (this.rain) terminalSounds.setRain(true);
  }
  dispose() {
    terminalSounds.setRain(false);
  }
  render(fb: AsciiFramebuffer, hits: HitTestRegistry, t: number, blink: boolean) {
    this.sync();
    const u = this.ui;
    u.begin(fb, hits, t, blink);
    if (hasCoda(this.n)) {
      const flat = this.n.game.save.apartment!;
      const [words, keys] = coda(this.n);
      const light = lights(flat);
      u.paint(1, 2, u.w - 2, u.h - 15, (ctx, W, H) => {
        this.codaArt ??= createApartment(this.n);
        ctx.drawImage(this.codaArt(u.time), 0, 0, W, H);
        ctx.fillStyle = 'rgba(0,8,15,' + (1 - light.reduce((a, b) => a + b) / 4) * 0.84 + ')';
        ctx.fillRect(0, 0, W, H);
      });
      u.text(2, 0, '4B   /   ILLUSTRATED VIEW   /   ' + this.n.game.mission.codeName, FG.CYAN);
      u.para(4, u.h - 11, u.w - 8, 4, words, FG.BRIGHT);
      u.para(4, u.h - 6, u.w - 8, 3, keys, FG.YELLOW);
      u.text(
        4,
        u.h - 2,
        'HOMES ' +
          (light[1] ? 'ON' : 'OFF') +
          '     RAIL ' +
          (light[0] ? 'ON' : 'OFF') +
          '     MERCY  RESERVE',
        FG.CYAN,
      );
      u.present();
      return;
    }
    this.chrome();
    if (this.n.resolution || this.n.view === 'handset' || this.n.view === 'signal' || this.n.view === 'room')
      this.room.draw(u, this.spatial);
    else if (this.n.view === 'case') this.board.draw(u);
    else if (this.n.view === 'network') this.map.draw(u);
    else this.programs.draw(u);
    u.present();
  }
  private chrome() {
    const u = this.ui,
      { w, h, g, n, fb } = u;
    const compact = w < 115;
    const campaign = () => {
      n.open('desk');
      g.executeExCommand('missions');
      g.markDirty();
    };
    fb.fillRect(0, 0, w, 1, BG.STATUS_BG);
    if (!n.resolution) {
      let x = u.button('campaign', 1, 0, 'DAEMON://ZERO', campaign, { primary: true, key: 'm' });
      for (const [view, k, title] of tabs) {
        const selected = n.view === view || (n.view === 'signal' && view === 'room');
        x = u.button(
          view,
          x,
          0,
          k + ' ' + (compact ? { room: 'Room', network: 'Map', case: 'Case', kit: 'Kit' }[view] : title),
          () => n.open(view),
          { active: selected, fg: selected ? FG.ACCENT : FG.BODY },
        );
      }
      u.button('audio', w - 26, 0, g.save.soundMuted ? 'SFX OFF' : '♪ Sound', () => g.toggleSound(), {
        fg: g.save.soundMuted ? FG.MUTED : FG.CYAN,
      });
      const desk =
        n.view === 'room'
          ? 'F3 Terminal'
          : n.view === 'signal' || n.view === 'handset'
            ? 'Terminal'
            : 'F10 Terminal';
      u.button('desk', w - 16, 0, desk, () => n.open('desk'), { width: 15 });
    } else u.text(2, 0, 'DAEMON://ZERO   /   TRANSMISSION RECEIVED', FG.GREEN);
    fb.drawRule(0, 1, w, FG.BORDER);
    const op = `${n.story ? 'ACT ' + g.mission.act + ' / ' + pad(n.op) : 'EXTRA'}  ${g.mission.codeName}`;
    u.text(2, 2, op, FG.BRIGHT, 34, undefined, true);
    const trace = Math.round(g.defense.trace),
      tone = trace >= 65 ? FG.RED : trace >= 30 ? FG.YELLOW : FG.GREEN;
    const state = `${n.clockLabel}  ·  TRACE ${trace}%`;
    u.text(w - 17 - state.length, 2, state, tone);
    fb.drawProgressBar(w - 15, 2, 13, trace / 100, tone);
    const right = w - 19 - state.length;
    if (n.hasClock && !n.live && !n.resolution && !g.missionCompleted) {
      u.button('go-live', right - 12, 2, 'F8 Go live', () => n.launch(), { fg: FG.YELLOW });
    }
    const info = n.pulseCue || n.monitorReadout;
    if (info && !n.resolution && right > 56) {
      const size = Math.min(info.length + 2, right - 36 - (n.hasClock && !n.live ? 14 : 0));
      if (size >= 8)
        u.button('telemetry', 36, 2, info, () => n.open(n.pulseCue ? 'desk' : 'kit'), {
          width: size,
          fg: n.pulseCue ? FG.YELLOW : FG.CYAN,
        });
    }
    fb.drawRule(0, h - 2, w, FG.BORDER);
    fb.fillRect(0, h - 1, w, 1, BG.STATUS_BG);
    const keys = n.resolution
      ? 'Enter Next operation    F10 Stay in terminal'
      : 'Tab / arrows Select   Enter Use   M Campaign';
    u.text(2, h - 1, keys, FG.MUTED);
    const rightLabel = n.resolution
      ? 'CASE CLOSED'
      : n.knock
        ? '●  AT THE DOOR   F3'
        : n.incoming
          ? '●  INCOMING   F3'
          : n.monitorReadout || 'K. VALE  /  NIGHT SHIFT';
    fb.drawAlignedText(50, h - 1, w - 52, rightLabel, 'right', n.knock ? FG.YELLOW : FG.CYAN);
  }
}
