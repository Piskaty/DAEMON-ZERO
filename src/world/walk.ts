import { printSlot } from './photoWall';
import { Ventilator } from './ventilator';
import { firstBuzz, meterFollow, secondBuzz } from './handset';
import { Photography } from './photography';
import { lanternStand, Projector, projectorBox } from './projector';
import { stationPrint } from '../game/contactPrint';
import { Storm } from './frameUniforms';
import { Sink, sinkTargets, strike, basinTarget } from './sink';
import { MugDrain } from './mugDrain';
import { focalLength, StationObservation, throughGlass } from './sight';
import { SillLean, watchCat } from './sillCamera';
import { CatTouch } from './catTouch';
import { catBed } from './catMotion';
import { PaneContact, withinReach } from './paneContact';
import { Presence } from './presence';
import type { GpuProfiler } from '../render/gpuProfiler';
import { glState } from '../render/glState';
import { carryInto, CarryMotion, LiquidMotion } from './carry';
import { type Landing, PourMotion, Reach, visibleServings } from './reach';
import { Body } from './body';
import { BeamHand } from './beamHand';
import { SpillMotion } from './spill';
import { doorView, Peephole, behindLens } from './peephole';
import { claimPreparation, type Preparation } from './prepare';
import { maxWalkDelta, plant, WalkMotion } from './motion';
import { RestTransition, WalkRoute } from './route';
import { FramePacing } from './pacing';
import type { GameEngine } from '../game/store';
import { lofiMusic } from '../audio/lofiEngine';
import { terminalSounds } from '../audio/terminalSounds';
import { cassette, hearMessage, opNumber } from '../audio/storyDialogue';
import {
  type Pose,
  type Vec,
  type Target,
  add,
  bearings,
  fan,
  fanAngle,
  direction,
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
  adjustGraphics,
  adjustLight,
  advance,
  apartment,
  stations,
  locations,
  lights,
  previewRail,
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
  ...sinkTargets,
  target('desk', desk(-0.742, 0.866, 0.156), [0.194, 0.153, 0.177], 1.61, deskAngle),
  target('sill', [-0.66, 0.645, -2.77], [0.689, 0.185, 0.294]),
  target('fan', [fan[0], .79, fan[2]], [.358, .432, .224], 1.5, fanAngle),
  target('cat', [-0.195, 0.676, -2.689], [0.528, 0.209, 0.232], 1.65),
  target('cat', [-0.083, 0.79, -2.694], [0.188, 0.189, 0.183], 1.65),
  target('bed', [-2.664, 0.562, 2.214], [2.318, 0.54, 1.341]),
  target('tape', [-1.249, 1.199, 2.037], [0.317, 0.241, 0.374]),
  target('clock', [-1.249, 1.225, 2.622], [0.324, 0.257, 0.368]),
  target('camera', [3.66, 1.122, .307], [.187, .147, .216], 1.86),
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
  // Reach around the lamp's spring to the coaster. A single box around
  // the shade and foot would enclose the entire mug from the chair.
  target('lamp', desk(-.651, 1.489, .186), [.42, .366, .448], 1.68, deskAngle),
  target('lamp', desk(-.93, 1.196, .012), [.326, .72, .167], 1.68, deskAngle),
  target('lamp', desk(-.894, .839, -.012), [.259, .137, .21], 1.68, deskAngle),
  target('phone', desk(-.553, .819, .349), [.174, .044, .247], 1.57, deskAngle),
  target('terminal', desk(0, 0.935, 0.01), [0.86, 0.97, 0.51], 1.92, deskAngle),
  { ...chairSeat, id: 'sit', reach: 1.7 },
  { ...chairBack, id: 'sit', reach: 1.7 },
  target('blinds', [0.89, 1.99, -2.712], [0.19, 1.23, 0.19]),
  { ...projectorBox, id: 'projector', reach: 1.58 },
  target('window', [0, 1.79, -2.978], [8, 2.52, 0.092], 1.48),
  target('rest', [-2.89, 0.59, -2.14], [0.84, 1.27, 0.81]),
];
const withoutMug = targets.filter(t => t.id !== 'desk');
const withDrink = targets.map(t => t === basinTarget ? { ...t, id: 'basin' } : t);
const verbs: Record<string, string> = {
  maker: 'Make coffee',
  basin: 'Empty mug into sink',
  counter: 'Counter',
  desk: 'Mug',
  sill: 'Window sill',
  fan: 'Switch on fan',
  cat: 'Watch cat',
  tape: 'Play cassette',
  clock: 'Check clock',
  bed: 'Lie down',
  camera: 'Pick up camera',
  print: 'Look at photograph',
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
  projector: 'Start projector',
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
  private sillLean?: SillLean;
  private keys = new Set<string>();
  private stickX = 0;
  private stickZ = 0;
  touchMode = false;
  private captions = { header: '', title: '', hit: '' };
  private dragging = false;
  private moved = 0;
  private held = false;
  private paneHeld = false;
  private ignored = new Set<string>();
  private roomSound = new Soundscape();
  private drawerOpen = false;
  private lastSeat?: Pose;
  private get paused() {
    return this.g.modal === 'help' && (this.g.night.view === 'room' || this.loopback);
  }
  private panel = '';
  private choice = '';
  private phoneCue = '';
  private phoneDeadline = 0;
  private get connecting() {
    return this.action === 'reply' && this.s.time < this.phoneDeadline &&
      terminalSounds.dialogue.pending(this.phoneCue);
  }
  private reply(second: boolean, duration: number) {
    const n = this.g.night;
    if (!n.call) return;
    n.reply(second);
    this.phoneCue = n.call[0].toLowerCase() + '_' + opNumber(n.op) + '_follow';
    this.phoneDeadline = this.s.time + duration;
    this.notice(n.call[4], duration);
  }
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
  private gait = -1;
  private presence = new Presence();
  private tapped = new Set<string>();
  private previewTime = 0;
  mouseLook: 'locked' | 'pending' | 'drag' = 'drag';

  private station = new StationObservation();
  private failed?: WebGL2RenderingContext;
  private place?: RestTransition;
  private route?: WalkRoute;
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
  private dismiss(answering = false) {
    if (this.panel && !answering) terminalSounds.dialogue.stop();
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
  private liquid = new LiquidMotion();
  private reach?: Reach;
  private queued?: Landing;
  private leaningFrom?: Pose;
  private returning?: { from: Pose; elapsed: number };
  private quickGrip = false;
  private sipAt = -5;
  private viewer?: Peephole;
  private viewerNote = '';
  private f: Frame = {
    fan: new Ventilator(),
    projector: new Projector(),
    camera: new Photography(),
    catTouch: new CatTouch(),
    storm: new Storm(),
    sink: new Sink(),
    drain: new MugDrain(),
    mug: [...locations.counter],
    pour: new PourMotion(),
    body: new Body(),
    beamHand: new BeamHand(),
    spill: new SpillMotion(),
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
    callLight: 0,
    callMeter: 0,
    pane: new PaneContact(),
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
      this.f.camera.active ||
      this.f.projector.lens.adjusting ||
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
      camera: this.f.camera.mode,
      winding: this.f.camera.winding,
      prints: this.f.camera.album.count,
      projecting: this.f.projector.running,
      framing: this.f.projector.lens.adjusting,
      shadowPlay: this.f.beamHand.raised ?
        this.f.beamHand.gesture[0] > .73 ? 'ears' : 'raised' : this.f.beamHand.available ? 'ready' : '',
      paused: this.paused,
      panel: this.panel ? this.connecting ? 'close' as const : this.action : null,
      seated: this.seated,
      resting: !!this.before,
      watchingCat: !!this.sillLean && !this.place,
      cupBusy: this.cupBusy,
      petting: this.f.catTouch.active,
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
  private get cupBusy() {
    return this.f.drain.active || this.reach?.at === 'basin' ||
      this.s.time - this.sipAt < 1.85 || this.f.grip < .68;
  }
  private get hit() {
    const { cup, sips } = this.s;
    const hit = pick(this.pose, cup === 'hand' && sips && !this.f.drain.active ? withDrink :
      cup === 'desk' || cup === 'hand' ? targets : withoutMug);
    if (this.f.camera.album.count && !this.epilogue && (hit === 'board' || !hit)
        && printSlot(this.pose, this.f.camera.album.count) >= 0) return 'print';
    return hit;
  }
  private persist = () => this.g.persistSave();
  private up = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase());
    this.ignored.delete(e.code);
    if (e.key === 'Enter' || e.key.toLowerCase() === 'e') this.held = false;
  };
  blur = () => {
    this.keys.clear();
    this.f.projector.lens.adjusting = false;
    this.f.beamHand.touch = undefined;
    this.f.beamHand.unframe();
    this.setStick(0, 0);
    this.dragging = this.held = this.paneHeld = false;
    this.f.pane.cancel();
    this.roomSound.stroke();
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
    this.leaveCounter();
    this.f.catTouch.release(this.s.time);
    this.place = undefined;
    this.before = this.sillLean = undefined;
    this.sleeping = false;
    this.lastSeat = this.seated ? this.pose : undefined;
    if (!this.seated) {
      this.from = this.pose;
      this.t = 0;
    } else {
      this.t = 1.22;
      this.from = chair();
    }
    this.route = new WalkRoute(this.from, chair());
    this.dir = 1;
    this.stop = stopAtSeat && !this.seated;
    this.seated = false;
    this.blur();
  }
  private stand() {
    this.leaveCounter();
    this.route = undefined;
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
    const lens = this.f.projector.lens;
    if (lens.adjusting) return lens.move(x * .58, y * 1.05);
    const rate = this.f.camera.sensitivity * (this.f.pane.drawing ? .71 : 1);
    this.motion.look(x * rate, y * rate);
  }
  down(_e: MouseEvent) {
    this.gesture();
    if (!this.active) return false;
    if (this.paused || (this.panel && !this.viewer) || this.pulling) return true;
    this.dragging = !document.pointerLockElement;
    this.moved = 0;
    if (document.pointerLockElement && !this.f.projector.lens.adjusting) {
      this.use(this.hit);
      this.paneHeld = this.f.pane.active;
    }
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
    this.paneHeld = false;
    if (this.active && this.dragging && this.moved < 5 && !document.pointerLockElement &&
        !this.pulling && !this.f.projector.lens.adjusting)
      this.use(this.hit);
    this.dragging = false;
  }
  // Touch can hold Use while turning with a second finger, or drag
  // directly from the control. Other buttons still activate on release.
  touchPane(down: boolean) {
    if (!down) return this.paneHeld = false;
    if (!this.active || this.paused || this.f.camera.active || this.hit !== 'window' ||
        this.panel || this.dir || this.before || this.seated || this.loopback) return false;
    const q = throughGlass(this.pose, this.f.slats);
    if (!q || !withinReach(this.pose, q, this.f.slats) || this.s.cup === 'hand') return false;
    this.use('window');
    return this.paneHeld = true;
  }
  touchShadow(drag?: number) {
    const hand = this.f.beamHand;
    hand.touch = drag === undefined || !hand.available ? undefined : clamp(drag / 46);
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
        this.dismiss(true);
        this.reply(k === '2', 7);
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
    const { lens } = this.f.projector;
    if (lens.adjusting) {
      if (k === 'r') {
        lens.reset();
        return true;
      }
      if (['+', '=', '-', '[', ']'].includes(k)) {
        lens.zoom(k === '-' || k === '[' ? -1 : 1);
        return true;
      }
      if (k.startsWith('arrow')) {
        this.keys.add(k);
        this.tapped.add(k);
        return true;
      }
      // Shift is needed for + on a US keyboard. It must leave the lens engaged.
      if (k === 'shift') return true;
      this.blur();
      this.persist();
      if (['y', 'e', 'enter', 'escape', ' '].includes(k)) return true;
    }
    if (!this.loopback && !this.epilogue && this.cameraKey(k)) return true;
    if (k === 'y' && !this.epilogue && !this.loopback && !this.before && !this.seated &&
        !this.f.camera.active && this.f.projector.running && !this.reach && !this.f.pour.active) {
      this.blur();
      lens.adjusting = true;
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
        'WASD Move   ·   Mouse or arrows Look   ·   E Use   ·   F3 Desk   ·   F Camera   ·   T Prints   ·   O Projector   ·   Right click or F10 Back / Settings   ·   G Quality   ·   P Capture mouse   ·   [ ] Speed   ·   + − FOV   ·   I Instant sit   ·   . Dot   ·   J Call   ·   U Handset   ·   C Sip   ·   B Bed   ·   Q Blinds   ·   Z / X Dim / brighten   ·   L Desk lamp   ·   R Radio   ·   H HUD   ·   V Sound   ·   M Campaign',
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
      if (s.cup === 'hand' && this.cupBusy) return true;
      if (s.sips && s.cup === 'hand') {
        this.sipAt = s.time;
        this.roomSound.play('sip', this.pose.eye, this.g.crtSettings.reducedMotion ? 0 : 0.62);
      }
      this.notice(sip(s));
      this.persist();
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
    if (k === 'o' && !this.epilogue) {
      this.project();
      return true;
    }
    if (k === 'k' && n.op === 1 && this.station.ready && !s.platform) {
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
      if (this.stats) this.pace.startMeasurement();
      this.perf = 'Measuring frame times…';
    } else if (k === 'g') {
      this.pace.setMode(adjustGraphics(s));
      this.persist();
      this.notice('Graphics   /   ' + s.graphics.toUpperCase());
    } else if (k === 'h') this.hidden = !this.hidden;
    else if (k === 'f3' || k === 'enter') {
      this.held = true;
      this.approach();
    } else if (k === 'escape' || (k === ' ' && this.seated)) {
      if (this.before) {
        if (this.place?.rising) return true;
        this.leaveCounter();
        this.f.catTouch.release(this.s.time);
        this.place = new RestTransition(this.pose, this.before, true, this.place?.chairTime);
        this.sleeping = false;
        this.blur();
      } else if (this.seated) this.stand();
    } else if (k === ' ') {
      if (this.f.beamHand.available) this.keys.add(k);
    } else if (k === 'e' && this.keys.has(' ') && this.f.beamHand.available) {
      // Shadow play owns Use only while Space is physically held. Never
      // dispatch this press again if a turn brings another prop in reach.
      this.keys.add(k);
    } else if (k === 'e') {
      this.held = true;
      this.use(this.hit);
    } else if (k === 'l') this.use('lamp');
    else if (k === 'm') {
      n.open('desk');
      this.g.executeExCommand('missions');
    } else if (k === 'v') {
      this.g.toggleSound();
      if (!this.g.save.soundMuted) this.gesture();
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
        this.reply(k === '2', 4);
      }
    } else {
      this.keys.add(k);
      // A quick tap can finish between two animation frames.
      this.tapped.add(k);
    }
    return true;
  }
  private project(slide?: HTMLCanvasElement | HTMLImageElement) {
    const { projector, camera } = this.f, s = this.s;
    if (this.epilogue || this.loopback || s.phase === 'wave' || lights(s)[3] < .99) {
      this.notice('Projector   /   No power', 1.7);
      return;
    }
    const print = slide && camera.album.frames[camera.selected];
    if (camera.active) camera.send();
    projector.toggle(s.time, slide, print?.chime);
    this.gpu?.catAttention.sound.hear(s.time, lanternStand, .8);
    const hint = this.touchMode ? 'Aim to reposition' : 'Y   Aim     O   Switch off';
    this.notice(!projector.running ? 'Projector off' : slide ?
      'On the back wall     ' + (this.touchMode ? 'Aim to reposition' : 'Y   Aim     O   Live view') :
      'East platform on the back wall     ' + hint, projector.running ? 3.8 : 1.2);
  }
  private cameraKey(k: string, index?: number) {
    const { camera } = this.f, s = this.s;
    if (camera.sending) camera.stow();
    if (!camera.active) {
      if (k !== 'f' && k !== 't') return false;
      if (this.place || this.t === 2.05) return true;
      if (s.cup === 'hand' || this.f.grip > .1) {
        this.notice('Put the mug down first.', 2.1);
        return true;
      }
      if (this.f.pour.active || this.reach) return true;
      if (k === 't') {
        if (!camera.album.count) {
          this.notice(camera.album.loading ? 'Loading prints…' : 'No prints yet. Try the camera.', 2.1);
          return true;
        }
        camera.inspect(index);
      } else {
        camera.aim();
        if (this.f.beamHand.raised) {
          this.f.beamHand.frame();
          this.keys.delete(' ');
          this.keys.delete('e');
        }
      }
      this.f.catTouch.release(s.time);
      this.roomSound.play('cloth', this.pose.eye, 0, .86);
      return true;
    }
    if (k === 'f' || k === 'escape') {
      if (k === 'escape' && camera.gallery) camera.back();
      else {
        const printed = camera.mode === 'develop', filed = camera.filed;
        camera.stow();
        if (printed) this.notice(filed ? 'F6   Metro East photo     T   Review prints' :
          camera.album.temporary ? 'Kept for this session.' : 'Pinned in 4B.   T   Review prints', 2.7);
      }
      this.roomSound.play('cloth', this.pose.eye, 0, .92);
    } else if (['f3', 'f4', 'f6', 'f7', 'f8', 'b', 'm', 'u', 'j', 'r', '?', '/'].includes(k)) {
      camera.stow();
      return false;
    } else if (k === 'e' || k === 'enter' || k === ' ') {
      if (camera.gallery) camera.back();
      else if (camera.composing) camera.press();
      else if (!camera.winding) camera.aim();
    } else if (k === 't') {
      if (camera.gallery) camera.back();
      else if (!camera.winding) camera.inspect();
    } else if (camera.gallery && (k === 'arrowright' || k === 'arrowleft')) {
      camera.page(k === 'arrowright' ? 1 : -1);
      this.roomSound.play('print', this.pose.eye);
    } else if (k === 'o' && camera.image && !camera.winding) {
      this.project(camera.image);
    } else if (k === 'o') {
      return true;
    } else if (k === 'y' && camera.image) {
      void camera.album.download(camera.selected).then(ok => { if (!ok) this.notice('Could not export the print.'); });
    } else if (['+', '=', '-', '[', ']'].includes(k)) {
      camera.lensStep(k === '-' || k === '[' ? -1 : 1);
    } else return false;
    return true;
  }
  private use(id: string) {
    if (this.dir || this.panel || this.t === 2.05 || (this.loopback && id !== 'plug')) return;
    const s = this.s,
      n = this.g.night;
    if (this.f.camera.active) {
      this.cameraKey('e');
      return;
    }
    switch (id) {
      case 'fan':
        this.f.fan.on = s.fanOn = !s.fanOn;
        if (s.fanOn && !lights(s)[3]) this.notice('No power at the window.', 1.7);
        break;
      case 'projector':
        this.project();
        return;
      case 'print':
      case 'camera':
        if (!this.epilogue) this.cameraKey(id === 'print' ? 't' : 'f', printSlot(this.pose, this.f.camera.album.count));
        return;
      case 'lamp':
        s.lamp = !s.lamp;
        this.roomSound.play('switch', desk(-.787, .838, .08));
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
          this.phoneCue = name.toLowerCase() + '_' + opNumber(n.op) + '_call';
          // A slow decode or suspended audio context must never lock
          // the handset. The keyboard shortcuts work throughout.
          this.phoneDeadline = s.time + 3;
          this.roomSound.play('tap', this.pose.eye);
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
      case 'basin':
        if (this.f.drain.active || this.reach || this.place || this.returning ||
            this.f.tip > .01 || this.f.grip < .999 || this.seated || this.before) return;
        this.motion.reset();
        if (this.g.crtSettings.reducedMotion) this.f.drain.begin(s, true);
        else this.reach = new Reach(this.pose, 'basin', false);
        return;
      case 'tap':
      case 'hot':
      case 'cold': {
        const handle = this.f.sink.toggle(id, s.time);
        this.roomSound.play('switch', handle, 0, .72, .6);
        return;
      }
      case 'maker':
      case 'counter':
      case 'sill':
      case 'desk': {
        this.handleCup(id === 'maker' ? 'counter' : id);
        return;
      }
      case 'sit':
      case 'terminal':
        this.approach(id === 'sit');
        break;
      case 'blinds':
        this.notice('Window blinds   ' + adjustBlinds(s), 1.65);
        this.delay = s.time + 0.87;
        this.roomSound.play('blinds', [0.9, 1.5, -2.7]);
        this.gpu?.catAttention.sound.hear(s.time, [.9, 1.5, -2.7], .86);
        break;
      case 'window': {
        const patch = throughGlass(this.pose, this.f.slats);
        if (!patch) {
          this.notice(this.f.slats > .12 ? 'Q   Raise the blinds to see outside.' : 'Move closer to a clear pane.', 1.65);
          break;
        }
        const reachable = !this.before && !this.seated && !this.f.catTouch.active &&
          s.cup !== 'hand' && this.f.grip < .1 && !this.f.pour.active && !this.reach &&
          this.f.pane.begin(s.time, this.pose, patch, this.f.slats);
        if (reachable) this.roomSound.play('cloth', this.pose.eye, 0, .93, .69);
        const report = witness(n);
        if (report) this.notice(report);
        else if (n.op === 1 && this.station.ready && !s.platform)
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
        else if (!reachable && !this.f.pane.active)
          this.notice(
            s.cup === 'hand' ? 'Set the mug down to reach the glass.' :
            s.platform ? 'Metro East    /    02:21   Arriving' : 'Metro East    /    SERVICE SUSPENDED',
          );
        break;
      }
      case 'bed':
      case 'cat':
      case 'rest': {
        if (id === 'cat' && this.before) {
          if (!this.place && this.f.catTouch.begin(s.time, s.catTrust, this.g.crtSettings.reducedMotion)) {
            this.roomSound.play('cloth', this.pose.eye, 0, .84, .72);
            if (this.g.crtSettings.reducedMotion) this.notice('The cat leans into your palm.', 1.9);
          }
          return;
        }
        if (n.live && !this.g.missionCompleted && id === 'bed') {
          this.notice('The line is live. Finish the operation first.');
          break;
        }
        this.leaveCounter();
        this.blur();
        this.f.catTouch.release(s.time);
        const seatTime = this.seated ? this.t : this.place?.chairTime;
        this.before ??= this.seated ? chair() : this.pose;
        this.seated = false;
        this.t = 0;
        this.sleeping = id === 'bed';
        const aspect = this.previous.h > 0 ? this.previous.w / this.previous.h : 1;
        const destination: Pose = id === 'cat' ? watchCat(this.pose.eye, aspect) : this.sleeping
          ? { eye: [-3.117, s.cup === 'hand' ? 1.195 : 1.014, 1.873], yaw: 0.874, pitch: 0.115 }
          : { eye: [-2.89, 1.22, -2.09], yaw: 0.63, pitch: -0.09 };
        this.sillLean = id === 'cat' ? new SillLean(destination, aspect) : undefined;
        this.place = new RestTransition(this.pose, destination, false, seatTime);
        if (this.sleeping && this.epilogue && (n.op === 3 || n.op === 12)) codaKey(n, 'b');
        break;
      }
      case 'door':
        this.leaveCounter();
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
        this.roomSound.play('drawer', desk(0.98, 0.31, 0.46));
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
        this.roomSound.play('tape', [-1.26, 1.2, 2.05]);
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
  private footfall = (at: Vec, side: number, speed: number) => {
    this.f.body.plant(at, side);
    this.roomSound.footstep(at, side, speed);
    this.gpu?.catAttention.footfall(this.s.time, at);
  };
  private handleCup(at: Landing, ready = false) {
    const s = this.s, f = this.f, still = this.g.crtSettings.reducedMotion;
    if (this.place || this.viewer || this.reach || this.returning || f.drain.active) return;
    if (f.pour.active || f.tip > .01) {
      // Remember the next deliberate command through the last part of
      // the pour or the swallow. Movement can always clear the request.
      this.queued = at;
      return;
    }
    if (f.grip > 0 && f.grip < 1) return;
    const { cup, brew, poured } = s;
    const filling = at === 'counter' && !s.sips;
    const readyPot = brew >= 0 && brew > poured && s.time - brew >= 6 && lights(s)[3] > 0;
    const physical = cup === 'hand' || (cup === at && (!filling || readyPot));
    if (physical && !ready && !still) {
      if (this.before && at !== 'sill' || this.seated && at !== 'desk') {
        this.notice('Get up first.', 1.4);
        return;
      }
      this.motion.reset();
      this.f.catTouch.release(s.time);
      this.leaningFrom = this.before || this.seated ? this.pose : undefined;
      this.reach = new Reach(this.pose, at, !!this.leaningFrom);
      if (at === 'sill' && !this.leaningFrom) {
        // Keep the mug under the use ray as the head rises from the bend.
        const { eye, yaw } = this.reach.target;
        this.leaningFrom = { eye: [eye[0], 1.52, eye[2] + .04], yaw, pitch: -1.109 };
      }
      return;
    }
    this.notice(coffee(s, at, clock(this.g.night)));
    if (s.brew !== brew) this.roomSound.play('switch', locations.counter);
    if (s.poured !== poured) {
      f.pour.begin(s.time, poured, still);
      if (still) this.roomSound.play('pour', locations.counter, 0, .74);
    }
    this.persist();
  }
  private waveSound = (cue: 'slosh' | 'spill', at: Vec, pitch: number, gain: number) => {
    this.roomSound.play(cue, at, 0, pitch, gain);
    if (cue === 'spill') this.gpu?.catAttention.sound.hear(this.s.time, at, gain * .46);
  };
  private pourSound = (cue: 'lift' | 'pour' | 'pot') => {
    if (cue === 'pour') this.roomSound.play(cue, locations.counter, 0, .74);
    else this.roomSound.play(cue, [-3.55, 1.03, .77]);
  };
  private drainSound = (event: 'tip' | 'stop' | 'wash', duration: number, strength: number, water: number) => {
    if (event === 'stop') this.roomSound.stopTip();
    else if (event === 'tip') this.roomSound.tip(strike, duration, strength, water);
    else this.roomSound.play('wash', strike, 0, 1, strength);
  };
  private leaveCounter() {
    this.reach = this.queued = this.returning = this.leaningFrom = undefined;
    const f = this.f;
    f.drain.cancel(this.s);
    if (f.grip > 0 && f.grip < 1) this.quickGrip = true;
    if (f.pour.cancel(this.s)) {
      if (!this.s.sips) this.notice('Coffee ready to pour.', 1.65);
      this.persist();
    }
  }
  private cupContact(dt: number, still: boolean) {
    const s = this.s, f = this.f;
    const prior = f.grip, lifting = s.cup === 'hand';
    const change = still ? 1 : dt * (this.quickGrip ? 2.55 : 1.54);
    f.grip = clamp(prior + (lifting ? change : -change));
    if (f.grip === 0 || f.grip === 1) this.quickGrip = false;
    if (lifting ? prior < .31 && f.grip >= .31 : prior > .32 && f.grip <= .32) {
      const where = lifting ? s.ring : s.cup;
      if (lifting) this.roomSound.play('lift', locations[where]);
      else this.roomSound.play('cup', locations[where], 0, 1 - s.sips * .04);
      if (where === 'sill' && !still)
        this.gpu?.catAttention.sound.hear(s.time, locations.sill, lifting ? .49 : .93);
    }
  }
  private routeFootfall(route: WalkRoute, from: Pose, old: number, progress: number, dt: number) {
    this.gait = route.gait(progress);
    const steps = route.contacts(progress);
    if (!dt || steps <= route.contacts(old)) return;
    const side = steps % 2 ? -1 : 1;
    const dx = (this.pose.eye[0] - from.eye[0]) / dt, dz = (this.pose.eye[2] - from.eye[2]) / dt;
    this.footfall(plant(this.pose.eye, this.pose.yaw, side, dx, dz), side, Math.hypot(dx, dz));
  }
  private walk(dt: number) {
    if (this.panel || this.pulling || this.t === 2.05) return;
    const k = (key: string) => Number(this.keys.has(key) || this.tapped.has(key));
    const strafe = k('d') - k('a') + this.stickX;
    const forward = k('w') - k('s') - this.stickZ;
    const standing = !this.seated && !this.before && !this.loopback;
    if (standing && (strafe || forward)) this.leaveCounter();
    const f = this.f;
    const lens = f.projector.lens;
    const turn = k('arrowright') - k('arrowleft'), tilt = k('arrowup') - k('arrowdown');
    if (lens.adjusting && (turn || tilt)) lens.move(turn * .43 * dt, tilt * .66 * dt);
    if (this.queued && !f.pour.active && f.tip <= .01) {
      const next = this.queued;
      this.queued = undefined;
      this.handleCup(next);
    }
    const busy = f.pour.active || f.drain.active || (f.grip > 0 && f.grip < 1);
    const weight = f.pour.mobility(this.s.time);
    const previous = this.pose;
    this.pose = this.motion.advance(
      this.pose,
      {
        strafe: strafe * weight,
        forward: forward * weight,
        turn: lens.adjusting ? 0 : turn * f.camera.sensitivity,
        tilt: lens.adjusting ? 0 : tilt * f.camera.sensitivity,
        hurry: !!k('shift'),
      },
      dt,
      standing && !this.reach && (!busy || !!(strafe || forward) || this.quickGrip),
      this.g.crtSettings.reducedMotion,
      this.footfall,
    );
    if (this.sillLean && !this.reach && !this.leaningFrom && !this.returning && !f.camera.active && !busy)
      this.pose = this.sillLean.advance(this.pose, forward, strafe, dt,
        this.g.crtSettings.reducedMotion, f.catTouch.extend, f.catTouch.offer);
    this.tapped.clear();
    if (this.reach) {
      const { at, progress, route } = this.reach;
      this.pose = this.reach.advance(dt, this.pose);
      if (route) this.routeFootfall(route, previous, progress, this.reach.progress, dt);
      if (this.reach.progress >= 1) {
        this.reach = undefined;
        if (at === 'basin') f.drain.begin(this.s, this.g.crtSettings.reducedMotion);
        else this.handleCup(at, true);
      }
    } else if (this.leaningFrom && !busy) {
      this.returning ??= { from: this.pose, elapsed: 0 };
      this.returning.elapsed += dt;
      this.pose = tween(this.returning.from, this.leaningFrom, range(this.returning.elapsed, 0, .41));
      if (this.returning.elapsed >= .41) this.returning = this.leaningFrom = undefined;
    }
  }
  resize(previousPixels: number, pixels: number) {
    this.pace.resize(previousPixels, pixels);
    if (this.stats) this.perf = 'Measuring frame times…';
  }
  // Start the independent geometry job as soon as the renderer is
  // attached. Queue shaders once its module has had a chance to start.
  prepare() {
    return this.prep ??= claimPreparation();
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
        if (!this.compiling && prep.mayCompile) this.compiling = new ScenePrograms(gl);
        if (prep.failed) {
          this.failed = gl;
          this.cancelLoad();
        } else if (prep.scene && (n.view === 'room' || this.loopback || c) && this.compiling?.ready()) {
          this.gpu = new Renderer4B(gl, this.compiling, prep.scene, prep.label);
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
      this.before = this.sillLean = undefined;
      this.elapsed = 0;
      this.blur();
      this.place = undefined;
      this.sleeping = this.presenting = this.drawerOpen = false;
      this.station.reset();
      this.presence.reset();
      this.f.catTouch.cancel();
      this.f.pane.reset();
      this.f.steadyPose = undefined;
      this.f.camera.reset(s);
      this.f.projector = new Projector(s.framing);
      this.f.beamHand = new BeamHand();
      this.roomSound.resetDevices();
      this.f.fan = new Ventilator(s.fanOn, !!lights(s)[3]);
      this.f.sink = new Sink();
      this.f.drain = new MugDrain();
      this.ring = false;
      this.after = 0;
      this.inbox = this.until = this.delay = 0;
      this.phoneDeadline = 0;
      this.phoneCue = '';
      this.f.callLight = 0;
      this.f.callMeter = 0;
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
      this.f.pour = new PourMotion();
      this.f.body = new Body();
      this.f.spill = new SpillMotion();
      this.liquid = new LiquidMotion();
      this.carryMotion = new CarryMotion();
      this.leaveCounter();
      this.quickGrip = false;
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
    this.pace.setMode(s.graphics);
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
        false, 0, 0, 0,
        this.previewTime ? previewRail(s, this.previewTime) : s.rail,
        g.crtSettings.reducedMotion,
      );
      return this.active;
    }
    // Carry the arriving service through Start without changing the
    // mission clock or moving the train on a restored save.
    if (s.time === 0 && !s.used && s.phase === 'idle' && this.previewTime) s.rail = previewRail(s, this.previewTime);
    this.previewTime = 0;
    if (n.view !== 'room' || c) n.bearing = -1;
    const dt = document.hidden || this.paused ? 0 : Math.min(maxWalkDelta, ms / 1000);
    if (g.modal === 'none' || g.modal === 'debrief' || g.modal === 'ending') {
      if (advance(s, dt) || Math.abs(s.time - this.lastSave) > 20) {
        this.persist();
        this.lastSave = s.time;
      }
    }
    if (n.incoming && n.seconds > firstBuzz && n.seconds < 5 && !this.ring && this.action !== 'reply') {
      this.ring = true;
      this.roomSound.play('buzz', desk(-0.55, 0.82, 0.35));
      this.roomSound.play('buzz', desk(-0.55, 0.82, 0.35), secondBuzz);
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
    if ((!this.active || c || this.loopback) && f.camera.active) f.camera.stow();
    f.sink.advance(s.time, g.crtSettings.reducedMotion);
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
      s.rail,
      g.crtSettings.reducedMotion,
      this.paused ? undefined : f.sink,
    );
    const power = !this.epilogue && !this.loopback && s.phase !== 'wave' &&
      (s.phase === 'idle' || lights(s)[3] >= .99);
    const cue = f.projector.advance(s.time, power, g.crtSettings.reducedMotion);
    f.fan.advance(dt, s.phase === 'idle' || lights(s)[3] > .32);
    this.roomSound.projector(lanternStand, f.projector.running, cue, cue === 'load' ? f.projector.chime : undefined);
    this.roomSound.fan(f.fan.on, f.fan.speed, f.fan.angle);
    if (f.sink.drip) this.roomSound.play('drip', strike, 0, 1.24 - .32 * f.sink.drip, .75 * f.sink.drip);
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
          this.place = this.before = this.sillLean = undefined;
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
    f.pour.advance(s.time, this.pourSound);
    if (f.drain.advance(s, dt, f.sink.impact, this.drainSound)) this.persist();
    this.gait = -1;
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
      const skip = s.instant || g.crtSettings.reducedMotion;
      const elapsed = this.dir * dt * f.pour.mobility(s.time);
      this.t = clamp(skip ? this.t + this.dir * 3 : this.route
        ? this.route.advance(old, elapsed, s.used) : old + elapsed * (s.used ? 1.44 : 1), 0, 2.05);
      const crosses = (time: number) => old < time ? this.t >= time : this.t < time;
      if (!skip && crosses(0.35)) this.roomSound.play('sit', chairSeat.center);
      if (crosses(0.89)) this.roomSound.play('weight', chairSeat.center);
      this.pose = approach(this.from, this.t, this.route);
      if (!skip && this.route && old < 0.48)
        this.routeFootfall(this.route, previous, range(old, 0, 0.48), range(this.t, 0, 0.48), dt);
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
    } else if (this.place) {
      const { progress, route, rising, chairTime } = this.place;
      this.pose = this.place.advance(dt * f.pour.mobility(s.time), g.crtSettings.reducedMotion);
      if (!g.crtSettings.reducedMotion) {
        if (chairTime > .89 && this.place.chairTime <= .89) this.roomSound.play('weight', chairSeat.center);
        if (chairTime > .35 && this.place.chairTime <= .35) this.roomSound.play('sit', chairSeat.center);
        this.routeFootfall(route, previous, progress, this.place.progress, dt);
      }
      if (this.place.progress >= 1) {
        this.place = undefined;
        if (rising) this.before = this.sillLean = undefined;
      }
    } else this.walk(dt);
    const still = g.crtSettings.reducedMotion;
    const locked = lens || this.dir || this.place || this.panel || f.camera.active || this.loopback ||
      this.t === 2.05 || this.pulling;
    // Keep the speakerphone lit while the reply is queued behind the caller.
    const activeLine = (this.panel && this.action === 'reply') ||
      (this.phoneCue.endsWith('_follow') && (s.time < this.phoneDeadline ||
        terminalSounds.dialogue.playing === this.phoneCue || terminalSounds.dialogue.pending(this.phoneCue)));
    f.callLight = activeLine ? 1 : Math.max(0, f.callLight - dt * 1.42);
    f.callMeter = activeLine ? meterFollow(f.callMeter, terminalSounds.dialogue.level('phone'), dt) : 0;
    f.steadyPose = lens ?? this.motion.eyes(this.pose);
    f.pose = this.presence.advance(f.steadyPose, dt,
      locked ? 'steady' : this.seated || this.before ? 'rest' : 'stand', still);
    if (this.presence.inhale && s.time - this.sipAt > 1.8)
      this.roomSound.breathe(this.presence.effort, this.presence.cycle);
    const touch = f.catTouch;
    if (touch.active) {
      touch.advance(s.time, !locked && this.hit === 'cat', still);
      if (touch.tap) this.roomSound.play('paw', add(catBed, touch.fingertip));
      if (touch.land) this.roomSound.play('settle', [-.047, .58, -2.64]);
      if (touch.brush) {
        this.roomSound.play('brush', [-.117, .758, -2.662], 0, 1 + .021 * s.catTrust);
        if (touch.remember) {
          this.roomSound.play('purr', this.gpu?.catAttention.voice ?? [-.108, .728, -2.691], .1, .98 + .02 * s.catTrust, 1.15);
          if (s.catTrust < 3) {
            s.catTrust++;
            this.persist();
          }
        }
      }
    }
    const winding = f.camera.winding;
    f.camera.advance(dt, g.crtSettings.reducedMotion);
    if (winding && !f.camera.winding) this.roomSound.play('print', this.pose.eye, 0, .91, .82);
    f.since = this.after;
    this.cupContact(dt, still);
    const sipTime = s.time - this.sipAt;
    f.drink = still ? 0 : 1 - range(sipTime, 0.65, 1.05);
    f.tip = still ? 0 : (range(sipTime, 0.02, 0.69) - range(sipTime, 1.02, 1.91)) * range(f.grip, 0.73, 1);
    const inertia = this.carryMotion.advance(
      previous,
      this.pose,
      dt,
      !still && f.grip > 0 && !this.viewer && !this.dir && !this.before,
    );
    const servings = visibleServings(s, f.drink);
    const chairTime = this.place?.chairTime || this.t;
    carryInto(f, this.pose, s, f.grip, f.tip, chairTime, range(f.peek, 0, 0.46), still, inertia, servings, f.slats);
    f.drain.pose(f, s);
    f.fan.cool(dt, s, f.mug);
    this.liquid.advance(f.lag, f.mug, f.turn, servings, dt,
      !still && servings > 0 && !this.viewer && !f.drain.active);
    const freeCup = !still && f.grip > .999 && !f.tip && !f.drain.active && !this.dir && !this.seated &&
      !this.before && !this.viewer && !this.reach && !this.place && !this.panel;
    const speed = freeCup && dt > 0 ?
      Math.hypot(previous.eye[0] - this.pose.eye[0], previous.eye[2] - this.pose.eye[2]) / dt : 0;
    if (f.spill.advance(s, this.liquid, f.mug, speed, freeCup, this.waveSound)) this.persist();
    if (freeCup && servings > 0 && this.liquid.wave > .35) {
      const height = Math.min(this.liquid.wave, (.111 - .022 * servings) / .047, .54);
      f.lag[0] *= height / .35;
      f.lag[2] *= height / .35;
    }
    f.scale = this.pace.scale;
    f.pullIn = g.crtSettings.reducedMotion ? 0 : tubePull(this.t);
    f.focus = range(this.t, 1.68, 2.05);
    f.slide = 0.092 * range(chairTime, 0, 0.4) - 0.067 * range(chairTime, 0.45, 1.04);
    f.swivel = range(chairTime, 0.21, 0.92);
    const gait = this.gait;
    f.body.advance(this.pose, dt, chairTime,
      gait < 0 ? this.motion.stepPhase : gait % 1,
      gait < 0 ? this.motion.support : Math.floor(gait) % 2 ? -1 : 1,
      still, f.pour.pose(s.time));
    if (n.op === 1 && !s.platform && !this.viewer && !this.panel && !this.dir && !f.pane.responding && !this.station.ready) {
      const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
      const focal = f.camera.focalLength(focalLength(s.fov, aspect, f.focus, f.swivel, f.pullIn), aspect);
      this.station.observe(f.pose, focal, aspect, f.slats, s.rail, dt);
    }
    f.wear = still ? Number(s.phones) : clamp(f.wear + (s.phones ? 1 : -1) * dt / 0.63);
    const freeHand = !locked && !this.before && !this.seated && !touch.active && f.grip < .1 &&
      s.cup !== 'hand' && !f.pour.active && !this.reach;
    const pane = f.pane;
    pane.advance(s.time, f.pose, f.slats, this.held || this.paneHeld, freeHand, still,
      s.phase === 'idle' && !this.epilogue, this.presence.exhale);
    const shadow = f.beamHand;
    const wasRaised = shadow.raised;
    if (!f.camera.composing) shadow.unframe();
    // At exposure the fingers drop out of the picture. The same left
    // arm will collect the sheet when it has cleared the rollers.
    const cameraHand = shadow.framed || (f.camera.winding && shadow.wrist[3] > 0);
    shadow.advance(f.pose, s.time, dt, gl.drawingBufferWidth / gl.drawingBufferHeight, still,
      (freeHand || cameraHand) && !pane.active && !this.held && !this.epilogue && !f.projector.lens.adjusting,
      f.projector.running && (!f.camera.active || shadow.framed), this.keys.has(' '), this.keys.has('e'), s.fov);
    if (!shadow.available && wasRaised) {
      this.keys.delete(' ');
      this.keys.delete('e');
    }
    if (wasRaised !== shadow.raised && freeHand)
      this.roomSound.play('cloth', this.pose.eye, 0, shadow.raised ? .94 : .81, .38);
    if (pane.contactSound) {
      this.roomSound.play('pane', pane.pad, 0, .67, .67);
      this.gpu?.catAttention.sound.hear(s.time, pane.pad, .88);
      if (!pane.drawing) this.roomSound.play('swipe', pane.pad, .015, 1.04, .81);
    }
    this.roomSound.stroke(pane);
    if (pane.answerSound) {
      this.roomSound.play('relay', desk(.77, .98, -.13), 0, .9, .92);
      if (!this.panel && !f.camera.active) this.notice('Metro East   /   The sign changed.', 1.8);
    }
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
    // Weight reaches the mattress only on the last part of the approach.
    const loading = this.sleeping ? range(this.place?.progress ?? 1, .7, .969) : 0;
    f.bed += (loading - f.bed) * (still ? 1 : 1 - Math.exp(-dt * (loading > f.bed ? 9 : 6)));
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
    let hit = this.dir ? '' : (verbs[name] ?? this.f.sink.hint(name));
    if (name === 'window' && !held && !this.dir && !this.before && !this.seated) {
      const q = throughGlass(this.pose, this.f.slats);
      if (q && withinReach(this.pose, q, this.f.slats)) hit = this.touchMode ? 'Wipe / draw' : 'Wipe glass';
    }
    if (name === 'projector' && this.f.projector.running)
      hit = this.f.projector.onFilm ? 'Project live' : 'Switch off projector';
    if (name === 'cat' && this.before) hit = this.place ? '' : this.f.catTouch.action;
    if (name === 'fan' && s.fanOn && !this.dir) hit = 'Switch off fan';
    if (name === 'tap' && !this.dir && !this.f.sink.on && (this.f.drain.active || s.basinFilm > .003))
      hit = 'Rinse sink';
    if (name === 'basin' && (this.f.tip > .01 || this.f.grip < .999)) hit = '';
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
    if (['maker', 'counter'].includes(name) && this.f.pour.active)
      hit = this.queued ? 'Pouring…' : 'Pick up after pouring';
    if (this.reach || this.returning || this.f.grip > 0 && this.f.grip < 1 || this.queued) hit = '';
    if (this.f.drain.active && name !== 'hot' && name !== 'cold' && name !== 'tap') hit = '';
    if (name === 'plug' && n.hasSignal && n.notes.length && !n.offline) hit = 'Pull cable';
    const restAction = this.before && !this.place && ['cat', 'sill', 'fan', 'projector'].includes(name);
    const seatAction = this.seated && name !== 'terminal' && name !== 'sit';
    const call = n.incoming && n.seconds > 2 && n.seconds < 18;
    const ending = this.epilogue;
    let header =
      this.until > s.time
        ? this.message
        : call
          ? n.call![0] + '    /    ' + (this.g.save.soundMuted ? n.call![1] : 'Incoming call')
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
        ? hit && seatAction
          ? 'E   ' + hit + '     F3   Lean in     Space   Stand'
          : 'E   Lean in     Space   Stand'
        : this.before
          ? (restAction && hit ? 'E   ' + hit + '     ' : '') +
            (this.sillLean && !this.sillLean.moved && !this.place ? 'W/S   Lean     A/D   Shift     ' : '') +
            'Right click / F10   Get up'
          : hit
            ? 'E    ' + hit
            : held && s.sips && !this.cupBusy
              ? 'C   Sip'
              : this.elapsed < 22
                ? 'WASD   Move     E   Use     F3   Desk     Right click   Settings'
                : '';
    if (call && !hit && !this.dir && !this.seated && !this.before) hint = 'J   Answer     F3   Desk     Right click   Settings';
    if (this.canCapture && !this.touchMode && !this.dir) {
      if (this.mouseLook === 'pending')
        hint =
          'Click   Capture mouse' + (hit || call || this.seated ? '     ' + hint : '     WASD   Move     F10   Settings');
      else if (this.mouseLook === 'drag' && !hit && !call && !this.seated && this.elapsed < 22)
        hint = 'Drag   Look     WASD   Move     F3   Desk     F10   Settings';
    }
    if (!this.dir && !this.seated && !this.before && !this.panel && !this.loopback && !ending) {
      if (n.op === 1 && !s.platform && this.station.ready && !s.clues.includes('Metro East')
          && !call && (name === 'window' || (!hit && this.elapsed > 3 && this.elapsed < 22 && this.mouseLook !== 'pending')))
        hint += '     K   Pin Metro East';
      else if (name === 'window' || name === 'blinds' || (!hit && this.elapsed < 22))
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
    if (n.call && !ending && !this.dir && !this.loopback && !this.g.save.soundMuted) {
      const voice = terminalSounds.dialogue.playing;
      const [name, question, a, b, follow] = n.call;
      const operation = opNumber(n.op);
      const speaker = name.toLowerCase() + '_' + operation;
      const opening = voice === 'kieran_night_' + operation;
      if (this.panel && this.connecting) {
        header = opening ? nightLines[n.op]! : name + '   /   Connecting…';
        hint = (opening ? name + ' on the line     ' : '') + 'Right click / F10   Close';
      } else if (!this.panel && this.phoneCue === speaker + '_follow') {
        // An early reply can be queued behind the caller's first sentence.
        // Don't print the answer until the recording actually starts.
        let line = '';
        if (voice === speaker + '_follow') line = follow;
        else if (voice === speaker + '_call') line = name + '   /   ' + question;
        else if (voice === 'kieran_' + operation + '_a') line = 'Kieran   /   ' + a;
        else if (voice === 'kieran_' + operation + '_b') line = 'Kieran   /   ' + b;
        else if (opening) line = nightLines[n.op]!;
        if (line) {
          if (header && header !== follow && !title) title = header;
          header = line;
        } else if (header === follow && s.time < this.phoneDeadline && terminalSounds.dialogue.pending(this.phoneCue))
          header = '';
      }
    }
    const camera = this.f.camera;
    if (!this.dir && !this.panel && !this.loopback && !ending) {
      if (this.f.pane.drawing) hint = 'Look to draw     Release to lift your hand';
      else if (hit === 'Wipe glass') hint = 'E   Wipe     Hold E + look   Draw';
    }
    if (camera.active) {
      title = this.stats ? this.perf : camera.title;
      hit = camera.composing ? 'Shutter' : camera.gallery ? 'Back' : 'Next shot';
      hint = camera.hint;
      if (!terminalSounds.dialogue.playing && !n.live) header = '';
    } else if (!this.dir && !this.panel && !this.loopback && !ending && !held && !this.seated && !this.before &&
          (name === 'camera' || name === 'window' || (!hit && !call && this.elapsed < 22 && w > 1040)))
      hint += '     F   Camera';
    if (!camera.active && !this.dir && !this.panel && !this.loopback && !ending && !this.before && !this.seated &&
        !this.touchMode && !call && (name === 'projector' || name === 'window' || (!hit && !held && this.f.projector.running)))
      hint += this.f.projector.onFilm ? '     O   Live     Y   Aim' : this.f.projector.running ? '     O   Off     Y   Aim' : '     O   Projector';
    if (!camera.active && !this.touchMode && !this.panel && !this.dir && !ending) {
      if (this.f.beamHand.raised) hint = 'Hold E   Cat ears     F   Frame shadow     Release Space   Lower';
      else if (!call && this.f.beamHand.available) hint += '     Space   Shadow play';
    }
    const framing = this.f.projector.lens.adjusting;
    if (framing) {
      title = 'IRIS   /   ' + Math.round(100 * s.framing[2]) + '%';
      if (!terminalSounds.dialogue.playing && !n.live) header = '';
      hit = '';
      hint = 'Mouse / arrows   Move image     − / +   Size     R   Reset     Y   Done';
    }
    // On touchscreens these captions are arranged around the controls.
    const theme = this.g.activeTheme,
      { fg, bg } = theme;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.touchMode) {
      this.captions.header = header;
      this.captions.title = title;
      this.captions.hit = this.before && !restAction || this.seated && !seatAction ? '' : hit;
    }
    const old = this.previous;
    const loop = this.loopback ? `${n.offline}|${n.notes.join(',')}|${this.echo.join(',')}` : camera.hudKey;
    const over = !camera.active && !framing && s.dot && !!name;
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
    if (!this.paused && camera.active) camera.paint(c, w, h, this.hidden);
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
    if (!camera.active && !framing && !this.dir && !this.panel && !this.loopback && this.t !== 2.05 && s.dot) {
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
    const { camera } = this.f;
    const firing = camera.shutter;
    if (firing) {
      const { f, s } = this;
      const aspect = this.gpu!.g.drawingBufferWidth / this.gpu!.g.drawingBufferHeight;
      const lens = camera.focalLength(focalLength(s.fov, aspect, f.focus, f.swivel, f.pullIn), aspect);
      const board = f.pane.signal[0] >= .55 && f.pane.signal[1] > .02 ? 'reply' :
        f.pane.responding ? 'blank' : 'timetable';
      const view = this.station.photograph(f.pose, lens, aspect, f.slats, s.rail, board);
      camera.subject = view === 'service' && (s.platform || this.g.night.op !== 1) ?
        'station' : view || (f.beamHand.framed ? 'shadow' : this.hit);
    }
    this.gpu!.draw(this.g.night, this.s, this.f, hud ?? this.hud, this.profiler);
    if (firing && camera.mode === 'develop' && !camera.failed) {
      const n = this.g.night, print = camera.album.frames[camera.selected];
      if (print?.contact && camera.subject === 'service' && !n.data.pins.some(p => p.id === stationPrint)) {
        const stamp = clock(n), session = this.g.network;
        void print.contact.then(contact => {
          if (session !== this.g.network || this.g.night !== n || !camera.album.frames.includes(print)) return;
          const filed = n.fileStationPrint(contact, print.serial, stamp);
          if (camera.mode === 'develop' && camera.album.frames[camera.selected] === print) camera.filed = filed;
        });
      }
      if (print && camera.subject === 'reply')
        pin(n, 'Return signal', 'I drew on my window. The departure board drew it back, stroke for stroke. Who can see into 4B?');
      this.roomSound.play('shutter', this.pose.eye);
      this.gpu!.catAttention.sound.hear(this.s.time, this.pose.eye, 1);
      this.roomSound.play('eject', this.pose.eye, .29);
      this.persist();
    }
    const cat = this.gpu!.catAttention;
    if (cat.chirp) this.roomSound.play('trill', cat.voice, 0, .989 + .012 * this.s.catTrust);
    if (cat.purr) this.roomSound.play('purr', cat.voice);
    if (cat.rest.lick) this.roomSound.play('lick', [...cat.rest.pad], 0, 1.03, .86);
    if (cat.rest.brush) {
      const repeat = cat.rest.alternate;
      this.roomSound.play('brush', [...cat.rest.pad], 0, 1.14 + .26 * repeat, .44 - .101 * repeat);
    }
    if (cat.rest.land) this.roomSound.play('settle', [-.061, .58, -2.64], 0, 1.09, .43);
    if (cat.scent.sound) {
      const first = cat.scent.sound === 1;
      this.roomSound.play('sniff', [...cat.scent.nose], 0, first ? 1 : 1.15, first ? 1.32 : 1.08);
    }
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
