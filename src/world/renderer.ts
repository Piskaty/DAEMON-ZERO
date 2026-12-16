import { printShop } from './printShop';
import { resolve, StillSamples } from './temporal';
import { scopeFont, scopeFragment, ScopeSignal } from './scope';
import { glState } from '../render/glState';
import type { GpuProfiler } from '../render/gpuProfiler';
import { frameFloats, jitter, offset as u } from './frameUniforms';
import { sceneScale } from './pacing';
import { housewares } from './housewares';
import { Runoff, runoffVertex, runoffFragment, floatsPerDrop } from './runoff';
import { behindLens } from './peephole';
import { type Rect, pixelsInto, WindowProjection, windowRectsInto } from './visibility';
import { Pinboard } from './pinboard';
import {
  vertex,
  depth,
  roomFragment,
  reflectionFragment,
  exteriorFragment,
  skyFragment,
  hallFragment,
  translucent,
  fullscreen,
  downsampleDepth,
  scatter,
  highlights,
  bloomCombine,
  post,
} from './shaders';
import { Atlas, voxels, probes, tileSize, layers } from './mesh';
import type { SceneData } from './build';
import {
  type Pose,
  type Vec,
  desk,
  type Vec4,
  headsetPoseInto,
  lamp,
  tv,
  range,
  tubeSize,
} from './space';
import { clock } from './story';
import { antialiasModes, climateInto, lightsInto, locations, trains, type Flat } from './state';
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
  readonly room = link(this.g, vertex, roomFragment);
  readonly reflection = link(this.g, vertex, reflectionFragment);
  readonly exterior = link(this.g, vertex, exteriorFragment);
  readonly sky = link(this.g, vertex, skyFragment);
  readonly hall = link(this.g, vertex, hallFragment);
  readonly scope = link(this.g, fullscreen, scopeFragment);
  readonly film = link(this.g, vertex, translucent);
  readonly shade = link(this.g, vertex, depth);
  readonly downDepth = link(this.g, fullscreen, downsampleDepth);
  readonly scatter = link(this.g, fullscreen, scatter);
  readonly resolve = link(this.g, fullscreen, resolve);
  readonly extract = link(this.g, fullscreen, highlights);
  readonly bloom = link(this.g, fullscreen, bloomCombine);
  readonly runoff = link(this.g, runoffVertex, runoffFragment);
  readonly finish = link(this.g, fullscreen, post);
  private programs = [
    this.room,
    this.reflection,
    this.exterior,
    this.sky,
    this.hall,
    this.shade,
    this.downDepth,
    this.extract,
    this.bloom,
    this.finish,
    this.runoff,
    this.scatter,
    this.scope,
    this.resolve,
    this.film,
  ];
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
const oldRing = desk(-0.35, 0.8, 0.237);
const cupIndex = { counter: 0, desk: 1, sill: 2, hand: 3 };

function locationsFor<T extends string>(g: GL, program: WebGLProgram, ...names: T[]) {
  const result = {} as Record<T, WebGLUniformLocation | null>;
  for (const name of names) result[name] = g.getUniformLocation(program, name);
  return result;
}
function samplers(g: GL, p: WebGLProgram, slots: Record<string, number>) {
  glState(g).useProgram(p);
  for (const [name, unit] of Object.entries(slots)) g.uniform1i(g.getUniformLocation(p, name), unit);
}

