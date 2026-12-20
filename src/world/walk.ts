import { Storm } from './frameUniforms';
import type { GpuProfiler } from '../render/gpuProfiler';
import { glState } from '../render/glState';
import { carryInto, CarryMotion } from './carry';
import { doorView, Peephole, behindLens } from './peephole';
import { Preparation } from './prepare';
import { WalkMotion } from './motion';
import { FramePacing } from './pacing';
import type { GameEngine } from '../game/store';
import { lofiMusic } from '../audio/lofiEngine';
import { terminalSounds } from '../audio/terminalSounds';
import { cassette, hearMessage } from '../audio/storyDialogue';
import {
  type Pose,
  type Vec,
  type Target,
  bearings,
  direction,
  add,
  scale,
  clamp,
  range,
  chair,
  chairAngle,
  chairSeat,
  chairBack,
  headset,
  headsetAngle,
  restingChair,
  approach,
  tubePull,
  start,
  pick,
  desk,
  deskAngle,
  forward,
  seat,
  focus,
  speaker,
  speakerJack,
  tween,
} from './space';
import { Soundscape } from './sound';
import { pin, missing, delivery, tuneRadio, hasCoda, coda, codaKey, coffee, sip, clock, witness } from './story';
import { nightLines } from '../game/investigation';
import {
  adjustBlinds,
  adjustLight,
  advance,
  apartment,
  stations,
  locations,
  lights,
  trains,
  type Place,
} from './state';
import { BG, FG } from '../tui/palette';
import { caption, font, panel } from '../ui/hud';
import type { HudFrame } from '../render/types';
import { type Frame, Renderer4B, ScenePrograms } from './renderer';

function target(id: string, center: Vec, size: Vec, reach = 1.6, angle = 0): Target {
  return { id, center, size, reach, angle };
}
export const targets = [
  target('maker', [-3.624, 1.164, 0.865], [0.694, 0.552, 0.42]),
  target('counter', [-3.596, 0.99, 0.43], [0.644, 0.2, 0.401]),
  target('desk', desk(-0.742, 0.866, 0.156), [0.194, 0.153, 0.177], 1.61, deskAngle),
  target('sill', [-0.66, 0.645, -2.77], [0.689, 0.185, 0.294]),
  target('bed', [-2.664, 0.562, 2.214], [2.318, 0.54, 1.341]),
  target('tape', [-1.249, 1.199, 2.037], [0.317, 0.241, 0.374]),
  target('clock', [-1.249, 1.225, 2.622], [0.324, 0.257, 0.368]),
  target('board', [3.9, 1.957, 0.477], [0.28, 1.241, 2.386], 1.97),
  target('photo', [3.822, 1.872, 0.48], [0.207, 0.378, 0.667], 1.95),
  target('radio', [3.587, 1.229, -0.315], [0.415, 0.352, 0.691]),
  target('door', [2.811, 1.206, 2.884], [1.271, 2.386, 0.253]),
  target('fuse', [3.776, 1.647, 2.867], [0.411, 0.588, 0.33]),
  target('drawer', desk(0.98, 0.31, 0.464), [0.514, 0.562, 0.169], 1.86, deskAngle),
  target('plug', desk(1.048, 0.94, 0.012), [0.222, 0.285, 0.19], 1.79, deskAngle),
  target('feed', desk(0.749, 1.246, -0.079), [0.479, 0.615, 0.169], 1.88, deskAngle),
  target(
    'phones',
    restingChair(headset[0], headset[1] + 0.056, headset[2]),
    [0.269, 0.254, 0.132],
    1.46,
    deskAngle + chairAngle + headsetAngle,
  ),
  target('lamp', desk(-0.787, 1.18, 0.08), [0.48, 0.88, 0.42], 1.68, deskAngle),
  target('phone', desk(-0.556, 0.864, 0.367), [0.25, 0.17, 0.29], 1.57, deskAngle),
  target('terminal', desk(0, 0.935, 0.01), [0.86, 0.97, 0.51], 1.92, deskAngle),
  { ...chairSeat, id: 'sit', reach: 1.7 },
  { ...chairBack, id: 'sit', reach: 1.7 },
  target('blinds', [0.89, 1.99, -2.712], [0.19, 1.23, 0.19]),
  target('window', [0, 1.79, -2.978], [8, 2.52, 0.092], 1.48),
  target('rest', [-2.89, 0.59, -2.14], [0.84, 1.27, 0.81]),
];
const verbs: Record<string, string> = {
  maker: 'Make coffee',
  counter: 'Counter',
  desk: 'Mug',
  sill: 'Window sill',
  tape: 'Play cassette',
  clock: 'Check clock',
  bed: 'Lie down',
  board: 'Review evidence',
  photo: 'Turn photo over',
  radio: 'Tune radio',
  door: 'Look through peephole',
  fuse: 'Read meter',
  drawer: 'Slide bottom drawer',
  plug: 'Check speaker line',
  feed: 'Monitor rules',
  phones: 'Wear headphones',
  lamp: 'Switch desk light',
  phone: 'Pick up handset',
  terminal: 'Use terminal',
  sit: 'Sit down',
  blinds: 'Adjust blinds',
  window: 'Look through the glass',
  rest: 'Sit by the radiator',
};
export class Walk {
  gpu?: Renderer4B;
  private session?: object;
  private pose = start();
  private from = chair();
  private returnTo?: Pose;
  private before?: Pose;
  private keys = new Set<string>();
  private stickX = 0;
  private stickZ = 0;
  touchMode = false;
  private captions = { header: '', title: '', hit: '' };
  private dragging = false;
  private moved = 0;
  private held = false;
  private ignored = new Set<string>();
  private roomSound = new Soundscape();
  private drawerOpen = false;
  private lastSeat?: Pose;
  private get paused() {
    return this.g.modal === 'help' && (this.g.night.view === 'room' || this.loopback);
  }
  private panel = '';
  private choice = '';
  private action: 'peek' | 'door' | 'inbox' | 'drawer' | 'reply' | 'close' = 'close';
  private inbox = 0;
  private sleeping = false;
  private presenting = false;
  private after = 0;
  private since = 0;
  private delay = 0;
  private pulling?: { from: Pose; at: number };
  private echo: number[] = [];
  private delayed: { at: number; notes: number[] }[] = [];
  private get loopback() {
    return this.g.night.view === 'signal' && this.g.night.hasSignal && !this.epilogue;
  }
  private pull() {
    const n = this.g.night;
    if (!n.notes.length || n.offline || n.signalSolved || this.pulling) return;
    n.open('signal');
    this.blur();
    this.returnTo = { ...speaker(), eye: desk(0.902, 1.52, 1.045), pitch: -0.47 };
    this.pulling = { from: this.pose, at: this.s.time };
  }
  private testUntil = 0;
  private motion = new WalkMotion();
  private tapped = new Set<string>();
  private previewTime = 0;
  mouseLook: 'locked' | 'pending' | 'drag' = 'drag';

