import { sceneScale } from './pacing';
import { housewares } from './housewares';
import { Runoff, runoffVertex, runoffFragment, floatsPerDrop } from './runoff';
import { behindLens } from './peephole';
import { pixels, windowRects } from './visibility';
import { Pinboard } from './pinboard';
import { vertex, depth, fragment, fullscreen, scatter, highlights, post } from './shaders';
import { Atlas, voxels, probes, tileSize, layers } from './mesh';
import type { SceneData } from './build';
import {
  type Pose,
  type Vec,
  desk,
  forward,
  dot,
  sub,
  cross,
  rotate,
  headsetPose,
  lamp,
  tv,
  range,
  tubeRect,
} from './space';
import { clock } from './story';
import { antialiasModes, climate, lights, locations, trains, type Flat } from './state';
import { HudTexture } from '../render/hudTexture';
import { crtInk } from '../render/crt';
import type { HudFrame } from '../render/types';
import type { NightShift } from '../game/night';

type GL = WebGL2RenderingContext;
function link(g: GL, v: string, f: string) {
  const program = g.createProgram()!;
  for (const [type, src] of [
    [g.VERTEX_SHADER, v],
    [g.FRAGMENT_SHADER, f],
  ] as const) {
    const shader = g.createShader(type)!;
    g.shaderSource(shader, src);
    g.compileShader(shader);
    g.attachShader(program, shader);
    g.deleteShader(shader);
  }
  g.linkProgram(program);
  return program;
}