// Each offscreen camera has its own last rendered revision. Skipping an
// invisible camera must not accept a new key on behalf of that camera.
class RenderKey {
  private values: Float64Array;
  private index = 0;
  private dirty = false;
  constructor(size: number) {
    this.values = new Float64Array(size).fill(NaN);
  }
  add(value: number) {
    if (this.values[this.index] !== value) {
      this.values[this.index] = value;
      this.dirty = true;
    }
    this.index++;
  }
  changed() {
    const changed = this.dirty;
    this.dirty = false;
    this.index = 0;
    return changed;
  }
}
function texture(g: GL, levels = false) {
  const t = g.createTexture()!;
  glState(g).bindTexture(g.TEXTURE_2D, t);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, levels ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
  return t;
}
function upload(g: GL, t: WebGLTexture, c: HTMLCanvasElement, mip = false) {
  glState(g).bindTexture(g.TEXTURE_2D, t);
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
    private maxLevel = -1,
    private format: 'rgba8' | 'rgba16f' | 'r16f' = 'rgba8',
  ) {}
  bind(w: number, h: number) {
    const g = this.g;
    glState(g).bindFramebuffer(g.FRAMEBUFFER, this.fb);
    glState(g).viewport(0, 0, w, h);
    if (this.w === w && this.h === h) return;
    this.w = w;
    this.h = h;
    glState(g).activeTexture(g.TEXTURE5);
    glState(g).bindTexture(g.TEXTURE_2D, this.tex);
    if (this.maxLevel >= 0) g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAX_LEVEL, this.maxLevel);
    if (this.shadow) {
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_COMPARE_FUNC, g.LEQUAL);
      g.texImage2D(g.TEXTURE_2D, 0, g.DEPTH_COMPONENT24, w, h, 0, g.DEPTH_COMPONENT, g.UNSIGNED_INT, null);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.tex, 0);
      g.drawBuffers([g.NONE]);
      g.readBuffer(g.NONE);
    } else if (this.format === 'r16f') {
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
      g.texImage2D(g.TEXTURE_2D, 0, g.R16F, w, h, 0, g.RED, g.HALF_FLOAT, null);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.tex, 0);
    } else if (this.format === 'rgba16f') {
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.tex, 0);
    } else {
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.tex, 0);
    }
    if (this.depth) {
      glState(g).bindTexture(g.TEXTURE_2D, this.depth);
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
      glState(this.g).activeTexture(this.g.TEXTURE5);
      glState(this.g).bindTexture(this.g.TEXTURE_2D, this.tex);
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
  private state = glState(this.g);
  private roomProg = this.programs.room;
  private reflProg = this.programs.reflection;
  private extProg = this.programs.exterior;
  private skyProg = this.programs.sky;
  private hallProg = this.programs.hall;
  private roomLoc = locationsFor(this.g, this.roomProg, 'eye', 'front', 'rightV', 'upV', 'pass',
    'practicalsOn', 'floorReflection', 'deskReflection');
  private reflLoc = locationsFor(this.g, this.reflProg, 'eye', 'front', 'rightV', 'upV', 'pass', 'practicalsOn');
  private extLoc = locationsFor(this.g, this.extProg, 'eye', 'front', 'rightV', 'upV', 'pass');
  private skyLoc = locationsFor(this.g, this.skyProg, 'eye', 'front', 'rightV', 'upV', 'pass');
  private hallLoc = locationsFor(this.g, this.hallProg, 'eye', 'front', 'rightV', 'upV', 'pass');
  private filmLoc = locationsFor(this.g, this.programs.film, 'eye', 'front', 'rightV', 'upV', 'pass', 'refractGlass');
  private depthLoc = locationsFor(this.g, this.programs.shade, 'eye', 'front', 'rightV', 'upV', 'pass');
  private fogLoc = locationsFor(this.g, this.programs.scatter, 'eye', 'front', 'rightV', 'upV', 'depthIsInvZ');
  private extractLoc = locationsFor(this.g, this.programs.extract, 'lensHeight', 'depthIsInvZ', 'invScene');
  private bloomLoc = locationsFor(this.g, this.programs.bloom, 'size', 'encodeScale');
  private postLoc = locationsFor(this.g, this.programs.finish, 'diopters', 'aaLevel', 'shaftsOn',
    'handoff', 'focus', 'peek', 'pullIn', 'size', 'invScene', 'depthIsInvZ', 'bloomDecode', 'grain');
  private still = new StillSamples();
  private previous = new Target(this.g);
  private resolved = new Target(this.g);
  private retention = this.g.getUniformLocation(this.programs.resolve, 'retention');
  private hasHalfFloat = !!(this.g.getExtension('EXT_color_buffer_float') || this.g.getExtension('EXT_color_buffer_half_float'));
  private halfDepth = new Target(this.g, false, false, false, -1, 'r16f');
  private bloomTarget = new Target(this.g, false, false, false, -1, this.hasHalfFloat ? 'rgba16f' : 'rgba8');
  private ubo = this.g.createBuffer()!;
  private data = new Float32Array(frameFloats);
  private power: Vec4 = [0, 0, 0, 0];
  private weather: Vec4 = [0, 0, 0, 0];
  private headphones: Vec4 = [0, 0, 0, 0];
  private projection = new WindowProjection();
  private glassRect: Rect = [0, 0, 0, 0];
  private scissorRect: Rect = [0, 0, 0, 0];
  private reflectionKey = new RenderKey(19);
  private revision = 0;
  private shade = this.programs.shade;
  private extract = this.programs.extract;
  private shafts = new Target(this.g, false, true, false, 2);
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
  private reflected = -1;
  private refreshed = -1;
  private scene = new Target(this.g, true);
  sceneScale = 1;
  private mirror = new Target(this.g, true);
  private floor = new Target(this.g, true, true);
  private floorKey = -1;
  private floorUpdate = -1;
  private shadow = new Target(this.g, false, false, true);
  private paper = texture(this.g, true);
  private hud = new HudTexture(this.g);
  private files = new Pinboard();
  private cards = texture(this.g, true);
  private scope = new Target(this.g, false, true);
  private scopeGlyphs = texture(this.g, true);
  private signal = new ScopeSignal();
  private scopeLoc = locationsFor(this.g, this.programs.scope, 'labels', 'widths', 'history', 'levels', 'signalData');
  private roomSplit: number;
  private citySplit: number;
  private railSplit: number;
  private coarseSplit: number;
  private horizon = 0;
  private hall = 0;
  private sky = 0;
  private interior = 0;
  private exterior = 0;
  private end = 0;
  private reflectedEnd = 0;
  private practicalAtlas = new Target(this.g, false, false, true);
  private fixturesKey = new RenderKey(9);
  private lastBed = -1;
  private table = new Target(this.g, true, true);
  private tableKey = -1;
  private tableUpdate = -1;
  private shadowDirty = true;
  private shadowKey = new RenderKey(16);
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
    const state = this.state;
    state.bindBuffer(g.UNIFORM_BUFFER, this.ubo);
    g.bufferData(g.UNIFORM_BUFFER, this.data.byteLength, g.DYNAMIC_DRAW);
    g.bindBufferBase(g.UNIFORM_BUFFER, 0, this.ubo);
    for (const p of [this.roomProg, this.reflProg, this.extProg, this.skyProg, this.hallProg, this.shade, programs.scatter, programs.film]) {
      const block = g.getUniformBlockIndex(p, 'FrameUniforms');
      const bytes = g.getActiveUniformBlockParameter(p, block, g.UNIFORM_BLOCK_DATA_SIZE);
      if (bytes !== this.data.byteLength) throw Error(`FrameUniforms requires ${bytes} bytes, expected ${this.data.byteLength}`);
      g.uniformBlockBinding(p, block, 0);
    }
    samplers(g, this.roomProg, {
      paper: 0, screen: 1, depthMap: 2, scope: 3, cards: 6, sunMap: 7,
      lightField: 8, materials: 9, varnish: 11, practicalDepth: 12,
      lacquer: 13, bounceField: 14,
    });
    samplers(g, this.reflProg, {
      paper: 0, screen: 1, depthMap: 2, scope: 3, cards: 6, sunMap: 7,
      lightField: 8, materials: 9, practicalDepth: 12, bounceField: 14,
    });
    samplers(g, this.extProg, { paper: 0, materials: 9 });
    samplers(g, this.hallProg, { paper: 0, materials: 9 });
    samplers(g, programs.film, { mirror: 4, backdrop: 10, runoff: 15 });
    samplers(g, programs.downDepth, { depth: 0 });
    samplers(g, programs.scatter, { depth: 0, depthMap: 2, sunMap: 7 });
    samplers(g, programs.resolve, { currentImage: 0, previousImage: 1 });
    samplers(g, this.extract, { scene: 0, depth: 3 });
    samplers(g, programs.bloom, { glow: 0 });
    samplers(g, this.finish, { scene: 0, hud: 1, glow: 2, depth: 3, shafts: 4, workspace: 5, bloom: 6, halfDepth: 7 });
    this.data.set(lamp, u.lamp);
    this.data.set(tv, u.tube);
    this.data.set(oldRing, u.otherRing);
    const atlas = new Atlas();
    for (const id of mesh.labels) atlas.tile(id);
    this.roomSplit = mesh.roomSplit;
    this.citySplit = mesh.citySplit;
    this.railSplit = mesh.railSplit;
    this.coarseSplit = mesh.coarseSplit;
    this.interior = mesh.interior;
    this.horizon = mesh.horizon;
    this.hall = mesh.hall;
    this.sky = mesh.sky;
    this.exterior = mesh.exterior;
    this.end = mesh.end;
    this.reflectedEnd = mesh.indices.length;
    printShop(atlas.canvas.getContext('2d')!);
    housewares(atlas.canvas.getContext('2d')!);
    upload(g, this.paper, atlas.canvas, true);
    const filter = g.getExtension('EXT_texture_filter_anisotropic');
    const samples = filter ? Math.min(4, g.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
    if (filter) g.texParameterf(g.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, samples);
    upload(g, this.scopeGlyphs, scopeFont(), true);
    samplers(g, programs.scope, { glyphs: 0 });
    state.bindVertexArray(this.rainVAO);
    state.bindBuffer(g.ARRAY_BUFFER, this.drops);
    g.bufferData(g.ARRAY_BUFFER, this.runoff.instances.byteLength, g.DYNAMIC_DRAW);
    for (let i = 0; i < 2; i++) {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, i === 0 ? 4 : 2, g.FLOAT, false, floatsPerDrop * 4, i * 16);
      g.vertexAttribDivisor(i, 1);
    }
    state.bindVertexArray(this.vao);
    state.bindBuffer(g.ARRAY_BUFFER, this.buffer);
    g.bufferData(g.ARRAY_BUFFER, mesh.vertices, g.STATIC_DRAW);
    state.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.index);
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
    state.bindVertexArray(null);

    state.activeTexture(g.TEXTURE14);
    state.bindTexture(g.TEXTURE_3D, this.bounce);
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
    state.activeTexture(g.TEXTURE8);
    state.bindTexture(g.TEXTURE_3D, this.volume);
    g.texImage3D(g.TEXTURE_3D, 0, g.RG8, voxels.x, voxels.y, voxels.z, 0, g.RG, g.UNSIGNED_BYTE, mesh.volume);
    g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    for (const wrap of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R])
      g.texParameteri(g.TEXTURE_3D, wrap, g.CLAMP_TO_EDGE);
    state.activeTexture(g.TEXTURE9);
    state.bindTexture(g.TEXTURE_2D_ARRAY, this.surfaces);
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
    state.sample(11, this.paper);
    state.sample(13, this.paper);
    state.activeTexture(g.TEXTURE0);
    state.bindTexture(g.TEXTURE_2D, this.backdrop);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, null);
  }
  private drawRain() {
    const g = this.g, state = this.state;
    // Keep the entire height field on the card. Only the small array of
    // changing splats crosses the bus each frame.
    const width = Math.min(3072, this.maxSceneSize);
    this.rainSurface.bind(width, width / 4);
    state.useProgram(this.programs.runoff);
    state.clearColor(0, 0, 0, 0);
    g.clear(g.COLOR_BUFFER_BIT);
    state.bindVertexArray(this.rainVAO);
    state.bindBuffer(g.ARRAY_BUFFER, this.drops);
    if (this.runoff.visible)
      g.bufferSubData(g.ARRAY_BUFFER, 0, this.runoff.instances, 0, this.runoff.visible * floatsPerDrop);
    state.disable(g.DEPTH_TEST);
    state.enable(g.BLEND);
    state.blendEquation(g.MAX);
    state.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, this.runoff.visible);
    state.blendEquation(g.FUNC_ADD);
    state.disable(g.BLEND);
    state.bindVertexArray(null);
  }
  private drawRange(from: number, to: number) {
    this.state.drawElements(this.g.TRIANGLES, to - from, this.g.UNSIGNED_INT, from * 4);
  }
  // Mirror cameras reverse winding and depth-only views need both sides.
  // Only cull watertight solids in the main, right-handed camera.
  private opaque(from: number, split: number, to: number) {
    if (from < split) {
      this.state.enable(this.g.CULL_FACE);
      this.drawRange(from, split);
      this.state.disable(this.g.CULL_FACE);
    }
    if (split < to) this.drawRange(split, to);
  }
  private drawReflected(from: number, split: number, to: number) {
    if (from < split) {
      this.state.frontFace(this.g.CW);
      this.state.enable(this.g.CULL_FACE);
      this.drawRange(from, split);
      this.state.disable(this.g.CULL_FACE);
      this.state.frontFace(this.g.CCW);
    }
    if (split < to) this.drawRange(split, to);
  }
  private drawDepthOpaque(rect: Rect | null, full: boolean) {
    this.opaque(0, this.roomSplit, this.interior);
    if (!rect) return;
    this.state.enable(this.g.SCISSOR_TEST);
    this.state.scissor(...rect);
    this.opaque(this.horizon, this.railSplit, this.sky);
    if (full) this.opaque(this.interior, this.citySplit, this.horizon);
    this.drawRange(this.sky, this.exterior);
    this.state.disable(this.g.SCISSOR_TEST);
  }
  private drawShadedOpaque(eye: Vec, rect: Rect | null, full: boolean) {
    this.state.useProgram(this.roomProg);
    this.camera(0, eye, this.roomLoc);
    this.opaque(0, this.roomSplit, this.interior);
    if (!rect) return;
    this.state.enable(this.g.SCISSOR_TEST);
    this.state.scissor(...rect);
    this.state.useProgram(this.extProg);
    this.camera(0, eye, this.extLoc);
    this.opaque(this.horizon, this.railSplit, this.sky);
    if (full) this.opaque(this.interior, this.citySplit, this.horizon);
    this.state.useProgram(this.skyProg);
    this.camera(0, eye, this.skyLoc);
    this.drawRange(this.sky, this.exterior);
    this.state.disable(this.g.SCISSOR_TEST);
  }

  private feed(n: NightShift, s: Flat, f: Frame, levels: Vec4, time: number, rail: number) {
    if (Math.abs(time - this.lastScope) < 0.17) return;
    this.lastScope = time;
    if (this.files.update(n)) upload(this.g, this.cards, this.files.sheet, true);
    const { state, g, signal, scopeLoc: loc } = this;
    if (!signal.update(n, s, f.since, levels, time, rail)) return;
    this.scope.bind(480, 600);
    state.useProgram(this.programs.scope);
    state.disable(g.DEPTH_TEST);
    state.disable(g.BLEND);
    state.bindVertexArray(null);
    state.sample(0, this.scopeGlyphs);
    g.uniform4uiv(loc.labels, signal.labels);
    g.uniform1fv(loc.widths, signal.widths);
    g.uniform1fv(loc.history, signal.history);
    g.uniform4fv(loc.levels, levels);
    g.uniform4f(loc.signalData, signal.phase, signal.gain, signal.count, Number(signal.alert));
    state.drawArrays(g.TRIANGLES, 0, 3);
    this.scope.finish();
  }
  private camera(mode: 0 | 1 | 4 | 5, eye: Vec, loc: typeof this.depthLoc = this.roomLoc) {
    const { look, right, up } = this.projection;
    const g = this.g;
    const y = mode === 4 || mode === 5 ? -1 : 1;
    const z = mode === 1 ? -1 : 1;
    g.uniform3f(loc.eye, eye[0], eye[1] * y + (mode === 5 ? 1.6 : 0), eye[2] * z - (mode === 1 ? 6.024 : 0));
    g.uniform3f(loc.front, look[0], look[1] * y, look[2] * z);
    g.uniform3f(loc.rightV, right[0], right[1] * y, right[2] * z);
    g.uniform3f(loc.upV, up[0], up[1] * y, up[2] * z);
    g.uniform1i(loc.pass, mode);
  }

  draw(n: NightShift, s: Flat, f: Frame, hud: HudFrame, profiler?: GpuProfiler, preview = 0) {
    const state = this.state;
    const g = this.g,
      w = g.drawingBufferWidth,
      h = g.drawingBufferHeight;
    state.activeTexture(g.TEXTURE0);
    // Advance only the visual clocks on the title screen. An outage in a
    // saved game still holds the train while the player is in the menu.
    const time = s.time + preview;
    const power = lightsInto(this.power, s);
    const rail = preview && power[0] ? (s.rail + preview) % 63 : s.rail;
    const weather = climateInto(this.weather, s.seed, time);
    if (n.op === 14 && s.pending === 14) power[2] = 1 - range(f.since, 0.6, 1.3) + range(f.since, 2.4, 3.8);
    if (n.op === 17 && s.pending === 17) {
      power[2] = range(f.since, 0, 4);
      if (s.order === 'rail') power[1] = range(f.since, 1, 5);
      else power[0] = range(f.since, 1, 5);
    }
    if (n.op === 1 || n.op === 15 || n.op === 18) weather[1] = Math.min(0.74, weather[1]!);
    if (n.op === 8) weather[1] = Math.max(0.92, weather[1]!);
    this.feed(n, s, f, power, time, rail);
    const yard = (power[0] + power[1] + power[2] + power[3]) / 4;
    const hall = f.peek >= behindLens;
    const res = sceneScale(s.antialias, f.scale, f.focus, w, h, this.maxSceneSize);
    this.sceneScale = res;
    const lensSize = Math.round(Math.min(w, h) * res);
    const W = hall ? lensSize : Math.round(w * res),
      H = hall ? lensSize : Math.round(h * res);
    // In portrait, ease towards a horizontal field of view as the chair turns.
    const framing = 1 - f.swivel * (1 - f.focus) * Math.max(0, 1 - w / h);
    const tan = hall ? 0.52 : framing / Math.tan(((s.fov - 6 * f.focus - 5 * f.pullIn) * Math.PI) / 360);
    const train = trains(rail);
    const busTime = time % 49;
    const pour = time - s.poured;
    const headphones = headsetPoseInto(this.headphones, f.pose, f.wear, f.swivel, f.slide);
    const data = this.data;
    data[u.time] = time;
    data[u.turn] = f.turn;
    data[u.reach] = f.reach;
    data[u.grip] = f.grip;
    data[u.tip] = f.tip;
    data[u.cord] = f.cord;
    data[u.fillCup] = s.sips * range(pour, 0.47, 1.17);
    data[u.carafe] = s.cup === 'counter' ? range(pour, 0, 0.49) - range(pour, 1.19, 1.61) : 0;
    data[u.detail] = f.scale;
    data[u.stream] = Number(pour > 0.46 && pour < 1.17 && s.cup === 'counter');
    data[u.brewing] = s.brew >= 0 && time - s.brew < 6 ? 1 : 0;
    data[u.calm] = Number(n.game.crtSettings.reducedMotion);
    data[u.wetRing] = 1 - range(time - s.ringAt, 20, 115);
    data[u.missingRing] = Number(n.op === 9 && s.gap.includes('damp ring'));
    data[u.doors] = power[0]! * (range(rail, 7.2, 8.2) - range(rail, 12.4, 13.3));
    data[u.late] = s.phase === 'wave' ? 1 - range(s.elapsed, 7.91, 8.22) : power[3]!;
    data[u.amber] = Number(s.amber);
    data[u.beat] = n.op === 16 && n.game.missionCompleted ? range(f.since, 0.5, 2.8) : 0;
    data[u.news] = f.since * 0.67;
    data[u.recorded] = Number(n.game.packetBus.totalTicks % 2);
    data[u.dark] = 1 - power[2]!;
    data[u.focus] = f.focus;
    data[u.peek] = f.peek;
    data[u.pullIn] = f.pullIn;
    data[u.visitor] = f.visitor;
    data[u.slide] = f.slide;
    data[u.swivel] = f.swivel;
    data[u.worn] = Number(f.wear === 1);
    data[u.drawer] = f.drawer;
    data[u.cable] = f.plug;
    data[u.slats] = f.slats;
    data[u.blanket] = f.bed;
    data[u.switched] = f.lamp;
    // Perceptual control, applied only to the fixed apartment fixtures.
    data[u.roomLight] = power[3]! * f.roomLight ** 2;
    data[u.alert] = s.output === 'lamp' && s.lamp ? f.alert * power[3]! : 0;
    data[u.off] = Number(f.off);
    data[u.train] = train;
    data[u.railTime] = rail;
    data[u.bus] = Math.max(-45, Math.min(45, (busTime < 15 ? busTime - 15 : busTime < 23 ? 0 : busTime - 23) * 3.2));
    data[u.lease] = s.phase === 'retained' ? 1 : power[2]!;
    data[u.dawn] = f.dawn;
    data[u.office] = f.office;
    data[u.fixedSign] = f.fixed;
    data[u.ringing] = (n.incoming && n.seconds < 18) || n.knock || s.pending === 11 ? 1 : 0;
    data[u.op] = n.op;
    data[u.wipe] = f.wipe;
    data[u.night] = s.phase === 'wave' ? 0 : s.phase === 'dark' ? range(s.elapsed, 1.5, 2.1) : 1;
    data[u.watch] = f.alert;
    data[u.bulletin] = Number(s.morning === 'glass-house' && f.dawn > 0.3);
    data[u.heat] = s.sips && !s.cold ? 1 - range(time - s.poured, 14, 54) : 0;
    data.set(f.mug, u.mug);
    data.set(f.patch, u.clearSpot);
    data.set(f.elbow, u.elbow);
    data.set(f.lag, u.lag);
    data.set(locations[s.ring], u.ringPos);
    data.set(headphones, u.headsetPose);
    data.set(power, u.power);
    data.set(weather, u.weather);
    const label = clock(n);
    data[u.displayTime] = label.charCodeAt(0) - 48;
    data[u.displayTime + 1] = label.charCodeAt(1) - 48;
    data[u.displayTime + 2] = label.charCodeAt(3) - 48;
    data[u.displayTime + 3] = label.charCodeAt(4) - 48;
    const ratio = (w / h) / (tubeSize.width / tubeSize.height);
    data[u.tubeRect] = Math.min(1, ratio);
    data[u.tubeRect + 1] = Math.min(1, 1 / ratio);
    data[u.lens] = (tan * H) / W;
    data[u.lens + 1] = tan;
    data[u.view] = W;
    data[u.view + 1] = H;
    const crt = n.game.crtSettings;
    data.set(crtInk(n.game.activeTheme, crt.tintMode), u.tubeInk);
    data[u.tubeInk + 3] = crt.enabled ? crt.tint / 100 : 0;
    // At least 2.4 pixels per scanline at the tightest pitch on the seated CRT.
    const seatedHeight = 0.29 * Math.min(w, h, W, H) / Math.tan(s.fov * Math.PI / 360);
    data[u.tubeRaster] = Math.min(576, Math.round(seatedHeight / 1.2)) / crt.pitch;
    data[u.tubeRaster + 1] = crt.enabled ? crt.scanlines / 100 : 0;
    const settle = !hall && !f.focus && !f.peek && !f.pullIn && !f.grip && !data[u.carafe] &&
      !crt.reducedMotion && f.scale >= 0.88 && W * H <= 3_810_000 && s.antialias !== 'off';
    this.still.advance(settle, f.pose, W, H, tan, time);
    data[jitter] = this.still.dx;
    data[jitter + 1] = this.still.dy;
    g.bufferSubData(g.UNIFORM_BUFFER, 0, data);
    const tier = f.scale < 0.8 ? 512 : 1024;
    const { main, either, top, look, right, up } = windowRectsInto(this.projection, f.pose, tan, w / h);
    const outside = !hall && either && f.focus <= 0.82;
    const rect = outside ? pixelsInto(this.glassRect, either, W, H) : null;
    // Retain the moving water and cached fixture shadows on the first
    // two adaptive steps. Drop the additional cameras before those cues.
    const retainDetail = f.scale >= 0.72;
    const wet = !!rect && retainDetail;
    if (wet && this.runoff.update(s.seed, time, weather[0]!, weather[2]!)) this.drawRain();
    state.enable(g.DEPTH_TEST);
    state.depthFunc(g.LEQUAL);
    state.depthMask(true);
    state.disable(g.BLEND);
    state.disable(g.CULL_FACE);
    state.bindVertexArray(this.vao);

    const key = this.shadowKey;
    key.add(tier);
    key.add(cupIndex[s.cup]);
    for (const v of f.mug) key.add(f.grip > 0 ? Math.round(v * 36) : 0);
    key.add(Math.round(f.grip * 22));
    key.add(Math.round(f.turn * 20));
    key.add(Math.round(data[u.carafe]! * 20));
    key.add(Math.round(f.slide * 45));
    key.add(Math.round(f.swivel * 48));
    key.add(f.wear);
    key.add(Math.round(f.drawer * 4));
    key.add(Math.round(f.slats * 32));
    key.add(Math.round(f.bed * 12));
    key.add(Math.round(f.plug * 8));
    key.add(Math.round(f.tip * 6));
    if (key.changed()) this.shadowDirty = true;
    if (!hall && this.shadowDirty) {
      this.shadowDirty = false;
      this.shadow.bind(tier, tier);
      state.useProgram(this.shade);
      g.uniform1i(this.depthLoc.pass, 2);
      g.clear(g.DEPTH_BUFFER_BIT);
      this.drawRange(0, this.interior);
      this.skylight.bind(tier * 2, tier);
      g.uniform1i(this.depthLoc.pass, 3);
      g.clear(g.DEPTH_BUFFER_BIT);
      this.drawRange(0, this.interior);
    }
    // The lantern is stationary and the movable bedding is in its reach.
    // The two kitchen tiles also follow the pot and wrist. Changes at the
    // desk never force a rebuild of the other six projections.
    const fixtures = !hall && retainDetail && data[u.roomLight]! > 0.001;
    const bed = Math.round(f.bed * 15);
    const fixtureKey = this.fixturesKey;
    if (fixtures) {
      fixtureKey.add(bed);
      fixtureKey.add(Math.round(data[u.carafe]! * 31));
      fixtureKey.add(cupIndex[s.cup]);
      const near = f.mug[0] < -2.42 && f.grip > 0;
      for (const v of f.mug) fixtureKey.add(near ? Math.round(v * 45) : 0);
      fixtureKey.add(near ? Math.round(f.reach * 45) : 0);
      fixtureKey.add(near ? Math.round(f.tip * 45) : 0);
      fixtureKey.add(near ? Math.round(f.turn * 45) : 0);
    }
    if (fixtures && fixtureKey.changed()) {
      const size = 512;
      const all = bed !== this.lastBed;
      this.lastBed = bed;
      this.practicalAtlas.bind(size * 4, size * 2);
      state.useProgram(this.shade);
      state.enable(g.SCISSOR_TEST);
      for (let face = all ? 0 : 6; face < 8; face++) {
        const x = (face % 4) * size,
          y = Math.floor(face / 4) * size;
        state.viewport(x, y, size, size);
        state.scissor(x, y, size, size);
        g.clear(g.DEPTH_BUFFER_BIT);
        g.uniform1i(this.depthLoc.pass, 6 + face);
        this.drawRange(this.end, this.reflectedEnd);
      }
      state.disable(g.SCISSOR_TEST);
    }
    state.sample(12, fixtures ? this.practicalAtlas.tex : this.shadow.tex);
    state.sample(15, wet ? this.rainSurface.tex : this.paper);
    state.sample(0, this.paper);
    state.sample(1, this.terminal.tex);
    state.sample(2, this.shadow.tex);
    state.sample(3, this.scope.tex);
    state.sample(6, this.cards);
    state.sample(7, this.skylight.tex);
    state.sample(10, this.backdrop);

    const reflections = this.reflectionKey;
    reflections.add(W);
    reflections.add(H);
    for (const v of f.pose.eye) reflections.add(Math.round(v * 512));
    for (const v of look) reflections.add(Math.round(v * 1024));
    reflections.add(tan);
    reflections.add(Math.round(f.lamp * 50));
    reflections.add(Math.round(data[u.roomLight]! * 100));
    reflections.add(Math.round(f.slats * 60));
    reflections.add(Math.round(f.grip * 30));
    reflections.add(cupIndex[s.cup]);
    reflections.add(f.slide);
    reflections.add(f.swivel);
    reflections.add(f.wear);
    reflections.add(Number(f.off));
    reflections.add(Number(hall));
    if (reflections.changed()) this.revision++;
    const mirrorKey = this.revision;
    let periodicBudget = true;
    const mirrorMoved = this.reflected !== mirrorKey;
    const drawMirror =
      !hall &&
      !!main &&
      f.focus === 0 &&
      (mirrorMoved || (periodicBudget && Math.abs(time - this.refreshed) > 0.17));
    if (drawMirror && !mirrorMoved) periodicBudget = false;
    // No floor can be seen above this elevation. Render the reflected
    // frustum at quarter size and blur it with roughness-dependent mips.
    const floor = !hall && tier > 512 && f.focus === 0 && f.pose.pitch < Math.atan(1 / tan) - 0.142;
    const floorMoved = this.floorKey !== mirrorKey;
    const drawFloor = floor && (floorMoved || (periodicBudget && Math.abs(time - this.floorUpdate) > 0.16));
    if (drawFloor && !floorMoved) periodicBudget = false;
    // Reflect the actual monitor, chair and lamps across the polished
    // writing surface. Blur from the mip pyramid follows local roughness.
    const table = !hall && tier > 512 && f.focus === 0 && top;
    const tableMoved = this.tableKey !== mirrorKey;
    const drawTable = !!table && (tableMoved || (periodicBudget && Math.abs(time - this.tableUpdate) > 0.11));
    if (drawMirror || drawFloor || drawTable) {
      state.useProgram(this.reflProg);
      g.uniform1i(this.reflLoc.practicalsOn, Number(fixtures));
    }
    if (drawMirror) {
      this.reflected = mirrorKey;
      this.refreshed = time;
      this.mirror.bind(
        Math.max(4, Math.round(W / (tier === 512 ? 4 : 3))),
        Math.max(4, Math.round(H / (tier === 512 ? 4 : 3))),
      );
      state.useProgram(this.reflProg);
      this.camera(1, f.pose.eye, this.reflLoc);
      state.enable(g.SCISSOR_TEST);
      state.scissor(...pixelsInto(this.scissorRect, main, this.mirror.w, this.mirror.h));
      state.clearColor(0.014, 0.019, 0.02, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      this.drawReflected(this.end, this.coarseSplit, this.reflectedEnd);
      state.disable(g.SCISSOR_TEST);
    }
    if (drawFloor) {
      this.floorKey = mirrorKey;
      this.floorUpdate = time;
      // Keep the active target out of the shader’s sampler set.
      state.sample(11, this.paper);
      this.floor.bind(Math.max(4, W >> 2), Math.max(4, H >> 2));
      state.useProgram(this.reflProg);
      this.camera(4, f.pose.eye, this.reflLoc);
      state.enable(g.SCISSOR_TEST);
      const above = Math.tan(-f.pose.pitch - 0.123) * tan;
      state.scissor(0, 0, this.floor.w, Math.ceil(this.floor.h * Math.min(1, Math.max(0, 0.51 + above * 0.5))));
      state.clearColor(0.027, 0.053, 0.077, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      this.drawReflected(this.end, this.coarseSplit, this.reflectedEnd);
      if (outside) {
        state.useProgram(this.extProg);
        this.camera(4, f.pose.eye, this.extLoc);
        this.drawReflected(this.horizon, this.railSplit, this.sky);
      }
      state.disable(g.SCISSOR_TEST);
      this.floor.finish();
    }
    if (drawTable) {
      this.tableUpdate = time;
      this.tableKey = mirrorKey;
      state.sample(13, this.paper);
      this.table.bind(Math.max(4, Math.round(W / 3)), Math.max(4, Math.round(H / 3)));
      state.useProgram(this.reflProg);
      this.camera(5, f.pose.eye, this.reflLoc);
      state.clearColor(0.021, 0.036, 0.059, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      state.enable(g.SCISSOR_TEST);
      state.scissor(...pixelsInto(this.scissorRect, table, this.table.w, this.table.h));
      this.drawReflected(this.end, this.coarseSplit, this.reflectedEnd);
      if (outside) {
        state.useProgram(this.extProg);
        this.camera(5, f.pose.eye, this.extLoc);
        this.drawReflected(this.horizon, this.railSplit, this.sky);
      }
      state.disable(g.SCISSOR_TEST);
      this.table.finish();
    }
    state.useProgram(this.roomProg);
    g.uniform1i(this.roomLoc.practicalsOn, Number(fixtures));
    state.sample(13, table ? this.table.tex : this.paper);
    g.uniform1i(this.roomLoc.deskReflection, Number(!!table));
    state.sample(11, floor ? this.floor.tex : this.paper);
    g.uniform1i(this.roomLoc.floorReflection, Number(floor));
    this.scene.bind(W, H);
    state.clearColor(
      0.047 + yard * 0.087 + f.dawn * 0.48,
      0.081 + yard * 0.24 + f.dawn * 0.25,
      0.098 + yard * 0.283 + f.dawn * 0.14,
      1,
    );
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    if (hall) {
      state.useProgram(this.hallProg);
      this.camera(0, f.pose.eye, this.hallLoc);
      this.drawRange(this.hall, this.end);
    } else if (W * H >= 1280 * 720 && tier > 512 && !f.focus) {
      // Amortize a second vertex pass from 720p. Small targets and Eco skip it.
      // Both programs share the invariant vertex projection and sample grid.
      state.useProgram(this.shade);
      this.camera(0, f.pose.eye, this.depthLoc);
      g.colorMask(false, false, false, false);
      this.drawDepthOpaque(rect, true);
      g.colorMask(true, true, true, true);
      state.depthFunc(g.EQUAL);
      state.depthMask(false);
      this.drawShadedOpaque(f.pose.eye, rect, true);
      state.depthFunc(g.LEQUAL);
    } else this.drawShadedOpaque(f.pose.eye, rect, tier > 512);
    // Keep the opaque scene entirely on the GPU. Sample it again through
    // individual droplets only while the glazing is in view.
    const refract = wet && f.focus === 0;
    state.useProgram(this.programs.film);
    this.camera(0, f.pose.eye, this.filmLoc);
    state.sample(4, this.mirror.w ? this.mirror.tex : this.paper);
    g.uniform1i(this.filmLoc.refractGlass, Number(refract));
    if (refract) {
      state.activeTexture(g.TEXTURE10);
      state.bindTexture(g.TEXTURE_2D, this.backdrop);
      if (this.copiedWidth !== W || this.copiedHeight !== H) {
        this.copiedWidth = W;
        this.copiedHeight = H;
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      }
      g.copyTexSubImage2D(g.TEXTURE_2D, 0, rect[0], rect[1], ...rect);
    }
    state.enable(g.BLEND);
    state.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    state.depthMask(false);
    if (!hall) this.drawRange(this.exterior, this.hall);
    state.disable(g.BLEND);
    state.disable(g.DEPTH_TEST);
    state.depthMask(true);
    state.bindVertexArray(null);
    profiler?.phase('post');
    let color = this.scene.tex;
    if (this.still.count) {
      this.resolved.bind(W, H);
      state.useProgram(this.programs.resolve);
      state.sample(0, color);
      state.sample(1, this.still.count > 1 ? this.previous.tex : color);
      g.uniform1f(this.retention, 1 - 1 / this.still.count);
      state.drawArrays(g.TRIANGLES, 0, 3);
      color = this.resolved.tex;
      const swap = this.previous;
      this.previous = this.resolved;
      this.resolved = swap;
    }
    const halfW = Math.max(1, W >> 1), halfH = Math.max(1, H >> 1);
    const quarterW = Math.max(1, W >> 2), quarterH = Math.max(1, H >> 2);
    const shafts = !hall && tier > 512 && f.focus < 0.92;
    const lensHeight = tier > 512 ? 0.5 * tan * H : 0;
    // Only light shafts and contact shadows sample the reduced depth buffer.
    const useHalfDepth = this.hasHalfFloat && (shafts || lensHeight > 0);
    if (useHalfDepth) {
      this.halfDepth.bind(halfW, halfH);
      state.useProgram(this.programs.downDepth);
      state.sample(0, this.scene.depth!);
      state.drawArrays(g.TRIANGLES, 0, 3);
    }
    const postDepth = useHalfDepth ? this.halfDepth.tex : this.scene.depth!;
    if (shafts) {
      this.shafts.bind(quarterW, quarterH);
      const fog = this.programs.scatter;
      state.useProgram(fog);
      state.sample(0, postDepth);
      state.sample(2, this.shadow.tex);
      state.sample(7, this.skylight.tex);
      g.uniform1i(this.fogLoc.depthIsInvZ, Number(useHalfDepth));
      g.uniform3fv(this.fogLoc.eye, f.pose.eye);
      g.uniform3fv(this.fogLoc.front, look);
      g.uniform3fv(this.fogLoc.upV, up);
      g.uniform3fv(this.fogLoc.rightV, right);
      state.drawArrays(g.TRIANGLES, 0, 3);
      this.shafts.finish();
    }
    this.glow.bind(halfW, halfH);
    state.useProgram(this.extract);
    state.sample(0, color);
    state.sample(3, postDepth);
    g.uniform1i(this.extractLoc.depthIsInvZ, Number(useHalfDepth));
    g.uniform2f(this.extractLoc.invScene, 1 / W, 1 / H);
    g.uniform1f(this.extractLoc.lensHeight, lensHeight);
    state.drawArrays(g.TRIANGLES, 0, 3);
    this.glow.finish();
    if (!hall) {
      this.bloomTarget.bind(quarterW, quarterH);
      state.useProgram(this.programs.bloom);
      state.sample(0, this.glow.tex);
      g.uniform2f(this.bloomLoc.size, w, h);
      g.uniform1f(this.bloomLoc.encodeScale, this.hasHalfFloat ? 1 : 0.25);
      state.drawArrays(g.TRIANGLES, 0, 3);
    }
    state.bindFramebuffer(g.FRAMEBUFFER, null);
    state.viewport(0, 0, w, h);
    state.useProgram(this.finish);
    // Keep the skyline at infinity when looking outside. Rack towards
    // the tube, carafe or raised cup. The terminal and HUD stay native.
    const x = tv[0] - f.pose.eye[0], y = tv[1] - f.pose.eye[1], z = tv[2] - f.pose.eye[2];
    const distance = Math.hypot(x, y, z);

    // A natural focus pull from the skyline to the desk, only when the
    // workstation is in front of the player. Keep the service board in
    // focus when looking away, including from the seated position.
    const facing = (x * look[0] + y * look[1] + z * look[2]) / Math.max(0.001, distance);
    const tubeFocus = (1 - range(distance, 0.58, 1.56)) * range(facing, 0.84, 0.988);
    const deskFocus = (1 - range(distance, 1.38, 2.65)) * range(facing, 0.79, 0.96);
    const closeUp = Math.max(tubeFocus * 1.08, deskFocus * 0.91, data[u.carafe]! * 1.32, f.grip * f.tip * 1.61);
    const aperture = tier > 512 && !hall && !data[u.calm]! ? closeUp * (1 - range(f.focus, 0.0, 0.38)) : 0;
    g.uniform1f(this.postLoc.diopters, aperture);
    g.uniform1i(this.postLoc.aaLevel, this.still.count >= 4 ? 0 : antialiasModes.indexOf(s.antialias));
    state.sample(3, this.scene.depth!);
    state.sample(4, shafts ? this.shafts.tex : this.paper);
    g.uniform1i(this.postLoc.shaftsOn, Number(shafts));
    state.sample(2, this.glow.tex);
    state.sample(6, this.bloomTarget.w ? this.bloomTarget.tex : this.paper);
    state.sample(7, postDepth);
    g.uniform1i(this.postLoc.depthIsInvZ, Number(useHalfDepth));
    g.uniform1f(this.postLoc.bloomDecode, this.hasHalfFloat ? 1 : 4);
    g.uniform2f(this.postLoc.invScene, 1 / W, 1 / H);
    state.sample(0, color);
    state.sample(5, this.focusedTerminal.w ? this.focusedTerminal.tex : this.terminal.tex);
    g.uniform1f(this.postLoc.handoff, f.off ? 0 : range(f.focus, 0.42, 1));
    state.activeTexture(g.TEXTURE1);
    this.hud.bind(hud);
    g.uniform1f(this.postLoc.focus, f.focus);
    g.uniform1f(this.postLoc.peek, f.peek);
    g.uniform1f(this.postLoc.pullIn, f.pullIn);
    g.uniform2f(this.postLoc.size, w, h);
    g.uniform1f(this.postLoc.grain, n.game.crtSettings.grain * 0.006);
    state.drawArrays(g.TRIANGLES, 0, 3);
    state.activeTexture(g.TEXTURE0);
  }
  dispose() {
    const g = this.g;
    for (const t of [
      this.scene,
      this.previous,
      this.resolved,
      this.rainSurface,
      this.scope,
      this.glow,
      this.halfDepth,
      this.bloomTarget,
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
      this.scopeGlyphs,
      this.cards,
      this.volume,
      this.bounce,
      this.surfaces,
      this.backdrop,
    ])
      g.deleteTexture(t);
    g.deleteBuffer(this.ubo);
    g.deleteBuffer(this.drops);
    g.deleteVertexArray(this.rainVAO);
    g.deleteBuffer(this.buffer);
    g.deleteBuffer(this.index);
    g.deleteVertexArray(this.vao);
  }
}