  private seenTrain = false;
  private failed?: WebGL2RenderingContext;
  private resting = 0;
  private place?: Pose;
  private get epilogue() {
    return hasCoda(this.g.night);
  }
  gesture() {
    this.roomSound.unlock();
  }
  private show(text: string, choice = 'Right click / F10   Close', action: Walk['action'] = 'close') {
    this.action = action;
    this.panel = text;
    this.choice = choice;
    this.blur();
  }
  private dismiss() {
    if (this.panel) terminalSounds.dialogue.stop();
    this.panel = this.choice = '';
    this.keys.clear();
  }
  private output = (name: string, test: boolean) => {
    const s = this.s;
    const device = s.output === 'lamp' && (!s.lamp || lights(s)[3] === 0) ? 'pager' : s.output;
    this.notice((test ? 'TEST   /   ' : '') + name + '   →   ' + device);
    if (test) this.testUntil = s.time + 2;

    if (device === 'pager') {
      this.roomSound.play('buzz');
      this.roomSound.play('buzz', undefined, 0.29);
    }
    this.g.night.alert = (test ? 'TEST   /   ' : '') + name + '   →   ' + device;
  };

  private wasDesk = false;
  private wasActive = false;
  private t = 0;
  private dir = 0;
  private seated = false;
  private stop = false;
  private hidden = false;
  private ring = false;
  stats = false;
  private profiler?: GpuProfiler;
  private ui = document.createElement('canvas');
  private previous = {
    touch: false, theme: '', dpr: 0, w: 0, h: 0, header: '', hint: '', title: '',
    hidden: false, paused: false, dir: 0, over: false, dot: false, loop: '',
  };
  private hud = { pixels: this.ui, changed: false };
  private message = '';
  private until = 0;
  private prep?: Preparation;
  private compiling?: ScenePrograms;
  private pace = new FramePacing();
  private elapsed = 0;
  private lastSave = 0;
  private guide() {
    const n = this.g.night;
    const site = bearings[n.bearing];
    if (!site || this.epilogue || this.dir || this.panel) return '';
    const turn = direction(this.pose, site.point);

    return site.name + '   /   ' + (turn || 'Straight ahead') + '    ·    F10   Clear';
  }
  private perf = '';
  private carryMotion = new CarryMotion();
  private sipAt = -5;
  private viewer?: Peephole;
  private viewerNote = '';
  private f: Frame = {
    storm: new Storm(),
    mug: [...locations.counter],
    grip: 0,
    lag: [0, 0, 0],
    turn: 0,
    elbow: [0, 0, 0],
    reach: 0,
    peek: 0,
    visitor: 0,
    pullIn: 0,
    tip: 0,
    cord: 0,
    since: 0,
    pose: this.pose,
    focus: 0,
    slide: 0,
    swivel: 0,
    wear: 0,
    drawer: 0,
    plug: 0,
    slats: 0,
    lamp: 1,
    roomLight: 1,
    alert: 0,
    patch: [0, 0, 0],
    wipe: 0,
    office: 0,
    off: false,
    bed: 0,
    fixed: 0,
    dawn: 0,
    scale: 1,
  };
  constructor(private g: GameEngine) {
    this.g.night.onOutput = this.output;
    window.addEventListener('keyup', this.up);
    window.addEventListener('blur', this.blur);
    window.addEventListener('pagehide', this.persist);
  }
  get s() {
    return (this.g.save.apartment ??= apartment());
  }
  get active() {
    return (
      !!this.gpu &&
      (this.paused ||
        this.epilogue ||
        (this.g.modal === 'none' && (this.g.night.view === 'room' || this.loopback)))
    );
  }
  get loading() {
    return (
      !!this.prep &&
      !this.prep.failed &&
      (this.epilogue || (this.g.modal === 'none' && (this.g.night.view === 'room' || this.loopback)))
    );
  }
  get canCapture() {
    return (
      (this.active || this.loading) &&
      !this.paused &&
      // Reading a note, resting and the peephole use in-world controls.
      // Keep mouse capture through them. look() already guards the camera.
      !this.loopback &&
      !this.pulling &&
      (this.dir <= 0 || this.stop) &&
      !this.epilogue
    );
  }
  get escapeInUse() {
    return !!(
      this.paused ||
      this.panel ||
      this.dir ||
      this.loopback ||
      this.before ||
      this.g.night.bearing >= 0 ||
      (this.epilogue && (this.s.phase === 'armed' || this.t === 2.05))
    );
  }
  get moving() {
    return !!this.dir;
  }
  get focusing() {
    return this.f.focus > 0 && !this.f.off;
  }
  get touchState() {
    return {
      ...this.captions,
      paused: this.paused,
      panel: this.panel ? this.action : null,
      seated: this.seated,
      resting: !!this.before,
      atMonitor: this.t === 2.05,
      direction: this.dir,
      stopping: this.stop,
      loopback: this.loopback,
      pulling: !!this.pulling,
      learning: this.elapsed < 14,
    };
  }
  setStick(x: number, z: number) {
    this.stickX = x;
    this.stickZ = z;
  }
  swipe(dx: number, dy: number, shortSide: number) {
    const speed = (2.6 * this.s.sensitivity) / Math.max(300, shortSide);
    this.look(dx * speed, -dy * speed);
  }
  private get hit() {
    return pick(this.pose, targets);
  }
  private persist = () => this.g.persistSave();
  private up = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
    this.ignored.delete(e.code);
    if (e.key === 'Enter' || e.key.toLowerCase() === 'e') this.held = false;
  };
  blur = () => {
    this.keys.clear();
    this.setStick(0, 0);
    this.dragging = this.held = false;
    this.tapped.clear();
    this.ignored.clear();
    this.motion.reset();
  };
  private notice(text: string, duration = 4) {
    this.message = text;
    this.until = this.s.time + duration;
  }
  private approach(stopAtSeat = false) {
    if (this.dir) return;
    this.place = undefined;
    this.resting = 0;
    this.before = undefined;
    this.sleeping = false;
    this.lastSeat = this.seated ? this.pose : undefined;
    if (!this.seated) {
      this.from = this.pose;
      this.t = 0;
    } else {
      this.t = 1.22;
      this.from = chair();
    }
    this.dir = 1;
    this.stop = stopAtSeat && !this.seated;
    this.seated = false;
    this.blur();
  }
  private stand() {
    this.lastSeat = this.seated ? this.pose : undefined;
    this.from = chair();
    this.t = this.seated ? 1.28 : 2.05;
    this.seated = false;
    this.dir = -1;
    this.stop = false;
    this.blur();
  }
  private look(x: number, y: number) {
    if (this.viewer && !this.paused && this.active) return this.viewer.look(x, y);
    if (this.paused || this.panel || this.pulling || this.dir || !this.active || this.t === 2.05) return;
    this.motion.look(x, y);
  }
  down(_e: MouseEvent) {
    this.gesture();
    if (!this.active) return false;
    if (this.paused || (this.panel && !this.viewer) || this.pulling) return true;
    this.dragging = !document.pointerLockElement;
    this.moved = 0;
    if (document.pointerLockElement) this.use(this.hit);
    return true;
  }
  move(e: MouseEvent) {
    if (!this.active) return false;
    if (this.dragging || document.pointerLockElement) {
      this.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      const k = 0.0026 * this.s.sensitivity;
      this.look(e.movementX * k, -e.movementY * k);
    }
    return true;
  }
  release() {
    if (this.active && this.dragging && this.moved < 5 && !document.pointerLockElement && !this.pulling)
      this.use(this.hit);
    this.dragging = false;
  }
  key(e: KeyboardEvent) {
    this.gesture();
    if (e.repeat && this.ignored.has(e.code)) return true;
    const k = e.key.toLowerCase(),
      n = this.g.night,
      s = this.s;
    if (this.loading) return false;
    if (!this.active) {
      if (this.epilogue) {
        if (!e.repeat) codaKey(n, k);
        return true;
      }
      return false;
    }
    if (this.paused) {
      if (!e.repeat && ['escape', 'enter', 'f1', 'pause'].includes(k)) {
        this.g.modal = 'none';
        this.g.markDirty();
      }
      return true;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || ['f5', 'f12'].includes(k)) return false;
    lofiMusic.unlockFromGesture();
    if (e.repeat || (this.held && ['e', 'enter'].includes(k))) return true;
    this.ignored.add(e.code);
    if (this.viewer) {
      if (this.viewer.leaving) return true;
      if ((k === '1' || k === '2') && n.knock && this.action === 'door') {
        n.answerDoor(k === '1');
        this.viewerNote = n.notice;
        this.viewer.leaving = true;
      } else if (['escape', 'e', 'enter', ' '].includes(k)) this.viewer.leaving = true;
      else this.keys.add(k);
      return true;
    }
    if (this.panel) {
      if (k === 'x' && n.op === 12 && this.action === 'drawer') {
        this.dismiss();
        this.g.openFileInEditor('localhost', '/home/kvale/ops/echo.ts');
        this.g.activePane = 'editor';
        this.approach();
      } else if (k === 'escape' || k === 'enter') this.dismiss();
      else if (this.action === 'reply' && (k === '1' || k === '2')) {
        this.dismiss();
        n.reply(k === '2');
        this.notice(n.call?.[4] ?? '', 7);
      } else if (this.action === 'inbox') {
        if (k === 'n') {
          this.dismiss();
          this.inbox = (this.inbox + 1) % Math.max(1, this.g.comms.length);
          this.use('phone');
        }
        if (k === 'k') {
          this.notice(pin(n, 'Handset ' + this.g.comms.length + ' / ' + this.inbox, this.panel));
          this.dismiss();
        }
      }
      return true;
    }
    if (this.dir) {
      if (k === ' ' || k === 'escape') {
        this.stop = true;
        if (this.t > 1.23) this.dir = -1;
        else if (this.dir < 0) this.dir = 1;
      }
      return true;
    }
    if (k === 'escape' && n.bearing >= 0) {
      n.bearing = -1;
      return true;
    }
    if (this.loopback) {
      if (this.pulling) return true;
      if (k === 'escape' || k === 'f3') {
        if (this.returnTo) {
          this.pose = this.returnTo;
          this.returnTo = undefined;
        }
        n.open('room');
        return true;
      }
      if (k === 'c' || (k === 'e' && this.hit === 'plug')) {
        this.pull();
        return true;
      }
      if (k === 'enter' && n.signalSolved) {
        n.open('room');
        this.approach();
        return true;
      }
      if (k === '1' || k === '2') {
        n.decide(k === '1' ? 'maya' : 'quiet');
        return true;
      }
      if (['a', 's', 'd'].includes(k)) {
        n.sound('asd'.indexOf(k));
        if (!n.offline && !n.signalSolved) this.delayed.push({ notes: n.notes, at: s.time + 0.125 });
        return true;
      }
      if (!['h', 'f9', 'v', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)) return true;
    }
    if (this.epilogue) {
      if (k === 'b' && (n.op === 3 || n.op === 12)) {
        if (this.t === 2.05) {
          this.t = 0;
          this.pose = chair();
        }
        this.use('bed');
        return true;
      }
      if (codaKey(n, k)) {
        if (k === 'k') this.notice('11F   /   Witness saved to F6');
        return true;
      }
      if (k === 'o' && n.op === 18 && s.morning === 'phase-zero') {
        this.f.off = !this.f.off;
        this.roomSound.play('relay');
        return true;
      }
      if (k === 'f3' || (k === 'escape' && this.t === 2.05)) {
        if (this.t === 2.05) this.stand();
        else this.approach();
        return true;
      }
      if (
        k === 'm' ||
        k === 'enter' ||
        (k === 'escape' && !this.before && !this.seated) ||
        ['f4', 'f6', 'f7', 'f8'].includes(k)
      )
        return true;
    }
    if (k === '?' || k === '/') {
      this.show(
        '4B   /   ' +
          clock(n) +
          '   ·   ' +
          n.game.mission.codeName +
          '    ' +
          (n.lead ?? nightLines[n.op] ?? ''),
        'WASD Move   ·   Mouse or arrows Look   ·   E Use   ·   F3 Desk   ·   Right click or F10 Back / Settings   ·   G Quality   ·   P Capture mouse   ·   [ ] Speed   ·   + − FOV   ·   I Instant sit   ·   . Dot   ·   J Call   ·   U Handset   ·   C Sip   ·   B Bed   ·   Q Blinds   ·   Z / X Dim / brighten   ·   L Desk lamp   ·   R Radio   ·   H HUD   ·   V Sound   ·   M Campaign',
      );
      return true;
    }
    if (k === 'b') {
      this.use('bed');
      return true;
    }
    if (k === 'u' && !this.epilogue) {
      this.blur();
      n.open('handset');
      return true;
    }
    if (k === 'r') {
      this.use('radio');
      return true;
    }
    if (k === 'c') {
      if (s.cup === 'hand' && (s.time - this.sipAt < 1.85 || this.f.grip < 0.68)) return true;
      if (s.sips && s.cup === 'hand') this.sipAt = s.time;
      this.notice(sip(s));
      this.persist();
      this.roomSound.play('cup');
      return true;
    }
    if (k === 'j') {
      this.use('phone');
      return true;
    }
    if (k === 'z' || k === 'x') {
      adjustLight(s, k === 'z' ? -1 : 1);
      this.notice('Room light   ' + s.roomLight + '%', 1.65);
      this.persist();
      return true;
    }
    if (k === 'q') {
      this.use('blinds');
      return true;
    }
    if (k === 'k' && n.op === 1 && this.seenTrain && !s.platform) {
      this.notice(
        pin(n, 'Metro East', 'SERVICE SUSPENDED. A train crossed the east platform while the sign was lit.'),
      );
      return true;
    }
    if (['f4', 'f6', 'f7', 'f8'].includes(k)) {
      this.blur();
      return false;
    }
    if (k === 'f9') {
      this.stats = !this.stats;
      this.perf = 'Measuring frame times…';
    } else if (k === 'g') {
      this.pace.setEconomy((s.economy = !s.economy));
      this.persist();
      this.notice(this.pace.scale === 1 ? 'Full quality' : 'Lower render cost   /   Native text');
    } else if (k === 'h') this.hidden = !this.hidden;
    else if (k === 'f3' || k === 'enter') {
      this.held = true;
      this.approach();
    } else if (k === 'escape' || (k === ' ' && this.seated)) {
      if (this.before) {
        this.pose = this.before;
        this.before = undefined;
        this.sleeping = false;
        this.place = undefined;
      } else if (this.seated) this.stand();
    } else if (k === 'e') {
      this.held = true;
      this.use(this.hit);
    } else if (k === 'l') this.use('lamp');
    else if (k === 'm') {
      n.open('desk');
      this.g.executeExCommand('missions');
    } else if (k === 'v') {
      this.g.toggleSound();
      this.notice(this.g.save.soundMuted ? 'Sound off' : 'Sound on');
    } else if (k === '+' || k === '=' || k === '-') {
      s.fov = clamp(s.fov + (k === '-' ? 2 : -2), 44, 82);
      this.notice('Field of view   ' + s.fov + '°');
    } else if (k === '[' || k === ']') {
      s.sensitivity = clamp(s.sensitivity + (k === '[' ? -0.125 : 0.125), 0.25, 3);
      this.notice('Look speed   ' + s.sensitivity.toFixed(2));
    } else if (k === 'i') {
      s.instant = !s.instant;
      this.notice(s.instant ? 'Instant seating' : 'Animated seating');
    } else if (k === '.') s.dot = !s.dot;
    else if (k === '1' || k === '2') {
      if (n.incoming && !this.epilogue) {
        n.reply(k === '2');
        this.notice(n.call?.[4] ?? '');
      }
    } else {
      this.keys.add(k);
      // A quick tap can finish between two animation frames.
      this.tapped.add(k);
    }
    return true;
  }
  private use(id: string) {
    if (this.dir || this.panel || this.t === 2.05 || (this.loopback && id !== 'plug')) return;
    const s = this.s,
      n = this.g.night;
    switch (id) {
      case 'lamp':
        s.lamp = !s.lamp;
        this.roomSound.play('switch');
        break;
      case 'phone': {
        if (this.epilogue && n.op === 11) {
          terminalSounds.dialogue.play('phone', 'nadia_landline');
          this.notice(pin(n, 'Landline', 'Nadia   /   The relay comes back to 4B. Right under your floor.'));
          break;
        }
        if (this.epilogue && s.phase === 'armed') {
          codaKey(n, 'enter');
          break;
        }
        if (n.incoming && !this.epilogue) {
          const [name, text, a, b] = n.call!;
          n.pickUp();
          this.show(name + '   /   ' + text, 'Reply   1   ' + a + '     2   ' + b, 'reply');
          break;
        }
        if (n.hasSignal && !n.signalSolved && !this.epilogue) {
          n.open('signal');
          break;
        }
        if (n.op === 17 && !this.epilogue && !n.data.choices.echo) {
          n.open('handset');
          break;
        }
        const msg = this.g.comms.at(-1 - this.inbox);
        hearMessage(msg);
        if (msg)
          this.show(
            msg.sender + '    ' + msg.timestamp + '   /   ' + msg.text,
            'N   Next message     K   Pin     F10   Close',
            'inbox',
          );
        break;
      }
      case 'maker':
      case 'counter':
      case 'sill':
      case 'desk': {
        if (s.cup === 'counter' && s.sips && s.time - s.poured < 1.61) {
          this.notice('Filling the cup…');
          break;
        }
        if ((this.f.grip > 0 && this.f.grip < 1) || this.f.tip > 0.01) break;
        const at = (id === 'maker' ? 'counter' : id) as Place;
        const picked = coffee(s, at, clock(n));
        this.notice(picked);
        this.roomSound.play('cup', locations[at], s.cup === at ? 0.26 : 0);
        break;
      }
      case 'sit':
      case 'terminal':
        this.approach(id === 'sit');
        break;
      case 'blinds':
        this.notice('Window blinds   ' + adjustBlinds(s), 1.65);
        this.delay = s.time + 0.87;
        this.roomSound.play('tap', [0.9, 1.5, -2.7]);
        break;
      case 'window': {
        this.f.wipe = 1;
        this.f.patch = add(
          this.pose.eye,
          scale(forward(this.pose), (-3 - this.pose.eye[2]) / forward(this.pose)[2]),
        );
        const report = witness(n);
        if (report) this.notice(report);
        else if (n.op === 1 && this.seenTrain && !s.platform)
          this.notice(
            pin(
              n,
              'Metro East',
              'SERVICE SUSPENDED. A train crossed the east platform while the sign was lit.',
            ),
          );
        else if (n.op === 7)
          this.notice(pin(n, 'Mercy', 'The roof sign is still on. Clara’s trust is in the ledger.'));
        else if (n.op === 10)
          this.notice(
            pin(n, 'Twin towers', 'The same office opens again every six seconds. One sequence is a loop.'),
          );
        else
          this.notice(
            s.platform ? 'Metro East    /    02:21   Arriving' : 'Metro East    /    SERVICE SUSPENDED',
          );
        break;
      }
      case 'bed':
      case 'rest': {
        if (n.live && !this.g.missionCompleted && id === 'bed') {
          this.notice('The line is live. Finish the operation first.');
          break;
        }
        this.blur();
        this.before ??= this.pose;
        this.seated = false;
        this.t = 0;
        this.sleeping = id === 'bed';
        this.place = this.sleeping
          ? { eye: [-3.117, 1.014, 1.873], yaw: 0.874, pitch: 0.115 }
          : { eye: [-2.89, 1.22, -2.09], yaw: 0.63, pitch: -0.09 };
        this.resting = 0.76;
        if (this.sleeping && this.epilogue && (n.op === 3 || n.op === 12)) codaKey(n, 'b');
        break;
      }
      case 'door':
        this.viewer = new Peephole(this.pose);
        this.viewerNote = '';
        this.show('Stairwell   /   4', 'E   Step back     Arrows   Look', 'peek');
        this.roomSound.play('switch', [2.814, 1.53, 2.77], 0.26);
        break;
      case 'drawer':
        this.drawerOpen = !this.drawerOpen;
        if (n.op < 9) {
          this.drawerOpen = false;
          this.notice('Taped shut. Two dates in Clara’s handwriting.');
          break;
        }
        if (this.drawerOpen) {
          n.drawer();
          this.notice(n.notice);
        }
        if (n.op === 12 && this.drawerOpen && !this.epilogue) {
          this.show(
            n.notice + '   /   The file on the label is ~/ops/echo.ts.',
            'X   Inspect copy      F10   Close',
            'drawer',
          );
        }
        break;
      case 'clock':
        n.checkClock();
        this.show(
          n.op === 9
            ? pin(n, 'Missing hours', missing(n))
            : clock(n) + '   /   Last coffee   ' + (s.stamp || 'No brew recorded'),
        );
        break;
      case 'fuse':
        this.show(
          pin(
            n,
            'Continuity Lease',
            'HELION   /   A district is in service when any commercial display on its circuit remains illuminated. Mercy is exempt.',
          ),
        );
        break;
      case 'tape': {
        cassette(n);
        for (const delay of [0, 0.28, 0.817, 1.09]) this.roomSound.play('tape', [-1.26, 1.2, 2.05], delay);
        const text =
          s.delivery === 'tape'
            ? 'The courier. Then my own voice, inside the room.'
            : n.op === 2
              ? 'Two bursts, five minutes apart. Same gap as the scheduled message.'
              : n.op === 3
                ? 'Two short buzzes. A pause. Same as the vending strip in Maya’s lobby photo.'
                : n.op >= 9
                  ? missing(n)
                  : 'Side A   /   Washer seven rattles. A train. Somebody closes a window.';
        this.show(pin(n, 'Cassette ' + n.op, text));
        break;
      }
      case 'radio': {
        const words = tuneRadio(n);
        this.roomSound.play('switch', [3.5, 1.3, -0.6]);
        this.notice(stations[s.radio] + '   ' + words, 7);
        break;
      }
      case 'phones':
        s.phones = !s.phones;
        this.notice(s.phones ? 'Headphones on' : 'Room speakers');
        break;
      case 'photo':
        n.inspectPhoto();
        if (n.op !== 3 && n.op !== 4) terminalSounds.dialogue.play('room', 'clara_photo');
        this.show(
          pin(
            n,
            'Photo ' + n.op,
            n.op === 3
              ? 'The lobby, 02:10. Two coffees and the failing strip light. Play the bedside cassette.'
              : n.op === 4
                ? 'Vanguard team, 2019. Vance is standing behind Clara.'
                : 'Clara and me on the East platform. “You owe me one ride.”',
          ),
        );
        break;
      case 'board':
      case 'feed':
        if (!this.epilogue) n.open(id === 'board' ? 'case' : 'kit');
        else this.notice(n.monitorReadout || 'Filed in the journal.');
        break;
      case 'plug':
        if (n.hasSignal && !this.epilogue) {
          if (!n.notes.length || n.signalSolved || n.offline) n.open('signal');
          else this.pull();
        } else this.notice('Speaker return   /   Local line connected');
        break;
      default:
        if (this.seated) this.approach();
    }
    this.persist();
  }
  private walk(dt: number) {
    if (this.panel || this.pulling || this.t === 2.05) return;
    const k = (key: string) => Number(this.keys.has(key) || this.tapped.has(key));
    this.pose = this.motion.advance(
      this.pose,
      {
        strafe: k('d') - k('a') + this.stickX,
        forward: k('w') - k('s') - this.stickZ,
        turn: k('arrowright') - k('arrowleft'),
        tilt: k('arrowup') - k('arrowdown'),
        hurry: !!k('shift'),
      },
      dt,
      !this.seated && !this.before && !this.loopback,
      this.g.crtSettings.reducedMotion,
      () => this.roomSound.play('step', this.pose.eye),
    );
    this.tapped.clear();
  }
  resize(previousPixels: number, pixels: number) {
    this.pace.resize(previousPixels, pixels);
    if (this.stats) this.perf = 'Measuring frame times…';
  }
  // Start the independent geometry job as soon as the renderer is
  // attached. The first animation callback can queue shaders concurrently.
  prepare() {
    return this.prep ??= new Preparation();
  }
  update(gl: WebGL2RenderingContext | null, ms: number, menu: 'title' | 'settings' | null = null, profiler?: GpuProfiler) {
    this.profiler = profiler;
    const g = this.g,
      n = g.night,
      s = this.s;
    if (this.gpu && this.gpu.g !== gl) {
      this.blur();
      this.gpu.dispose();
      this.gpu = undefined;
    }
    const c = this.epilogue;
    if (this.compiling && gl !== this.compiling.g) this.cancelLoad();
    if (gl && !this.gpu && gl !== this.failed) {
      try {
        const prep = this.prepare();
        const shaders = (this.compiling ??= new ScenePrograms(gl));
        if (prep.failed) {
          this.failed = gl;
          this.cancelLoad();
        } else if (prep.scene && (n.view === 'room' || this.loopback || c) && shaders.ready()) {
          this.gpu = new Renderer4B(gl, shaders, prep.scene, prep.label);
          this.compiling = undefined; // renderer owns the programs from here on
          this.cancelLoad();
          this.previous.w = -1;
          this.failed = undefined;
        }
      } catch (error) {
        console.error('Apartment unavailable. Using the illustrated room.', error);
        this.failed = gl;
        this.cancelLoad();
        glState(gl).bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    }
    if (this.session !== g.network) {
      this.session = g.network;
      n.bearing = -1;
      this.wasDesk = false;
      this.t = this.dir = 0;
      this.pose = start(gl ? gl.drawingBufferWidth / gl.drawingBufferHeight : undefined);
      this.seated = false;
      this.before = undefined;
      this.elapsed = 0;
      this.blur();
      this.place = undefined;
      this.sleeping = this.presenting = this.seenTrain = this.drawerOpen = false;
      this.ring = false;
      this.after = 0;
      this.inbox = this.until = this.delay = 0;
      this.pulling = this.returnTo = undefined;
      this.echo = [];
      this.delayed = [];
      this.f.off = false;
      this.f.dawn = 0;
      this.dismiss();
      this.viewer = undefined;
      this.f.visitor = this.f.peek = this.f.pullIn = 0;
      this.f.pose = this.pose;
      this.sipAt = -5;
      this.f.focus = this.f.swivel = this.f.slide = 0;
      this.f.wear = Number(s.phones);
      this.f.grip = s.cup === 'hand' ? 1 : 0;
      this.f.tip = 0;
      carryInto(this.f, this.pose, s, this.f.grip, 0, 0, 0, true);
      this.f.lamp = Number(s.lamp);
      this.f.roomLight = s.roomLight / 100;
      this.f.slats = s.blinds;
    }
    // Preview the slats while paused without advancing story or weather.
    const blend = menu || g.crtSettings.reducedMotion ? 1 : Math.min(1, ms * 0.007);
    this.f.slats += (s.blinds - this.f.slats) * blend;
    this.f.roomLight += (s.roomLight / 100 - this.f.roomLight) * blend;
    this.pace.setEconomy(s.economy);
    if (menu) {
      // A phone can rotate before Start. Keep the chosen shot as the
      // playable camera and leave a returning player's view untouched.
      if (gl && menu === 'title' && !s.used && s.time === 0)
        this.pose = this.f.pose = start(gl.drawingBufferWidth / gl.drawingBufferHeight);
      // Only weather and passing trains move under the title. No rescue
      // timers, calls, brewing or saved story state advance behind a menu.
      if (menu === 'title' && this.active && !document.hidden && !g.crtSettings.reducedMotion) {
        this.pace.observe(ms);
        this.previewTime += Math.min(0.08, ms / 1000);
      }
      this.roomSound.update(
        this.f.storm.advance(s.seed, s.time + this.previewTime, g.crtSettings.reducedMotion),
        this.pose,
        s,
        !this.active,
        g.save.soundMuted || document.hidden || !this.gpu,
        this.f.off,
        false,
      );
      return this.active;
    }
    // Carry the arriving service through Start without changing the
    // mission clock or moving the train on a restored save.
    if (s.time === 0 && s.phase === 'idle' && this.previewTime) s.rail = (s.rail + this.previewTime) % 63;
    this.previewTime = 0;
    if (n.view !== 'room' || c) n.bearing = -1;
    const dt = document.hidden || this.paused ? 0 : Math.min(0.08, ms / 1000);
    if (g.modal === 'none' || g.modal === 'debrief' || g.modal === 'ending') {
      if (advance(s, dt) || Math.abs(s.time - this.lastSave) > 20) {
        this.persist();
        this.lastSave = s.time;
      }
    }
    if (n.incoming && n.seconds > 1.92 && n.seconds < 5 && !this.ring) {
      this.ring = true;
      this.roomSound.play('buzz', desk(-0.55, 0.82, 0.35));
      this.roomSound.play('buzz', desk(-0.55, 0.82, 0.35), 0.37);
    }
    if (c && !this.presenting) {
      this.presenting = true;
      this.after = 0;
      this.since = 0;
      this.dismiss();
      if (!this.wasActive && this.wasDesk) {
        this.t = 2.05;
        this.pose = focus();
        this.dir = 0;
      }
      if (n.op === 8) {
        this.roomSound.play('relay');
        this.roomSound.play('relay', undefined, 0.16);
      }
      if (n.op === 14)
        this.notice('Civic radio   /   Emergency allocation. Commercial loads have priority.', 4);
      if (n.op === 11) {
        this.roomSound.play('buzz');
        this.roomSound.play('buzz', undefined, 0.37);
      }
    }
    if (!c) this.presenting = false;
    const f = this.f;
    f.alert +=
      (Number(this.testUntil > s.time || !!(s.rule && n.samples.get(s.rule)?.alert)) - f.alert) *
      Math.min(1, dt * 2.6);
    this.roomSound.update(
      f.storm.advance(s.seed, s.time, g.crtSettings.reducedMotion),
      this.active ? this.pose : focus(),
      s,
      !this.active || this.t === 2.05,
      g.save.soundMuted || document.hidden || !this.gpu,
      f.off,
      n.op === 17 && !g.missionCompleted && n.seconds > 5,
      n.op === 12 || (n.op === 14 && c && this.after < 7),
      n.usage.cpu,
      this.f.pullIn,
      this.f.peek,
    );
    if (!this.active || !gl) {
      if (this.wasActive) this.blur();
      this.wasActive = false;
      this.wasDesk = g.modal === 'none' && n.view === 'desk';
      return false;
    }
    if (this.paused) return true;
    if (!c && (this.wasDesk || (this.t === 2.05 && this.dir === 0))) this.stand();
    if (this.loopback) {
      while (this.delayed[0] && this.delayed[0].at <= s.time) this.echo = this.delayed.shift()!.notes;
      if (this.pulling) {
        const age = g.crtSettings.reducedMotion ? 2 : s.time - this.pulling.at;
        this.pose = tween(this.pulling.from, speaker(), range(age, 0, 0.81));
        if (age > 0.82 && !n.offline) {
          this.t = 0;
          this.seated = this.sleeping = false;
          this.place = this.before = undefined;
          n.cable();
          this.delayed = [];
          this.echo = [];
          this.roomSound.play('plug', desk(...speakerJack));
        }
        if (age > 1.41) this.pulling = undefined;
      }
    }
    if (c) {
      this.after += dt;
      if (this.t === 0 || this.seated) this.since += dt;
    }
    if (!this.seenTrain && Math.abs(trains(s.rail)) < 16 && Math.cos(this.pose.yaw) * Math.cos(this.pose.pitch) > 0.3)
      this.seenTrain = true;
    this.wasDesk = false;
    this.wasActive = true;
    this.elapsed += dt;
    const timing = document.hidden ? undefined : this.pace.observe(ms, !!this.dir);
    if (timing && this.stats && profiler) {
      const sample = profiler.sample;
      const gpu = !sample.supported ? 'GPU timer n/a' : sample.worldMs === null ? 'GPU pending' :
        `GPU 3D ${sample.worldMs.toFixed(2)}   TUI ${sample.tuiMs!.toFixed(2)}   POST ${sample.postMs!.toFixed(2)} ms`;
      this.perf = `${timing}   ${gl.drawingBufferWidth}×${gl.drawingBufferHeight}  ${Math.round(this.gpu!.sceneScale * 100)}% ${s.antialias.toUpperCase()}   ${this.gpu!.prepared}\nCPU ${sample.cpuMs.toFixed(2)} ms   ${gpu}   DC ${sample.drawCalls}`;
    }
    const previous = this.pose;
    let lens: Pose | undefined;
    if (this.viewer) {
      const viewer = this.viewer;
      viewer.look(
        (Number(this.keys.has('arrowright')) - Number(this.keys.has('arrowleft'))) * dt * 0.63,
        (Number(this.keys.has('arrowup')) - Number(this.keys.has('arrowdown'))) * dt * 0.63,
      );
      const eye = viewer.advance(dt, g.crtSettings.reducedMotion);
      // The listener, picking ray and mission sightlines stay in apartment
      // coordinates. Only the renderer crosses the threshold.
      this.pose = eye;
      if (viewer.progress >= behindLens) {
        lens = eye;
        this.pose = doorView;
        if (f.peek < behindLens) {
          this.roomSound.play('relay', [2.814, 1.53, 2.77]);
          if (!n.knock) {
            this.viewerNote = delivery(n, false);
            if (this.viewerNote) {
              f.visitor = 2;
              this.panel = this.viewerNote;
            }
          }
        }
        if (n.knock && this.action !== 'door' && !viewer.leaving) {
          f.visitor = 1;
          this.show('Nadia   /   Stairwell', '1   Open door     2   Stay quiet     E   Step back', 'door');
        }
      }
      f.peek = viewer.progress;
      if (!f.peek && viewer.leaving) {
        this.viewer = undefined;
        f.visitor = 0;
        this.dismiss();
        this.blur();
        if (this.viewerNote) this.notice(this.viewerNote);
      }
    } else if (this.dir) {
      const old = this.t;
      this.t = clamp(
        this.t + this.dir * (s.instant || g.crtSettings.reducedMotion ? 3 : dt * (s.used ? 1.44 : 1)),
        0,
        2.05,
      );
      if ((old - 0.25) * (this.t - 0.25) < 0) this.roomSound.play('sit');
      if ((old - 0.89) * (this.t - 0.89) < 0) this.roomSound.play('weight');
      this.pose = approach(this.from, this.t);
      if (this.lastSeat) {
        const amount = this.dir > 0 ? range(this.t, 1.22, 1.6) : 1 - range(this.t, 0.83, 1.28);
        this.pose = tween(this.lastSeat, this.pose, amount);
      }
      if (this.stop && (this.t - 1.23) * (old - 1.23) <= 0) {
        this.dir = 0;
        this.t = 1.23;
        this.pose = seat();
        this.seated = true;
      }
      if (this.t >= 2.05) {
        this.dir = 0;
        s.used = true;
        this.blur();
        if (!c) {
          this.wasDesk = true;
          n.open('desk');
          return false;
        }
      }
      if (this.t <= 0) {
        this.dir = 0;
        this.t = 0;
      }
    } else if (this.place && this.resting > 0) {
      this.resting = Math.max(0, this.resting - (g.crtSettings.reducedMotion ? 1 : dt));
      this.pose = tween(this.before ?? this.pose, this.place, range(0.76 - this.resting, 0, 0.76));
    } else this.walk(dt);
    f.pose = lens ?? this.pose;
    f.since = this.after;
    const still = g.crtSettings.reducedMotion;
    f.grip = clamp(f.grip + (s.cup === 'hand' ? 1 : -1) * (still ? 1 : dt * 1.54));
    const sipTime = s.time - this.sipAt;
    f.tip = still ? 0 : (range(sipTime, 0.02, 0.69) - range(sipTime, 1.02, 1.91)) * range(f.grip, 0.73, 1);
    const inertia = this.carryMotion.advance(
      previous,
      this.pose,
      dt,
      !still && f.grip > 0 && !this.viewer && !this.dir && !this.before,
    );
    carryInto(f, this.pose, s, f.grip, f.tip, this.t, range(f.peek, 0, 0.46), still, inertia);
    f.scale = this.pace.scale;
    f.pullIn = g.crtSettings.reducedMotion ? 0 : tubePull(this.t);
    f.focus = range(this.t, 1.68, 2.05);
    f.slide = 0.092 * range(this.t, 0, 0.4) - 0.067 * range(this.t, 0.45, 1.04);
    f.swivel = range(this.t, 0.21, 0.92);
    f.wear = still ? Number(s.phones) : clamp(f.wear + (s.phones ? 1 : -1) * dt / 0.63);
    f.wipe = Math.max(0, f.wipe - dt / 36);
    const sway = s.time - this.delay + 0.87;
    f.cord =
      this.delay && sway >= 0 && !g.crtSettings.reducedMotion
        ? 0.077 * Math.sin(sway * 9) * Math.exp(-1.9 * sway)
        : 0;
    f.lamp += (Number(s.lamp) - f.lamp) * Math.min(1, dt * 12);
    f.fixed = s.platform ? (c && n.op === 1 ? range(this.since, 1.8, 4.7) : 1) : 0;
    f.dawn =
      c && n.op === 18 && s.morning !== 'sudo-su-0x00'
        ? range(this.after, 1, 13) * (s.morning === 'glass-house' ? 1 : 0.45)
        : 0;
    f.bed += (Number(this.sleeping) - f.bed) * Math.min(1, dt * 4);
    f.drawer += (Number(this.drawerOpen) - f.drawer) * Math.min(1, dt * 8);
    f.plug = clamp(f.plug + (n.offline ? 1 : -1) * dt * 2.14);
    if (this.delay < s.time && c && n.op === 18 && s.morning === 'sudo-su-0x00')
      f.office += (s.blinds - f.office) * Math.min(1, dt * 9);
    return true;
  }
  private paint() {
    const n = this.g.night,
      s = this.s;
    const w = window.innerWidth,
      h = window.innerHeight;
    const held = s.cup === 'hand';
    const name = this.hit;
    let hit = this.dir ? '' : (verbs[name] ?? '');
    if (!this.dir && name === 'phones' && s.phones) hit = 'Hang headphones';
    if (['counter', 'sill', 'desk'].includes(name))
      hit = held ? 'Put mug down' : s.cup === name ? 'Pick up mug' : '';
    if (name === 'maker' || (name === 'counter' && s.cup === 'counter'))
      hit = held
        ? 'Put mug down'
        : s.sips
          ? 'Pick up mug'
          : s.brew < 0 || s.brew < s.poured
            ? 'Brew coffee'
            : s.time - s.brew < 6
              ? 'Brewing…'
              : 'Pour coffee';
    if (['maker', 'counter'].includes(name) && s.cup === 'counter' && s.sips && s.time - s.poured < 1.61)
      hit = 'Pouring…';
    if (name === 'plug' && n.hasSignal && n.notes.length && !n.offline) hit = 'Pull cable';
    const call = n.incoming && n.seconds > 2 && n.seconds < 18;
    const ending = this.epilogue;
    let header =
      this.until > s.time
        ? this.message
        : call
          ? n.call![0] + '    /    ' + n.call![1]
          : n.knock
            ? 'Three knocks on the landing.'
            : n.op === 9 && this.elapsed < 11
              ? '04:17   /   Play the tape by the bed. The line is still open.'
              : n.op > 1 && this.elapsed < 8
                ? (nightLines[n.op] ?? '')
                : '';
    let hint = this.dir
      ? this.dir > 0 && !this.stop
        ? 'Space   Stay seated'
        : ''
      : this.seated
        ? hit && name !== 'terminal' && name !== 'sit'
          ? 'E   ' + hit + '     F3   Lean in     Space   Stand'
          : 'E   Lean in     Space   Stand'
        : this.before
          ? 'Right click / F10   Get up'
          : hit
            ? 'E    ' + hit
            : held
              ? 'C   Sip'
              : this.elapsed < 22
                ? 'WASD   Move     E   Use     F3   Desk     Right click   Settings'
                : '';
    if (call && !hit && !this.dir && !this.seated) hint = 'J   Answer     F3   Desk     Right click   Settings';
    if (this.canCapture && !this.touchMode && !this.dir) {
      if (this.mouseLook === 'pending')
        hint =
          'Click   Capture mouse' + (hit || call || this.seated ? '     ' + hint : '     WASD   Move     F10   Settings');
      else if (this.mouseLook === 'drag' && !hit && !call && !this.seated && this.elapsed < 22)
        hint = 'Drag   Look     WASD   Move     F3   Desk     F10   Settings';
    }
    if (!this.dir && !this.seated && !this.before && !this.panel && !this.loopback && !ending) {
      if (name === 'window' || name === 'blinds' || (!hit && this.elapsed < 22))
        hint += '     Q   Blinds     Z / X   Room light';
    }
    let title = this.stats
      ? this.perf
      : n.live && n.story && !ending
        ? n.clockLabel +
          '     TRACE ' +
          Math.round(this.g.defense.trace) +
          '%   ' +
          (n.pulseCue || n.monitorReadout)
        : this.guide();
    if (n.live && n.bearing >= 0 && !this.dir && !this.panel) header = this.guide();
    if (ending && !this.dir) {
      const [words, keys] = coda(n);
      header = this.until > s.time ? this.message : words;
      hint = (this.t === 2.05 ? 'F3  Stand     ' : hit ? 'E  ' + hit + '     ' : '') + keys;
      if (this.t === 2.05 && !title)
        title =
          n.op === 15
            ? 'BORROWED LIGHT   /   CONTINUITY CONTROL'
            : 'VERIFIED     /     ' + n.game.mission.codeName;
    }
    if (this.loopback && !this.dir) {
      const notes = !!n.notes.length;
      title = '04:17    /    LOOPBACK TEST';
      header = n.signalSolved
        ? n.data.choices.signal === 'maya'
          ? 'Maya   /   That came from inside your apartment. I’m coming up.'
          : 'ARCHITECT   /   Open the bottom drawer. The one you taped shut.'
        : this.pulling
          ? ''
          : n.offline
            ? notes
              ? 'ARCHITECT   /   You can stop playing now, Kieran.'
              : 'The cable is out. Try the same notes.'
            : notes
              ? 'Zero milliseconds? Try disconnecting the right speaker.'
              : 'Maya   /   Play a few notes. I want to check the delay.';
      hint = this.pulling
        ? ''
        : n.signalSolved
          ? 'Enter   Reconstruct timeline     F10   Room'
          : n.offline && notes
            ? '1   Tell Maya       2   Keep quiet'
            : 'A   S   D    Play    ' + (!n.offline && notes ? 'C   Pull cable     ' : '') + 'F10   Room';
    }
    if (this.panel) {
      header = this.panel;
      hint = this.choice;
      if (this.viewer) {
        title = '';
        if (this.viewer.progress < 0.92) header = hint = '';
      }
    }
    // On touchscreens these captions are arranged around the controls.
    const theme = this.g.activeTheme,
      { fg, bg } = theme;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.touchMode) {
      this.captions.header = header;
      this.captions.title = title;
      this.captions.hit = hit;
    }
    const old = this.previous;
    const loop = this.loopback ? `${n.offline}|${n.notes.join(',')}|${this.echo.join(',')}` : '';
    const over = s.dot && !!name;
    if (old.touch === this.touchMode && old.theme === theme.id && old.dpr === dpr &&
        old.w === w && old.h === h && old.header === header && old.hint === hint &&
        old.title === title && old.hidden === this.hidden && old.paused === this.paused &&
        old.dir === this.dir && old.over === over && old.dot === s.dot && old.loop === loop) return false;
    old.touch = this.touchMode;
    old.theme = theme.id;
    old.dpr = dpr;
    old.w = w;
    old.h = h;
    old.header = header;
    old.hint = hint;
    old.title = title;
    old.hidden = this.hidden;
    old.paused = this.paused;
    old.dir = this.dir;
    old.over = over;
    old.dot = s.dot;
    old.loop = loop;
    const pw = Math.round(w * dpr),
      ph = Math.round(h * dpr);
    if (this.ui.width !== pw || this.ui.height !== ph) {
      this.ui.width = pw;
      this.ui.height = ph;
    }
    const c = this.ui.getContext('2d')!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    if (this.hidden && !this.paused) return true;
    const width = Math.min(w - 26, 840);
    if (this.paused) {
      c.fillStyle = bg[BG.VOID] + '88';
      c.fillRect(0, 0, w, h);
      caption(c, '4B   /   ' + clock(n) + '   /   PAUSED', w / 2, h / 2 - 43, width, 'title', theme);
      if (!this.touchMode) caption(c, 'F10    Resume', w / 2, h / 2 + 41, width, 'keys', theme);
      return true;
    }
    if (this.loopback && !this.dir && !this.pulling) {
      const W = Math.min(465, w - 30),
        left = (w - W) * 0.5;
      panel(c, left, 56, W, 100, bg[BG.VOID] + 'ee', fg[FG.BODY] + '42');
      c.font = font(13, false);
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
      for (const [i, name] of ['LOCAL', 'MAYA', 'ARCHITECT'].entries()) {
        const notes = i === 1 ? this.echo : n.notes,
          y = 76 + 31 * i;
        c.fillStyle = c.strokeStyle = [fg[FG.BRIGHT], fg[FG.CYAN], fg[FG.ACCENT_ALT]][i]!;
        c.fillText(name, left + 11, y + 4);
        c.fillText(
          i === 1 && (n.offline || n.signalSolved)
            ? 'OFFLINE'
            : !notes.length
              ? '–'
              : i === 1
                ? '+125 ms'
                : i === 2
                  ? '+0 ms'
                  : notes.map((v) => 'ASD'[v]).join(''),
          left + W - 78,
          y + 4,
        );
        c.beginPath();
        for (let x = 0; x < W - 173; x++) {
          const t = (x * 8) / (W - 173),
            index = Math.floor(t),
            u = t - index,
            note = notes[index];
          const v =
            note === undefined ? 0 : Math.sin(u * Math.PI) * Math.sin(2 * Math.PI * (note + 1) * u) * 11;
          c.lineTo(left + 92 + x, y - v);
        }
        c.stroke();
      }
      c.textAlign = 'center';
    }
    if (!this.dir && !this.panel && !this.loopback && this.t !== 2.05 && s.dot) {
      c.fillStyle = name ? fg[FG.ACCENT] : fg[FG.BRIGHT];
      c.beginPath();
      c.arc(w / 2, h / 2, 1.7, 0, 6.29);
      c.fill();
    }
    if (this.touchMode) return true;
    const top = caption(c, hint, w / 2, h - 24, width, 'keys', theme);
    if (!this.dir) caption(c, header, w / 2, top - 9, width, 'speech', theme);
    caption(c, title, w / 2, 12, width, 'title', theme);
    return true;
  }
  renderMenu(hud: HudFrame) {
    this.f.scale = this.pace.scale;
    this.gpu!.draw(this.g.night, this.s, this.f, hud, this.profiler, this.previewTime);
  }
  render(controls?: (base: HTMLCanvasElement, changed: boolean) => HudFrame | undefined) {
    const changed = this.paint();
    const hud = controls?.(this.ui, changed);
    this.hud.changed = changed;
    this.gpu!.draw(this.g.night, this.s, this.f, hud ?? this.hud, this.profiler);
  }
  private cancelLoad() {
    this.compiling?.dispose();
    this.compiling = undefined;
    this.prep?.dispose();
    this.prep = undefined;
  }
  dispose() {
    this.roomSound.dispose();
    this.g.night.onOutput = undefined;
    this.blur();
    this.cancelLoad();
    this.gpu?.dispose();
    window.removeEventListener('keyup', this.up);
    window.removeEventListener('blur', this.blur);
    window.removeEventListener('pagehide', this.persist);
  }
}