// Queue all shader stages while the worker is preparing the buffers. With
// parallel linking, querying LINK_STATUS early would stall the UI thread.
export class ScenePrograms {
  private extension = this.g.getExtension('KHR_parallel_shader_compile');
  readonly model = link(this.g, vertex, fragment);
  readonly shade = link(this.g, vertex, depth);
  readonly scatter = link(this.g, fullscreen, scatter);
  readonly extract = link(this.g, fullscreen, highlights);
  readonly runoff = link(this.g, runoffVertex, runoffFragment);
  readonly finish = link(this.g, fullscreen, post);
  private programs = [this.model, this.shade, this.extract, this.finish, this.runoff, this.scatter];
  constructor(readonly g: GL) {}
  ready() {
    const { g, extension } = this;
    if (extension && this.programs.some((p) => !g.getProgramParameter(p, extension.COMPLETION_STATUS_KHR)))
      return false;
    for (const p of this.programs) {
      if (g.getProgramParameter(p, g.LINK_STATUS)) continue;
      const stages = (g.getAttachedShaders(p) ?? []).map((shader) => g.getShaderInfoLog(shader));
      throw new Error(
        [...stages, g.getProgramInfoLog(p)].filter(Boolean).join('\n') || 'World shader failed',
      );
    }
    return true;
  }
  dispose() {
    for (const p of this.programs) this.g.deleteProgram(p);
  }
}
// Shader specialisation strips unused uniforms from the depth program.
const uniforms = new WeakMap<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
function location(g: GL, p: WebGLProgram, name: string) {
  let cache = uniforms.get(p);
  if (!cache) uniforms.set(p, (cache = new Map()));
  let loc = cache.get(name);
  if (loc === undefined) cache.set(name, (loc = g.getUniformLocation(p, name)));
  return loc;
}
function texture(g: GL, levels = false) {
  const t = g.createTexture()!;
  g.bindTexture(g.TEXTURE_2D, t);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, levels ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  return t;
}
function upload(g: GL, t: WebGLTexture, c: HTMLCanvasElement, mip = false) {
  g.bindTexture(g.TEXTURE_2D, t);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
  if (mip) g.generateMipmap(g.TEXTURE_2D);
}
class Target {
  fb = this.g.createFramebuffer()!;
  tex = texture(this.g, this.mip);
  depth = this.withDepth ? texture(this.g) : null;
  w = 0;
  h = 0;
  constructor(
    private g: GL,
    private withDepth = false,
    private mip = false,
    private shadow = false,
  ) {}
  bind(w: number, h: number) {
    const g = this.g;
    g.bindFramebuffer(g.FRAMEBUFFER, this.fb);
    g.viewport(0, 0, w, h);
    if (this.w === w && this.h === h) return;
    this.w = w;
    this.h = h;
    g.bindTexture(g.TEXTURE_2D, this.tex);
    if (this.shadow) {
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
      g.texImage2D(g.TEXTURE_2D, 0, g.DEPTH_COMPONENT24, w, h, 0, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.tex, 0);
      g.drawBuffers([g.NONE]);
      g.readBuffer(g.NONE);
    } else {
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.tex, 0);
    }
    if (this.depth) {
      g.bindTexture(g.TEXTURE_2D, this.depth);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
      g.texImage2D(g.TEXTURE_2D, 0, g.DEPTH_COMPONENT24, w, h, 0, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.depth, 0);
    }
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE)
      throw Error('World render target incomplete');
  }
  finish() {
    if (this.mip) {
      this.g.bindTexture(this.g.TEXTURE_2D, this.tex);
      this.g.generateMipmap(this.g.TEXTURE_2D);
    }
  }
  dispose() {
    this.g.deleteFramebuffer(this.fb);
    this.g.deleteTexture(this.tex);
    this.g.deleteTexture(this.depth);
  }
}
export interface Frame {
  mug: Vec;
  grip: number;
  lag: Vec;
  turn: number;
  elbow: Vec;
  reach: number;
  peek: number;
  visitor: 0 | 1 | 2;
  pullIn: number;
  tip: number;
  cord: number;
  since: number;
  pose: Pose;
  focus: number;
  slide: number;
  swivel: number;
  wear: number;
  drawer: number;
  plug: number;
  slats: number;
  lamp: number;
  roomLight: number;
  alert: number;
  patch: Vec;
  wipe: number;
  office: number;
  off: boolean;
  bed: number;
  fixed: number;
  dawn: number;
  scale: number;
}
export class Renderer4B {
  private model = this.programs.model;
  private shade = this.programs.shade;
  private extract = this.programs.extract;
  private shafts = new Target(this.g, false, true);
  private glow = new Target(this.g, false, true);
  private finish = this.programs.finish;
  private vao = this.g.createVertexArray()!;
  private buffer = this.g.createBuffer()!;
  private index = this.g.createBuffer()!;
  private bounce = this.g.createTexture()!;
  private volume = this.g.createTexture()!;
  private surfaces = this.g.createTexture()!;
  private runoff = new Runoff();
  private rainSurface = new Target(this.g);
  private rainVAO = this.g.createVertexArray()!;
  private drops = this.g.createBuffer()!;
  private backdrop = texture(this.g);
  private copiedWidth = 0;
  private copiedHeight = 0;
  private skylight = new Target(this.g, false, false, true);
  private reflected = '';
  private refreshed = -1;
  private scene = new Target(this.g, true);
  sceneScale = 1;
  private mirror = new Target(this.g, true);
  private floor = new Target(this.g, true, true);
  private floorKey = '';
  private floorUpdate = -1;
  private shadow = new Target(this.g, false, false, true);
  private paper = texture(this.g, true);
  private hud = new HudTexture(this.g);
  private files = new Pinboard();
  private cards = texture(this.g, true);
  private scope = texture(this.g, true);
  private telemetry = document.createElement('canvas');
  private horizon = 0;
  private hall = 0;
  private sky = 0;
  private interior = 0;
  private exterior = 0;
  private end = 0;
  private reflectedEnd = 0;
  private practicalAtlas = new Target(this.g, false, false, true);
  private fixturesKey = '';
  private lastBed = -1;
  private table = new Target(this.g, true, true);
  private tableKey = '';
  private tableUpdate = -1;
  private shadowKey = '';
  private lastScope = -5;
  readonly maxSceneSize = Math.min(
    this.g.getParameter(this.g.MAX_TEXTURE_SIZE),
    this.g.getParameter(this.g.MAX_RENDERBUFFER_SIZE),
  );
  readonly terminal = new Target(this.g, false, true);
  readonly focusedTerminal = new Target(this.g);
  constructor(
    readonly g: GL,
    private programs: ScenePrograms,
    mesh: SceneData,
    readonly prepared: string,
  ) {
    const atlas = new Atlas();
    for (const id of mesh.labels) atlas.tile(id);
    this.interior = mesh.interior;
    this.horizon = mesh.horizon;
    this.hall = mesh.hall;
    this.sky = mesh.sky;
    this.exterior = mesh.exterior;
    this.end = mesh.end;
    this.reflectedEnd = mesh.indices.length;
    housewares(atlas.canvas.getContext('2d')!);
    upload(g, this.paper, atlas.canvas, true);
    const filter = g.getExtension('EXT_texture_filter_anisotropic');
    const samples = filter ? Math.min(4, g.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
    if (filter) g.texParameterf(g.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, samples);
    this.telemetry.width = 320;
    this.telemetry.height = 400;
    g.bindVertexArray(this.rainVAO);
    g.bindBuffer(g.ARRAY_BUFFER, this.drops);
    g.bufferData(g.ARRAY_BUFFER, this.runoff.instances.byteLength, g.DYNAMIC_DRAW);
    for (let i = 0; i < 2; i++) {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, i === 0 ? 4 : 2, g.FLOAT, false, floatsPerDrop * 4, i * 16);
      g.vertexAttribDivisor(i, 1);
    }
    g.bindVertexArray(this.vao);
    g.bindBuffer(g.ARRAY_BUFFER, this.buffer);
    g.bufferData(g.ARRAY_BUFFER, mesh.vertices, g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.index);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, mesh.indices, g.STATIC_DRAW);
    const attribute = (i: number, size: number, type: number, offset: number, normalized = false) => {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, size, type, normalized, 28, offset);
    };
    attribute(0, 3, g.FLOAT, 0);
    attribute(1, 3, g.BYTE, 12, true);
    attribute(2, 2, g.FLOAT, 16);
    attribute(3, 3, g.UNSIGNED_BYTE, 24, true);
    attribute(4, 1, g.UNSIGNED_BYTE, 15);
    attribute(5, 1, g.UNSIGNED_BYTE, 27);
    g.bindVertexArray(null);

    g.bindTexture(g.TEXTURE_3D, this.bounce);
    g.texImage3D(
      g.TEXTURE_3D,
      0,
      g.RGBA8,
      probes.x,
      probes.y,
      probes.z,
      0,
      g.RGBA,
      g.UNSIGNED_BYTE,
      mesh.bounce,
    );
    g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    for (const wrap of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R])
      g.texParameteri(g.TEXTURE_3D, wrap, g.CLAMP_TO_EDGE);
    g.bindTexture(g.TEXTURE_3D, this.volume);
    g.texImage3D(g.TEXTURE_3D, 0, g.RG8, voxels.x, voxels.y, voxels.z, 0, g.RG, g.UNSIGNED_BYTE, mesh.volume);
    g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    for (const wrap of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R])
      g.texParameteri(g.TEXTURE_3D, wrap, g.CLAMP_TO_EDGE);
    g.bindTexture(g.TEXTURE_2D_ARRAY, this.surfaces);
    g.texImage3D(
      g.TEXTURE_2D_ARRAY,
      0,
      g.RGBA8,
      tileSize,
      tileSize,
      layers,
      0,
      g.RGBA,
      g.UNSIGNED_BYTE,
      mesh.materials,
    );
    g.generateMipmap(g.TEXTURE_2D_ARRAY);
    g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    // Retain grain across the width of a grazing plank without sampling
    // the full-resolution material down its length.
    if (filter) g.texParameterf(g.TEXTURE_2D_ARRAY, filter.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(2, samples));
    g.bindTexture(g.TEXTURE_2D, this.backdrop);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, null);
  }
  private drawRain() {
    const g = this.g;
    // Keep the entire height field on the card. Only the small array of
    // changing splats crosses the bus each frame.
    const width = this.rainSurface.w || Math.min(3072, g.getParameter(g.MAX_TEXTURE_SIZE));
    this.rainSurface.bind(width, width / 4);
    g.useProgram(this.programs.runoff);
    g.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    g.bindVertexArray(this.rainVAO);
    g.bindBuffer(g.ARRAY_BUFFER, this.drops);
    if (this.runoff.visible)
      g.bufferSubData(g.ARRAY_BUFFER, 0, this.runoff.instances, 0, this.runoff.visible * floatsPerDrop);
    g.disable(g.DEPTH_TEST);
    g.enable(g.BLEND);
    g.blendEquation(g.MAX);
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, this.runoff.visible);
    g.blendEquation(g.FUNC_ADD);
    g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.bindVertexArray(null);
  }
  private drawRange(from: number, to: number) {
    this.g.drawElements(this.g.TRIANGLES, to - from, this.g.UNSIGNED_INT, from * 4);
  }
  private feed(n: NightShift, s: Flat, f: Frame, levels: number[]) {
    if (Math.abs(s.time - this.lastScope) < 0.17) return;
    this.lastScope = s.time;
    if (this.files.update(n)) upload(this.g, this.cards, this.files.sheet, true);
    const c = this.telemetry.getContext('2d')!;
    c.fillStyle = '#061617';
    c.fillRect(0, 0, 320, 400);
    const name = s.rule || n.data.monitors[0] || '';
    const sample = n.samples.get(name);
    c.fillStyle = sample?.alert ? '#ff9b48' : '#95ffda';
    c.font = 'bold 22px monospace';
    c.fillText(n.route.toUpperCase() + '   /   ' + n.clockLabel, 21, 42);
    c.font = '16px monospace';
    c.fillText(n.target, 21, 75, 270);
    const idle = !sample && n.game.defense.trace === 0 && n.game.defense.maxTraceSeen === 0;
    if (idle) {
      c.font = 'bold 13px monospace';
      c.fillText('EAST / AC', 226, 95);
    }
    c.strokeStyle = '#164238';
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i <= 9; i++) {
      c.moveTo(20, 103 + i * 16);
      c.lineTo(300, 103 + i * 16);
    }
    for (let i = 0; i <= 14; i++) {
      c.moveTo(20 + i * 20, 103);
      c.lineTo(20 + i * 20, 247);
    }
    c.stroke();
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 3;
    c.beginPath();
    if (!idle) {
      // Player programs and trace activity always take over the scope.
      const points = sample?.history ?? [n.game.defense.trace, n.game.defense.maxTraceSeen];
      for (let i = 0; i < points.length; i++)
        c.lineTo(22 + (i * 274) / Math.max(1, points.length - 1), 247 - Math.min(133, points[i]! * 1.3));
    } else {
      // Model the idle pickup on the East line as a damped signal.
      // Its amplitude peaks at the platform and dies during a power cut.
      const gain = levels[0]! * (0.25 + 0.75 * Math.exp(-Math.abs(trains(s.rail)) * 0.075));
      const phase = n.game.crtSettings.reducedMotion ? 0 : s.time * 3;
      for (let i = 0; i < 140; i++) {
        const d = (i - 69) * 0.22;
        const signal = Math.sin(d * 3.4 + phase) * Math.exp(-Math.abs(d) * 0.63);
        const hum = 2.8 * Math.sin(d * 5.2 + phase) + 1.7 * Math.sin(d * 9.6 - phase);
        c.lineTo(21 + 2 * i, 171 - gain * (64 * signal + hum));
      }
    }
    c.shadowBlur = idle ? 4 : 0;
    c.shadowColor = String(c.fillStyle);
    c.stroke();
    c.shadowBlur = 0;
    c.font = 'bold 17px monospace';
    c.fillText(
      sample ? name + '   ' + sample.value : 'TRACE    ' + Math.round(n.game.defense.trace) + '%',
      21,
      278,
      276,
    );
    c.fillText(n.game.packetBus.totalTicks + '  PACKETS', 21, 308);
    // Separate banks for rail, residential, Helion and local power.
    for (let bank = 0; bank < 4; bank++) {
      for (let i = 0; i < 10; i++) {
        c.fillStyle = i < Math.round(10 * levels[bank]!) ? '#64eea1' : '#19382c';
        c.fillRect(22 + bank * 71 + i * 6.6, 322, 4, 8);
      }
    }
    c.fillStyle = '#ffae60';
    c.font = 'bold 18px monospace';
    const ghost = (n.op === 16 && n.game.missionCompleted) || (n.op === 17 && !n.game.missionCompleted);
    c.fillText(
      ghost
        ? 'I CAN FINISH THIS WITHOUT YOU_'.slice(0, 1 + Math.floor((n.op === 16 ? f.since : n.seconds) * 3))
        : 'UPS   /   ' + (levels[3] ? 'AC' : 'BATTERY'),
      21,
      364,
      278,
    );
    upload(this.g, this.scope, this.telemetry, true);
  }
  draw(n: NightShift, s: Flat, f: Frame, hud: HudFrame) {
    const g = this.g,
      w = g.drawingBufferWidth,
      h = g.drawingBufferHeight;
    g.activeTexture(g.TEXTURE0);
    const power = lights(s),
      weather = climate(s.seed, s.time);
    if (n.op === 14 && s.pending === 14) power[2] = 1 - range(f.since, 0.6, 1.3) + range(f.since, 2.4, 3.8);
    if (n.op === 17 && s.pending === 17) {
      power[2] = range(f.since, 0, 4);
      if (s.order === 'rail') power[1] = range(f.since, 1, 5);
      else power[0] = range(f.since, 1, 5);
    }
    if (n.op === 1 || n.op === 15 || n.op === 18) weather[1] = Math.min(0.74, weather[1]!);
    if (n.op === 8) weather[1] = Math.max(0.92, weather[1]!);
    this.feed(n, s, f, power);
    const yard = power.reduce((a, b) => a + b, 0) / 4;
    const hall = f.peek >= behindLens;
    const res = sceneScale(s.antialias, f.scale, f.focus, w, h, this.maxSceneSize);
    this.sceneScale = res;
    const lensSize = Math.round(Math.min(w, h) * res);
    const W = hall ? lensSize : Math.round(w * res),
      H = hall ? lensSize : Math.round(h * res);
    const look = forward(f.pose),
      right = rotate([1, 0, 0], f.pose.yaw),
      up = cross(right, look);
    // In portrait, ease towards a horizontal field of view as the chair turns.
    const framing = 1 - f.swivel * (1 - f.focus) * Math.max(0, 1 - w / h);
    const tan = hall ? 0.52 : framing / Math.tan(((s.fov - 6 * f.focus - 5 * f.pullIn) * Math.PI) / 360);
    const train = trains(s.rail);
    const busTime = s.time % 49;
    const pour = s.time - s.poured;
    const headphones = headsetPose(f.pose, f.wear, f.swivel, f.slide);
    const params = {
      time: s.time,
      turn: f.turn,
      reach: f.reach,
      grip: f.grip,
      tip: f.tip,
      cord: f.cord,
      fillCup: s.sips * range(pour, 0.47, 1.17),
      carafe: s.cup === 'counter' ? range(pour, 0, 0.49) - range(pour, 1.19, 1.61) : 0,
      detail: f.scale,
      stream: Number(pour > 0.46 && pour < 1.17 && s.cup === 'counter'),
      brewing: s.brew >= 0 && s.time - s.brew < 6 ? 1 : 0,
      calm: Number(n.game.crtSettings.reducedMotion),
      wetRing: 1 - range(s.time - s.ringAt, 20, 115),
      missingRing: Number(n.op === 9 && s.gap.includes('damp ring')),
      doors: power[0]! * (range(s.rail, 7.2, 8.2) - range(s.rail, 12.4, 13.3)),
      late: s.phase === 'wave' ? 1 - range(s.elapsed, 7.91, 8.22) : power[3]!,
      amber: Number(s.amber),
      beat: n.op === 16 && n.game.missionCompleted ? range(f.since, 0.5, 2.8) : 0,
      news: f.since * 0.67,
      recorded: Number(n.game.packetBus.totalTicks % 2),
      dark: 1 - power[2]!,
      focus: f.focus,
      peek: f.peek,
      pullIn: f.pullIn,
      visitor: f.visitor,
      slide: f.slide,
      swivel: f.swivel,
      worn: Number(f.wear === 1),
      drawer: f.drawer,
      cable: f.plug,
      slats: f.slats,
      blanket: f.bed,
      switched: f.lamp,
      // Perceptual control, applied only to the fixed apartment fixtures.
      roomLight: power[3]! * f.roomLight ** 2,
      alert: s.output === 'lamp' && s.lamp ? f.alert * power[3]! : 0,
      off: Number(f.off),
      train,
      railTime: s.rail,
      bus: Math.max(-45, Math.min(45, (busTime < 15 ? busTime - 15 : busTime < 23 ? 0 : busTime - 23) * 3.2)),
      lease: s.phase === 'retained' ? 1 : power[2]!,
      dawn: f.dawn,
      office: f.office,
      fixedSign: f.fixed,
      ringing: (n.incoming && n.seconds < 18) || n.knock || s.pending === 11 ? 1 : 0,
      op: n.op,
      wipe: f.wipe,
      night: s.phase === 'wave' ? 0 : s.phase === 'dark' ? range(s.elapsed, 1.5, 2.1) : 1,
      watch: f.alert,
      bulletin: Number(s.morning === 'glass-house' && f.dawn > 0.3),
      heat: s.sips && !s.cold ? 1 - range(s.time - s.poured, 14, 54) : 0,
    };
    const set = (p: WebGLProgram) => {
      g.useProgram(p);
      for (const [k, v] of Object.entries(params)) g.uniform1f(location(g, p, k), v);
      g.uniform3fv(location(g, p, 'lamp'), lamp);
      g.uniform4fv(location(g, p, 'headsetPose'), headphones);
      g.uniform3fv(location(g, p, 'mug'), f.mug);
      g.uniform3fv(location(g, p, 'elbow'), f.elbow);
      g.uniform3fv(location(g, p, 'lag'), f.lag);
      g.uniform3fv(location(g, p, 'ringPos'), locations[s.ring]);
      g.uniform3fv(location(g, p, 'otherRing'), desk(-0.35, 0.8, 0.237));
      g.uniform4fv(
        location(g, p, 'displayTime'),
        clock(n)
          .replace(':', '')
          .split('')
          .map((v) => Number(v) || 0)
          .slice(0, 4),
      );
    };
    const bind = (p: WebGLProgram, k: string, t: WebGLTexture, i: number) => {
      g.activeTexture(g.TEXTURE0 + i);
      g.bindTexture(g.TEXTURE_2D, t);
      g.uniform1i(location(g, p, k), i);
    };
    const tier = f.scale < 0.8 ? 512 : 1024;
    const { main, either, top } = windowRects(f.pose, tan, w / h);
    const outside = !hall && either && f.focus <= 0.82;
    const rect = outside ? pixels(either, W, H) : null;
    // Retain the moving water and cached fixture shadows on the first
    // two adaptive steps. Drop the additional cameras before those cues.
    const retainDetail = f.scale >= 0.72;
    const wet = !!rect && retainDetail;
    if (wet && this.runoff.update(s.seed, s.time, weather[0]!, weather[2]!)) this.drawRain();
    g.enable(g.DEPTH_TEST);
    g.depthFunc(g.LEQUAL);
    g.depthMask(true);
    g.disable(g.BLEND);
    g.disable(g.CULL_FACE);
    g.bindVertexArray(this.vao);

    const key = [
      tier,
      s.cup,
      ...(f.grip > 0 ? f.mug.map((v) => Math.round(v * 36)) : []),
      Math.round(f.grip * 22),
      Math.round(f.turn * 20),
      Math.round(params.carafe * 20),
      Math.round(f.slide * 45),
      Math.round(f.swivel * 48),
      f.wear,
      Math.round(f.drawer * 4),
      Math.round(f.slats * 32),
      Math.round(f.bed * 12),
      Math.round(f.plug * 8),
      Math.round(f.tip * 6),
    ].join();
    if (!hall && this.shadowKey !== key) {
      this.shadowKey = key;
      this.shadow.bind(tier, tier);
      set(this.shade);
      g.uniform1i(location(g, this.shade, 'pass'), 2);
      g.clear(g.DEPTH_BUFFER_BIT);
      this.drawRange(0, this.interior);
      this.skylight.bind(tier * 2, tier);
      g.uniform1i(location(g, this.shade, 'pass'), 3);
      g.clear(g.DEPTH_BUFFER_BIT);
      this.drawRange(0, this.interior);
    }
    // The lantern is stationary and the movable bedding is in its reach.
    // The two kitchen tiles also follow the pot and wrist. Changes at the
    // desk never force a rebuild of the other six projections.
    const fixtures = !hall && retainDetail && params.roomLight > 0.001;
    const bed = Math.round(f.bed * 15);
    const fixtureKey = [
      bed,
      Math.round(params.carafe * 31),
      s.cup,
      ...(f.mug[0] < -2.42 && f.grip > 0
        ? [...f.mug, f.reach, f.tip, f.turn].map((v) => Math.round(v * 45))
        : []),
    ].join();
    if (fixtures && this.fixturesKey !== fixtureKey) {
      const size = 512;
      const all = bed !== this.lastBed;
      this.lastBed = bed;
      this.fixturesKey = fixtureKey;
      this.practicalAtlas.bind(size * 4, size * 2);
      set(this.shade);
      g.enable(g.SCISSOR_TEST);
      for (let face = all ? 0 : 6; face < 8; face++) {
        const x = (face % 4) * size,
          y = Math.floor(face / 4) * size;
        g.viewport(x, y, size, size);
        g.scissor(x, y, size, size);
        g.clear(g.DEPTH_BUFFER_BIT);
        g.uniform1i(location(g, this.shade, 'pass'), 6 + face);
        this.drawRange(this.end, this.reflectedEnd);
      }
      g.disable(g.SCISSOR_TEST);
    }
    const p = this.model;
    set(p);
    g.uniform2f(location(g, p, 'lens'), (tan * H) / W, tan);
    g.uniform3fv(location(g, p, 'tube'), tv);
    g.uniform3fv(location(g, p, 'clearSpot'), f.patch);
    g.uniform2fv(location(g, p, 'tubeRect'), tubeRect(w / h));
    const crt = n.game.crtSettings;
    const [r, green, b] = crtInk(n.game.activeTheme, crt.tintMode);
    g.uniform4f(location(g, p, 'tubeInk'), r, green, b, crt.enabled ? crt.tint / 100 : 0);
    // At the chair the glass spans ~0.29 times the focal scale. Leave
    // at least 2.4 pixels per scanline at the tightest pitch to avoid moiré.
    const seatedHeight = 0.29 * Math.min(w, h, W, H) / Math.tan(s.fov * Math.PI / 360);
    const raster = Math.min(576, Math.round(seatedHeight / 1.2));
    g.uniform2f(location(g, p, 'tubeRaster'), raster / crt.pitch, crt.enabled ? crt.scanlines / 100 : 0);
    g.uniform4fv(location(g, p, 'power'), power);
    g.uniform4fv(location(g, p, 'weather'), weather);
    bind(p, 'practicalDepth', fixtures ? this.practicalAtlas.tex : this.shadow.tex, 12);
    g.uniform1i(location(g, p, 'practicalsOn'), Number(fixtures));
    bind(p, 'lacquer', this.paper, 13);
    g.uniform1i(location(g, p, 'deskReflection'), 0);
    bind(p, 'runoff', wet ? this.rainSurface.tex : this.paper, 15);
    bind(p, 'paper', this.paper, 0);
    bind(p, 'screen', this.terminal.tex, 1);
    bind(p, 'depthMap', this.shadow.tex, 2);
    bind(p, 'scope', this.scope, 3);
    bind(p, 'cards', this.cards, 6);
    bind(p, 'mirror', this.paper, 4);
    bind(p, 'varnish', this.paper, 11);
    bind(p, 'sunMap', this.skylight.tex, 7);
    g.activeTexture(g.TEXTURE14);
    g.bindTexture(g.TEXTURE_3D, this.bounce);
    g.uniform1i(location(g, p, 'bounceField'), 14);
    g.activeTexture(g.TEXTURE8);
    g.bindTexture(g.TEXTURE_3D, this.volume);
    g.uniform1i(location(g, p, 'lightField'), 8);
    g.activeTexture(g.TEXTURE9);
    g.bindTexture(g.TEXTURE_2D_ARRAY, this.surfaces);
    g.uniform1i(location(g, p, 'materials'), 9);
    bind(p, 'backdrop', this.backdrop, 10);
    const camera = (mode: 0 | 1 | 4 | 5) => {
      const m = mode === 1 ? -1 : 1;
      for (const [k, v] of [
        ['eye', f.pose.eye],
        ['front', look],
        ['rightV', right],
        ['upV', up],
      ] as const)
        g.uniform3f(
          location(g, p, k),
          v[0],
          mode === 5 ? (k === 'eye' ? 1.6 : 0) - v[1] : mode === 4 ? -v[1] : v[1],
          v[2] * m - (mode === 1 && k === 'eye' ? 6.024 : 0),
        );
      g.uniform1i(location(g, p, 'pass'), mode);
    };
    g.activeTexture(g.TEXTURE5);

    const mirrorKey = [
      W,
      H,
      ...f.pose.eye.map((v) => Math.round(v * 512)),
      ...look.map((v) => Math.round(v * 1024)),
      tan,
      Math.round(f.lamp * 50),
      Math.round(params.roomLight * 100),
      Math.round(f.slats * 60),
      Math.round(f.grip * 30),
      s.cup,
      f.slide,
      f.swivel,
      f.wear,
      params.off,
    ].join();
    if (
      !hall &&
      main &&
      f.focus === 0 &&
      (this.reflected !== mirrorKey || Math.abs(s.time - this.refreshed) > 0.137)
    ) {
      this.reflected = mirrorKey;
      this.refreshed = s.time;
      this.mirror.bind(
        Math.max(4, Math.round(W / (tier === 512 ? 4 : 3))),
        Math.max(4, Math.round(H / (tier === 512 ? 4 : 3))),
      );
      camera(1);
      g.enable(g.SCISSOR_TEST);
      g.scissor(...pixels(main, this.mirror.w, this.mirror.h));
      g.clearColor(0.014, 0.019, 0.02, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      this.drawRange(this.end, this.reflectedEnd);
      g.disable(g.SCISSOR_TEST);
    }
    if (this.mirror.w) bind(p, 'mirror', this.mirror.tex, 4);
    g.activeTexture(g.TEXTURE5);
    // No floor can be seen above this elevation. Render the reflected
    // frustum at quarter size and blur it with roughness-dependent mips.
    const floor = !hall && tier > 512 && f.focus === 0 && f.pose.pitch < Math.atan(1 / tan) - 0.142;
    if (floor && (this.floorKey !== mirrorKey || Math.abs(s.time - this.floorUpdate) > 0.147)) {
      this.floorKey = mirrorKey;
      this.floorUpdate = s.time;
      this.floor.bind(Math.max(4, W >> 2), Math.max(4, H >> 2));
      camera(4);
      g.enable(g.SCISSOR_TEST);
      const above = Math.tan(-f.pose.pitch - 0.123) * tan;
      g.scissor(0, 0, this.floor.w, Math.ceil(this.floor.h * Math.min(1, Math.max(0, 0.51 + above * 0.5))));
      g.clearColor(0.027, 0.053, 0.077, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      this.drawRange(this.end, this.reflectedEnd);
      if (outside) this.drawRange(this.horizon, this.sky);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      this.floor.finish();
      g.disable(g.SCISSOR_TEST);
    }
    // Reflect the actual monitor, chair and lamps across the polished
    // writing surface. Blur from the mip pyramid follows local roughness.
    const table = !hall && tier > 512 && f.focus === 0 && top;
    if (table && (this.tableKey !== mirrorKey || Math.abs(s.time - this.tableUpdate) > 0.088)) {
      this.tableUpdate = s.time;
      this.tableKey = mirrorKey;
      this.table.bind(Math.max(4, Math.round(W / 3)), Math.max(4, Math.round(H / 3)));
      camera(5);
      g.clearColor(0.021, 0.036, 0.059, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.enable(g.SCISSOR_TEST);
      g.scissor(...pixels(table, this.table.w, this.table.h));
      this.drawRange(this.end, this.reflectedEnd);
      if (outside) this.drawRange(this.horizon, this.sky);
      g.disable(g.SCISSOR_TEST);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      this.table.finish();
    }
    if (table) bind(p, 'lacquer', this.table.tex, 13);
    g.uniform1i(location(g, p, 'deskReflection'), Number(!!table));
    if (floor) bind(p, 'varnish', this.floor.tex, 11);
    g.uniform1i(location(g, p, 'floorReflection'), Number(floor));
    g.activeTexture(g.TEXTURE5);
    this.scene.bind(W, H);
    camera(0);
    g.uniform2f(location(g, p, 'view'), W, H);
    g.clearColor(
      0.047 + yard * 0.087 + f.dawn * 0.48,
      0.081 + yard * 0.24 + f.dawn * 0.25,
      0.098 + yard * 0.283 + f.dawn * 0.14,
      1,
    );
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    if (hall) this.drawRange(this.hall, this.end);
    else this.drawRange(0, this.interior);
    if (rect) {
      g.enable(g.SCISSOR_TEST);
      g.scissor(...rect);
      this.drawRange(this.horizon, this.sky);
      if (tier > 512) this.drawRange(this.interior, this.horizon);
      this.drawRange(this.sky, this.exterior);
      g.disable(g.SCISSOR_TEST);
    }
    // Keep the opaque scene entirely on the GPU. Sample it again through
    // individual droplets only while the glazing is in view.
    const refract = wet && f.focus === 0;
    g.uniform1i(location(g, p, 'refractGlass'), Number(refract));
    if (refract) {
      g.bindTexture(g.TEXTURE_2D, this.backdrop);
      if (this.copiedWidth !== W || this.copiedHeight !== H) {
        this.copiedWidth = W;
        this.copiedHeight = H;
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      }
      g.copyTexSubImage2D(g.TEXTURE_2D, 0, rect[0], rect[1], ...rect);
    }
    g.enable(g.BLEND);
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    g.depthMask(false);
    if (!hall) this.drawRange(this.exterior, this.hall);
    g.disable(g.BLEND);
    g.disable(g.DEPTH_TEST);
    g.depthMask(true);
    g.bindVertexArray(null);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    const shafts = !hall && tier > 512 && f.focus < 0.92;
    if (shafts) {
      g.activeTexture(g.TEXTURE5);
      this.shafts.bind(Math.max(1, W >> 2), Math.max(1, H >> 2));
      const fog = this.programs.scatter;
      g.useProgram(fog);
      bind(fog, 'depth', this.scene.depth!, 0);
      bind(fog, 'depthMap', this.shadow.tex, 2);
      bind(fog, 'sunMap', this.skylight.tex, 7);
      g.uniform3fv(location(g, fog, 'eye'), f.pose.eye);
      g.uniform3fv(location(g, fog, 'front'), look);
      g.uniform3fv(location(g, fog, 'upV'), up);
      g.uniform3fv(location(g, fog, 'rightV'), right);
      g.uniform2f(location(g, fog, 'lens'), (tan * H) / W, tan);
      g.uniform3fv(location(g, fog, 'lamp'), lamp);
      g.uniform4fv(location(g, fog, 'power'), power);
      g.uniform4fv(location(g, fog, 'weather'), weather);
      g.uniform1f(location(g, fog, 'switched'), f.lamp);
      g.uniform1f(location(g, fog, 'roomLight'), params.roomLight);
      g.uniform1f(location(g, fog, 'dawn'), f.dawn);
      g.uniform1f(location(g, fog, 'train'), train);
      g.uniform1f(location(g, fog, 'alert'), params.alert);
      g.drawArrays(g.TRIANGLES, 0, 3);
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      this.shafts.finish();
    }
    this.glow.bind(Math.max(1, W >> 1), Math.max(1, H >> 1));
    g.useProgram(this.extract);
    bind(this.extract, 'scene', this.scene.tex, 0);
    bind(this.extract, 'depth', this.scene.depth!, 3);
    g.uniform1f(location(g, this.extract, 'lensHeight'), tier > 512 ? 0.5 * tan * H : 0);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    this.glow.finish();
    g.viewport(0, 0, w, h);
    g.useProgram(this.finish);
    // Keep the skyline at infinity when looking outside. Rack towards
    // the tube, carafe or raised cup. The terminal and HUD stay native.
    const delta = sub(tv, f.pose.eye);
    const distance = Math.hypot(...delta);
    const tubeFocus =
      (1 - range(distance, 0.58, 1.56)) * range(dot(delta, look) / Math.max(0.001, distance), 0.84, 0.988);
    const closeUp = Math.max(tubeFocus * 1.08, params.carafe * 1.32, f.grip * f.tip * 1.61);
    const aperture = tier > 512 && !hall && !params.calm ? closeUp * (1 - range(f.focus, 0.0, 0.38)) : 0;
    g.uniform1f(location(g, this.finish, 'diopters'), aperture);
    g.uniform1i(location(g, this.finish, 'aaLevel'), antialiasModes.indexOf(s.antialias));
    bind(this.finish, 'depth', this.scene.depth!, 3);
    bind(this.finish, 'shafts', shafts ? this.shafts.tex : this.paper, 4);
    g.uniform1i(location(g, this.finish, 'shaftsOn'), Number(shafts));
    bind(this.finish, 'glow', this.glow.tex, 2);
    bind(this.finish, 'scene', this.scene.tex, 0);
    bind(this.finish, 'workspace', this.focusedTerminal.w ? this.focusedTerminal.tex : this.terminal.tex, 5);
    g.uniform1f(location(g, this.finish, 'handoff'), f.off ? 0 : range(f.focus, 0.42, 1));
    g.activeTexture(g.TEXTURE1);
    this.hud.bind(hud);
    g.uniform1i(location(g, this.finish, 'hud'), 1);
    g.uniform1f(location(g, this.finish, 'focus'), f.focus);
    g.uniform1f(location(g, this.finish, 'peek'), f.peek);
    g.uniform1f(location(g, this.finish, 'pullIn'), f.pullIn);
    g.uniform2f(location(g, this.finish, 'size'), w, h);
    g.uniform1f(location(g, this.finish, 'grain'), n.game.crtSettings.grain * 0.006);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.activeTexture(g.TEXTURE0);
  }
  dispose() {
    const g = this.g;
    for (const t of [
      this.scene,
      this.rainSurface,
      this.glow,
      this.shafts,
      this.floor,
      this.practicalAtlas,
      this.table,
      this.mirror,
      this.shadow,
      this.skylight,
      this.terminal,
      this.focusedTerminal,
    ])
      t.dispose();
    this.programs.dispose();
    for (const t of [
      this.paper,
      this.hud.texture,
      this.scope,
      this.cards,
      this.volume,
      this.bounce,
      this.surfaces,
      this.backdrop,
    ])
      g.deleteTexture(t);
    g.deleteBuffer(this.drops);
    g.deleteVertexArray(this.rainVAO);
    g.deleteBuffer(this.buffer);
    g.deleteBuffer(this.index);
    g.deleteVertexArray(this.vao);
  }
}
