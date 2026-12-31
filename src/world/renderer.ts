import type { Photography } from './photography';
import type { Ventilator } from './ventilator';
import { outsideCamera, type Projector } from './projector';
import { handsetLevel } from './handset';
import { stationChime } from './stationChime';
import type { PaneContact } from './paneContact';
import { PaneTexture } from './condensation';
import { reversedTriangles, sillCasters, sillReflection, sillTile, surfaceBatches, surfaceKinds } from './surfaces';
import { bounceSlices } from './indirect';
import { RoomProbe, faceDraws } from './probe';
import { MirrorMotion, ReflectionPyramid, reflectionFilter, mirrorExtent, mirrorScale, mirrorScissor } from './reflections';
import { filmStock, gradeSize } from './filmStock';
import { blockerSampler } from './softShadows';
import { CatAttention, catPoseInto } from './catMotion';
import type { CatTouch } from './catTouch';
import { catFocus } from './sillCamera';
import { carafePose, carafeTravel, coffeeTiming, potInto, sipAngle, transferred } from './carry';
import { type PourMotion, visibleServings } from './reach';
import type { Body } from './body';
import type { BeamHand } from './beamHand';
import type { SpillMotion } from './spill';
import { printShop } from './printShop';
import { cameraDecals } from './cameraArt';
import { resolve, StillSamples } from './temporal';
import { scopeFont, scopeFragment, ScopeSignal } from './scope';
import { glState } from '../render/glState';
import type { GpuProfiler } from '../render/gpuProfiler';
import { frameFloats, jitter, offset as u, type Storm } from './frameUniforms';
import type { Sink } from './sink';
import type { MugDrain } from './mugDrain';
import { sinkVertex, sinkFragment, sinkBox, sinkRect, sinkVertices, basinVertices, potBox, raisedPotBox } from './sinkShader';
import { sceneScale } from './pacing';
import { housewares } from './housewares';
import { RainQueue } from './rainQueue';
import { strandFragment } from './catStrandShader';
import { strandLevel, StrandLayer } from './catStrands';
import { strandVertex } from './shaders';
import { runoffVertex, runoffFragment, floatsPerDrop } from './runoff';
import { behindLens } from './peephole';
import { focalLength } from './sight';
import { type Rect, pixelsInto, WindowProjection, windowRectsInto, seesSector, galleyBox, studioBox, catBox, sillBox } from './visibility';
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
import { Atlas, M, voxels, probes, tileSize, layers } from './mesh';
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
import { busPosition, railArc } from './railEvents';
import { remoteStroke } from './keyLayout';
import { previewRail, antialiasModes, lightsInto, locations, trains, type Flat } from './state';
import { HudTexture } from '../render/hudTexture';
import { crtInk } from '../render/crt';
import type { HudFrame } from '../render/types';
import type { NightShift } from '../game/night';

type GL = WebGL2RenderingContext;
function compile(g: GL, type: number, source: string) {
  const shader = g.createShader(type)!;
  g.shaderSource(shader, source);
  g.compileShader(shader);
  return shader;
}

function link(g: GL, vertex: WebGLShader, source: string) {
  const program = g.createProgram()!;
  const fragment = compile(g, g.FRAGMENT_SHADER, source);
  g.attachShader(program, vertex);
  g.attachShader(program, fragment);
  g.deleteShader(fragment);
  g.linkProgram(program);
  return program;
}

// Queue all shader stages while the worker is preparing the buffers. With
// parallel linking, querying LINK_STATUS early would stall the UI thread.
export class ScenePrograms {
  readonly coat = new Image();
  readonly groom = new Image();
  readonly walnut = new Image();
  private extension = this.g.getExtension('KHR_parallel_shader_compile');
  // Share the actual compiled projection, including the EQUAL depth pass.
  private world = compile(this.g, this.g.VERTEX_SHADER, vertex);
  private screen = compile(this.g, this.g.VERTEX_SHADER, fullscreen);
  private drops = compile(this.g, this.g.VERTEX_SHADER, runoffVertex);
  private filaments = compile(this.g, this.g.VERTEX_SHADER, strandVertex);
  readonly strands = link(this.g, this.filaments, strandFragment);
  private water = compile(this.g, this.g.VERTEX_SHADER, sinkVertex);
  readonly room = surfaceKinds.map(kind => link(this.g, this.world, roomFragment(kind)));
  readonly convolve = link(this.g, this.screen, reflectionFilter);
  readonly reflection = link(this.g, this.world, reflectionFragment);
  readonly exterior = link(this.g, this.world, exteriorFragment);
  readonly sky = link(this.g, this.world, skyFragment);
  readonly hall = link(this.g, this.world, hallFragment);
  readonly scope = link(this.g, this.screen, scopeFragment);
  readonly film = link(this.g, this.world, translucent);
  readonly shade = link(this.g, this.world, depth);
  readonly downDepth = link(this.g, this.screen, downsampleDepth);
  readonly scatter = link(this.g, this.screen, scatter);
  readonly resolve = link(this.g, this.screen, resolve);
  readonly extract = link(this.g, this.screen, highlights);
  readonly bloom = link(this.g, this.screen, bloomCombine);
  readonly runoff = link(this.g, this.drops, runoffFragment);
  readonly sink = link(this.g, this.water, sinkFragment);
  readonly finish = link(this.g, this.screen, post);
  private programs = [
    ...this.room,
    this.reflection,
    this.convolve,
    this.exterior,
    this.sky,
    this.hall,
    this.shade,
    this.downDepth,
    this.extract,
    this.bloom,
    this.finish,
    this.runoff,
    this.strands,
    this.sink,
    this.scatter,
    this.scope,
    this.resolve,
    this.film,
  ];
  constructor(readonly g: GL) {
    // WebGL keeps attached shaders alive until the last program is deleted.
    g.deleteShader(this.world);
    g.deleteShader(this.screen);
    g.deleteShader(this.drops);
    g.deleteShader(this.water);
    g.deleteShader(this.filaments);
    // Decode alongside the worker and the shader compiler.
    this.coat.src = new URL('./tabby.jpg', import.meta.url).href;
    this.groom.src = new URL('./groom.jpg', import.meta.url).href;
    this.walnut.src = new URL('./walnut.jpg', import.meta.url).href;
  }
  ready() {
    const { g, extension } = this;
    if (extension && this.programs.some((p) => !g.getProgramParameter(p, extension.COMPLETION_STATUS_KHR)))
      return false;
    for (const p of this.programs) {
      if (g.getProgramParameter(p, g.LINK_STATUS)) continue;
      const stages = (g.getAttachedShaders(p) ?? []).map((shader) => g.getShaderInfoLog(shader));
      throw new Error(
        'World program ' + this.programs.indexOf(p) + ' — ' +
          ([...stages, g.getProgramInfoLog(p)].filter(Boolean).join('\n') || 'shader failed'),
      );
    }
    return true;
  }
  dispose() {
    this.coat.onload = this.groom.onload = this.walnut.onload = null;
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
function upload(g: GL, t: WebGLTexture, c: HTMLCanvasElement | HTMLImageElement, mip = false) {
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
    private format: 'rgba8' | 'r16f' | 'rgba16f' = 'rgba8',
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
  fan: Ventilator;
  camera: Photography;
  projector: Projector;
  catTouch: CatTouch;
  storm: Storm;
  sink: Sink;
  drain: MugDrain;
  mug: Vec;
  pour: PourMotion;
  body: Body;
  beamHand: BeamHand;
  spill: SpillMotion;
  grip: number;
  lag: Vec;
  turn: number;
  elbow: Vec;
  reach: number;
  peek: number;
  visitor: 0 | 1 | 2;
  pullIn: number;
  tip: number;
  drink?: number;
  cord: number;
  since: number;
  pose: Pose;
  steadyPose?: Pose;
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
  callLight: number;
  callMeter: number;
  pane: PaneContact;
  office: number;
  off: boolean;
  bed: number;
  fixed: number;
  dawn: number;
  scale: number;
}
export class Renderer4B {
  private state = glState(this.g);
  private reflProg = this.programs.reflection;
  private extProg = this.programs.exterior;
  private skyProg = this.programs.sky;
  private hallProg = this.programs.hall;
  private batches = this.programs.room.map(program => ({
    program,
    loc: locationsFor(this.g, program, 'practicalsOn', 'floorReflection', 'deskReflection', 'sillGloss', 'priorCamera', 'heldPlane'),
    fixtures: -1,
  }));
  private ranges: ReturnType<typeof surfaceBatches>['ranges'];
  private armVisible = false;
  private reflLoc = locationsFor(this.g, this.reflProg, 'secondaryCamera', 'pass', 'practicalsOn');
  private extLoc = locationsFor(this.g, this.extProg, 'secondaryCamera', 'pass');
  private skyLoc = locationsFor(this.g, this.skyProg, 'secondaryCamera', 'pass');
  private hallLoc = locationsFor(this.g, this.hallProg, 'secondaryCamera', 'pass');
  private filmLoc = locationsFor(this.g, this.programs.film, 'secondaryCamera', 'pass', 'refractGlass', 'refractPot');
  private sinkLoc = locationsFor(this.g, this.programs.sink, 'volume', 'transmit', 'runoffState');
  private waterRect: Rect = [0, 0, 0, 0];
  private depthLoc = locationsFor(this.g, this.programs.shade, 'secondaryCamera', 'pass');
  private fogLoc = locationsFor(this.g, this.programs.scatter, 'depthIsInvZ');
  private extractLoc = locationsFor(this.g, this.programs.extract, 'lensHeight', 'depthIsInvZ', 'invScene', 'skyAxis');
  private bloomLoc = locationsFor(this.g, this.programs.bloom, 'size');
  private postLoc = locationsFor(this.g, this.programs.finish, 'diopters', 'aaLevel', 'shaftsOn',
    'handoff', 'focus', 'peek', 'exposing', 'pullIn', 'size', 'invScene', 'depthIsInvZ', 'grain');
  private still = new StillSamples();
  private previous = new Target(this.g);
  private resolved = new Target(this.g);
  private retention = this.g.getUniformLocation(this.programs.resolve, 'retention');
  private reprojection = this.g.getUniformLocation(this.programs.resolve, 'reprojection');
  private hasHalfFloat = !!(this.g.getExtension('EXT_color_buffer_float') || this.g.getExtension('EXT_color_buffer_half_float'));
  private halfDepth = new Target(this.g, false, false, false, -1, 'r16f');
  private lensDepth = new Target(this.g, false, false, false, -1, 'rgba16f');
  private gatherColor = this.g.getUniformLocation(this.programs.downDepth, 'gatherColor');
  private bloomTarget = new Target(this.g);
  private ubo = this.g.createBuffer()!;
  private data = new Float32Array(frameFloats);
  private power: Vec4 = [0, 0, 0, 0];
  private headphones: Vec4 = [0, 0, 0, 0];
  private secondary = new Float32Array(16);
  private projection = new WindowProjection();
  private glassRect: Rect = [0, 0, 0, 0];
  private scissorRect: Rect = [0, 0, 0, 0];
  private reflectionKey = new RenderKey(27);
  private revision = 0;
  private shade = this.programs.shade;
  private extract = this.programs.extract;
  private shafts = new Target(this.g, false, true, false, 1);
  private glow = new Target(this.g, false, true, false, 5);
  private finish = this.programs.finish;
  private vao = this.g.createVertexArray()!;
  private buffer = this.g.createBuffer()!;
  private index = this.g.createBuffer()!;
  private grade = this.g.createTexture()!;
  private bounce = this.g.createTexture()!;
  private volume = this.g.createTexture()!;
  private surfaces = this.g.createTexture()!;
  private runoff = new RainQueue();
  private pane = new PaneTexture(this.g);
  private rainSurface = new Target(this.g);
  private strands: StrandLayer;
  private rainVAO = this.g.createVertexArray()!;
  private drops = this.g.createBuffer()!;
  private backdrop = new Target(this.g);
  private motion = new MirrorMotion();
  private optics = new RenderKey(8);
  private skylight = new Target(this.g, false, false, true);
  private reflected = -1;
  private refreshed = -1;
  private scene = new Target(this.g, true);
  sceneScale = 1;
  private mirror = new Target(this.g, true);
  private sillMirror = new Target(this.g, true, true, false, 4);
  private probe = new RoomProbe(this.g);
  private planes = new ReflectionPyramid(this.g, this.programs.convolve);
  private floorKey = -1;
  private floorUpdate = -1;
  private shadow = new Target(this.g, false, false, true);
  private lanternDepth = new Target(this.g, false, false, true);
  private lanternView = new Target(this.g, true, true, false, 5);
  private opticalImage?: WebGLTexture;
  private glassPlate?: WebGLTexture;
  private plateImage?: Projector['slide'];
  private lanternRefresh = -Infinity;
  private silhouette = 0;
  private blockers = blockerSampler(this.g);
  private paper = texture(this.g, true);
  private fur = texture(this.g, true);
  private undercoat = texture(this.g, true);
  private veneer = texture(this.g, true);
  private hud = new HudTexture(this.g);
  private files = new Pinboard();
  private printRevision = -1;
  private loadedImage?: HTMLCanvasElement | HTMLImageElement;
  private filmTexture?: WebGLTexture;
  private cards = texture(this.g, true);
  private scope = new Target(this.g, false, true);
  private scopeGlyphs = texture(this.g, true);
  private signal = new ScopeSignal();
  private scopeLoc = locationsFor(this.g, this.programs.scope, 'labels', 'widths', 'history', 'levels', 'signalData');
  private galley = true;
  private studio = true;
  private catVisible = true;
  private sillStart: number;
  private sillEnd: number;
  private polishEnd: number;
  readonly catAttention = new CatAttention();
  private sillKey = new RenderKey(15);
  private sillDirty = false;
  private skyStart: number;
  private railSplit: number;
  private mirrorEnd: number;
  private horizon = 0;
  private hall = 0;
  private sky = 0;
  private interior = 0;
  private exterior = 0;
  private end = 0;
  private reflectedEnd = 0;
  private practicalAtlas = new Target(this.g, false, false, true);
  private fixturesKey = new RenderKey(10);
  private lastBed = -1;
  private tableKey = -1;
  private tableUpdate = -1;
  private shadowDirty = true;
  private shadowKey = new RenderKey(24);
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
    for (const p of [...programs.room, this.reflProg, this.extProg, this.skyProg, this.hallProg, this.shade, programs.scatter, programs.film, programs.sink, programs.strands, this.extract]) {
      const block = g.getUniformBlockIndex(p, 'FrameUniforms');
      const bytes = g.getActiveUniformBlockParameter(p, block, g.UNIFORM_BLOCK_DATA_SIZE);
      if (bytes !== this.data.byteLength) throw Error(`FrameUniforms requires ${bytes} bytes, expected ${this.data.byteLength}`);
      g.uniformBlockBinding(p, block, 0);
    }
    // Wood, floor and all other materials have disjoint reflection needs.
    // Reuse two texture units per batch within the WebGL 2 minimum of 16.
    programs.room.forEach((p, i) => samplers(g, p, {
      paper: 0, screen: 1, depthMap: 2, scope: 3, tabby: 4, cards: 6, sunMap: 7,
      roomImage: 5, lightField: 8, materials: 9, varnish: 11, practicalDepth: 12,
      lacquer: 13, bounceField: 14, runoff: 15, groom: 3, lampDepth: 10, walnut: 4,
      projectionImage: surfaceKinds[i] === M.Wood || surfaceKinds[i] === M.Floor ? 6 : 11,
      projectionDepth: surfaceKinds[i] === M.Wood ? 11 : 13,
    }));
    samplers(g, this.reflProg, {
      projectionImage: 11, projectionDepth: 13,
      paper: 0, screen: 1, depthMap: 2, scope: 3, tabby: 4, cards: 6, sunMap: 7,
      lightField: 8, materials: 9, practicalDepth: 12, bounceField: 14,
    });
    samplers(g, programs.strands, { hideLight: 10 });
    this.strands = new StrandLayer(g, state, programs.strands, mesh);
    samplers(g, programs.convolve, { floorImage: 11, deskImage: 13 });
    samplers(g, this.extProg, { paper: 0, materials: 9, paneFilm: 8 });
    samplers(g, this.hallProg, { paper: 0, materials: 9 });
    samplers(g, programs.film, { depthMap: 2, sunMap: 7, mirror: 4, roomImage: 5, backdrop: 10, runoff: 15, materials: 9, paneFilm: 8, projectionImage: 11, projectionDepth: 13 });
    g.uniform3f(g.getUniformLocation(programs.film, 'rainLayers'), 1, 2, 3);
    samplers(g, programs.sink, { roomImage: 5, backdrop: 10 });
    samplers(g, programs.downDepth, { depth: 0, scene: 1 });
    samplers(g, programs.scatter, { depth: 0, depthMap: 2, sunMap: 7, materials: 9, projectionImage: 11, projectionDepth: 13 });
    samplers(g, programs.resolve, { currentImage: 0, previousImage: 1, depth: 2 });
    samplers(g, this.extract, { scene: 0, depth: 3 });
    samplers(g, programs.bloom, { glow: 0 });
    samplers(g, this.finish, { scene: 0, hud: 1, glow: 2, depth: 3, shafts: 4, workspace: 5, bloom: 6, halfDepth: 7, grade: 10 });
    this.data.set(lamp, u.lamp);
    this.data.set(tv, u.tube);
    this.data.set(oldRing, u.otherRing);
    const atlas = new Atlas();
    for (const id of mesh.labels) atlas.tile(id);
    // One clockwise draw per reflected range, including the thin sheets.
    // Probe and shadow passes keep the original two-sided index ranges.
    const reverse = reversedTriangles(mesh.indices, mesh.railSplit, mesh.sky);
    const backs = reversedTriangles(mesh.indices, mesh.coarseSplit);
    const { ranges, output } = surfaceBatches(mesh);
    const casters = sillCasters(mesh);
    const polish = sillReflection(mesh.vertices, casters);
    this.ranges = ranges;
    this.skyStart = mesh.sky + reverse.length;
    this.railSplit = mesh.railSplit;
    this.interior = mesh.interior;
    this.horizon = mesh.horizon;
    this.hall = mesh.hall + reverse.length;
    this.silhouette = mesh.silhouette + reverse.length;
    this.sky = mesh.sky;
    this.exterior = mesh.exterior + reverse.length;
    this.end = mesh.end + reverse.length;
    this.reflectedEnd = mesh.indices.length + reverse.length;
    this.mirrorEnd = this.reflectedEnd + backs.length;
    this.sillStart = this.mirrorEnd + output.length;
    this.sillEnd = this.sillStart + casters.length;
    this.polishEnd = this.sillEnd + polish.length;
    printShop(atlas.canvas.getContext('2d')!);
    housewares(atlas.canvas.getContext('2d')!);
    cameraDecals(atlas.canvas.getContext('2d')!, atlas.ids);
    upload(g, this.paper, atlas.canvas, true);
    const filter = g.getExtension('EXT_texture_filter_anisotropic');
    const samples = filter ? Math.min(4, g.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
    if (filter) g.texParameterf(g.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT, samples);
    for (const [image, tex] of [[programs.coat, this.fur], [programs.groom, this.undercoat], [programs.walnut, this.veneer]] as const) {
      state.bindTexture(g.TEXTURE_2D, tex);
      if (tex !== this.fur) {
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.REPEAT);
      }
      if (filter) g.texParameterf(g.TEXTURE_2D, filter.TEXTURE_MAX_ANISOTROPY_EXT,
        tex === this.veneer ? Math.min(2, samples) : samples);
      if (image.complete && image.naturalWidth) upload(g, tex, image, true);
      else {
        const average = tex === this.veneer ? [103, 60, 39, 255] : [184, 133, 87, 255];
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(average));
        image.onload = () => {
          state.activeTexture(g.TEXTURE0);
          upload(g, tex, image, true);
          image.onload = null;
        };
      }
    }
    upload(g, this.scopeGlyphs, scopeFont(), true);
    samplers(g, programs.scope, { glyphs: 0 });
    state.bindVertexArray(this.rainVAO);
    state.bindBuffer(g.ARRAY_BUFFER, this.drops);
    g.bufferData(g.ARRAY_BUFFER, this.runoff.instances.byteLength, g.STREAM_DRAW);
    for (let i = 0; i < 2; i++) {
      g.enableVertexAttribArray(i);
      g.vertexAttribPointer(i, i === 0 ? 4 : 2, g.FLOAT, false, floatsPerDrop * 4, i * 16);
      g.vertexAttribDivisor(i, 1);
    }
    state.bindVertexArray(this.vao);
    state.bindBuffer(g.ARRAY_BUFFER, this.buffer);
    g.bufferData(g.ARRAY_BUFFER, mesh.vertices, g.STATIC_DRAW);
    state.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.index);
    g.bufferData(g.ELEMENT_ARRAY_BUFFER, this.polishEnd * 4, g.STATIC_DRAW);
    g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, 0, mesh.indices, 0, mesh.sky);
    if (reverse.length) g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, mesh.sky * 4, reverse);
    g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, this.skyStart * 4, mesh.indices, mesh.sky);
    g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, this.reflectedEnd * 4, backs);
    g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, this.mirrorEnd * 4, output);
    g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, this.sillStart * 4, casters);
    g.bufferSubData(g.ELEMENT_ARRAY_BUFFER, this.sillEnd * 4, polish);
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

    state.activeTexture(g.TEXTURE10);
    state.bindTexture(g.TEXTURE_3D, this.grade);
    g.texImage3D(g.TEXTURE_3D, 0, g.RGBA8, gradeSize, gradeSize, gradeSize, 0, g.RGBA, g.UNSIGNED_BYTE, filmStock());
    g.texParameteri(g.TEXTURE_3D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    for (const wrap of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R])
      g.texParameteri(g.TEXTURE_3D, wrap, g.CLAMP_TO_EDGE);
    state.activeTexture(g.TEXTURE14);
    state.bindTexture(g.TEXTURE_3D, this.bounce);
    g.texImage3D(
      g.TEXTURE_3D,
      0,
      g.RGBA8,
      probes.x,
      probes.y,
      probes.z * bounceSlices,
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
      g.bufferData(g.ARRAY_BUFFER, this.runoff.instances, g.STREAM_DRAW, 0, this.runoff.visible * floatsPerDrop);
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
  // The secondary exterior range also serves the unjittered Eco view.
  private opaque(from: number, split: number, to: number) {
    if (from < split) {
      this.state.enable(this.g.CULL_FACE);
      this.drawRange(from, split);
      this.state.disable(this.g.CULL_FACE);
    }
    if (split < to) this.drawRange(split, to);
  }
  private drawReflected(from: number, to: number) {
    this.state.frontFace(this.g.CW);
    this.state.enable(this.g.CULL_FACE);
    this.drawRange(from, to);
    this.state.disable(this.g.CULL_FACE);
    this.state.frontFace(this.g.CCW);
  }
  private drawDepthOpaque(rect: Rect | null) {
    // EQUAL needs identical triangle order after clipping. Reversing a
    // two-sided sheet in just one pass can change depth rounding by one
    // unit, leaving holes along sleeves, fixtures and the station canopy.
    this.state.enable(this.g.CULL_FACE);
    const general = this.ranges[this.ranges.length - 2]!;
    const last = this.armVisible ? general.held : this.studio ? general.end : general.right;
    const begin = this.galley ? 0 : this.ranges[0]!.left;
    this.drawRange(this.mirrorEnd + begin, this.catVisible ? this.sillStart : this.mirrorEnd + last);
    this.state.disable(this.g.CULL_FACE);
    if (!rect) return;
    this.state.enable(this.g.SCISSOR_TEST);
    this.state.scissor(...rect);
    // Exclude the mirrored station windings between these ranges.
    this.drawRange(this.interior, this.sky);
    this.drawRange(this.skyStart, this.exterior);
    this.state.disable(this.g.SCISSOR_TEST);
  }
  private bindLight() {
    this.state.sample(11, this.opticalImage ?? this.paper);
    this.state.sample(13, this.opticalImage ? this.lanternDepth.tex : this.shadow.tex);
  }

  // The light travels through an actual secondary view of the street or
  // through a developed exposure. A separate depth camera looks the other
  // way from the front lens. No CPU readback or desktop capture is needed.
  private projectLight(f: Frame, time: number, full: boolean, yard: number) {
    const { state, g, lanternDepth, lanternView, extLoc, skyLoc, depthLoc } = this;
    const { projector } = f;
    if (projector.slide) {
      if (projector.slide !== this.plateImage) {
        state.activeTexture(g.TEXTURE5);
        this.glassPlate ??= texture(g, true);
        upload(g, this.glassPlate, projector.slide, true);
        this.plateImage = projector.slide;
      }
      this.opticalImage = this.glassPlate;
    } else {
      const w = full ? 1280 : 768;
      // The shutter steps at 30 Hz. Relays, arc flashes and lightning
      // bypass the cadence limit, while shadow motion stays full-rate.
      if (this.opticalImage !== lanternView.tex || lanternView.w !== w ||
          Math.abs(time - this.lanternRefresh) >= .032 || f.storm.flash > .02 ||
          this.data[u.mechanism + 2]! > .01 || f.pane.responding) {
        lanternView.bind(w, Math.round(w / 1.97));
        state.clearColor(.09 * yard, .196 * yard, .272 * yard, 1);
        g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
        state.useProgram(this.extProg);
        g.uniform1i(extLoc.pass, -2);
        g.uniformMatrix4fv(extLoc.secondaryCamera, false, outsideCamera);
        this.drawRange(this.interior, this.sky);
        state.useProgram(this.skyProg);
        g.uniform1i(skyLoc.pass, -2);
        g.uniformMatrix4fv(skyLoc.secondaryCamera, false, outsideCamera);
        this.drawRange(this.skyStart, this.exterior);
        lanternView.finish();
        this.lanternRefresh = time;
      }
      this.opticalImage = lanternView.tex;
    }
    lanternDepth.bind(full ? 1536 : 768, full ? 780 : 390);
    state.useProgram(this.shade);
    g.clear(g.DEPTH_BUFFER_BIT);
    g.uniform1i(depthLoc.pass, -3);
    g.uniformMatrix4fv(depthLoc.secondaryCamera, false, projector.lens.camera);
    this.drawRange(0, this.interior);
    this.drawRange(this.silhouette, this.end);
  }
  private drawShadedOpaque(eye: Vec, rect: Rect | null, full: boolean, fixtures: boolean,
    hold: number, floor: boolean, table: boolean, polished: boolean) {
    const { g, state } = this;
    state.enable(g.CULL_FACE);
    for (let i = 0; i < this.batches.length; i++) {
      if (surfaceKinds[i] === M.Fur && !this.catVisible) continue;
      const range = this.ranges[i]!;
      const begin = this.galley ? range.first : range.left;
      const end = this.armVisible && range.held > range.end ? range.held : this.studio ? range.end : range.right;
      if (end === begin) continue;
      const batch = this.batches[i]!;
      if (surfaceKinds[i] === M.Wood) {
        state.sample(6, this.opticalImage ?? this.paper);
        state.sample(11, this.opticalImage ? this.lanternDepth.tex : this.shadow.tex);
        state.sample(13, table ? this.planes.desk : polished ? this.sillMirror.tex : this.paper);
      } else if (surfaceKinds[i] === M.Floor) {
        state.sample(6, this.opticalImage ?? this.paper);
        state.sample(11, floor ? this.planes.floor : this.paper);
        state.sample(13, this.opticalImage ? this.lanternDepth.tex : this.shadow.tex);
      } else {
        state.sample(6, this.cards);
        this.bindLight();
      }
      // Only the fur program samples the second hair map. Share the scope
      // unit with it to fit the 16 fragment samplers guaranteed by WebGL2.
      state.sample(3, surfaceKinds[i] === M.Fur ? this.undercoat : this.scope.tex);
      if (surfaceKinds[i] === M.Wood || surfaceKinds[i] === M.Floor) state.sample(4, this.veneer);
      else if (surfaceKinds[i] === M.Fur) state.sample(4, this.fur);
      else if (surfaceKinds[i] === undefined && this.filmTexture) state.sample(4, this.filmTexture);
      const { program, loc } = batch;
      // These programs only ever use the primary camera (pass defaults to 0).
      state.useProgram(program);
      if (batch.fixtures !== Number(fixtures)) {
        batch.fixtures = Number(fixtures);
        g.uniform1i(loc.practicalsOn, batch.fixtures);
      }
      if (loc.deskReflection || loc.floorReflection) {
        g.uniform1i(loc.heldPlane, hold);
        if (hold) g.uniformMatrix3fv(loc.priorCamera, false, this.motion.previousBasis);
        if (loc.deskReflection) g.uniform1i(loc.deskReflection, Number(table));
        if (loc.sillGloss) g.uniform1i(loc.sillGloss, Number(polished));
        if (loc.floorReflection) g.uniform1i(loc.floorReflection, Number(floor));
      }
      this.drawRange(this.mirrorEnd + begin, this.mirrorEnd + end);
    }
    state.disable(g.CULL_FACE);
    if (!rect) return;
    this.state.enable(this.g.SCISSOR_TEST);
    this.state.scissor(...rect);
    this.state.useProgram(this.extProg);
    this.camera(0, eye, this.extLoc);
    if (full) this.drawRange(this.interior, this.sky);
    else this.opaque(this.horizon, this.railSplit, this.sky);
    this.state.useProgram(this.skyProg);
    this.camera(0, eye, this.skyLoc);
    this.drawRange(this.skyStart, this.exterior);
    this.state.disable(this.g.SCISSOR_TEST);
  }

  private feed(n: NightShift, s: Flat, f: Frame, levels: Vec4, time: number, rail: number) {
    const { image, album } = f.camera;
    if (image && image !== this.loadedImage) {
      this.filmTexture ??= texture(this.g, true);
      upload(this.g, this.filmTexture, image, true);
      this.loadedImage = image;
    }
    const remount = this.printRevision !== album.revision;
    if (!remount && Math.abs(time - this.lastScope) < .17) return;
    this.lastScope = time;
    if (remount) {
      this.printRevision = album.revision;
      this.files.invalidate();
    }
    if (this.files.update(n, album.thumbnails)) upload(this.g, this.cards, this.files.sheet, true);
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
  private captureFace = (face: number, camera: Float32Array) => {
    const { state, g, reflLoc, extLoc } = this;
    state.useProgram(this.reflProg);
    g.uniform1i(reflLoc.pass, -1);
    g.uniformMatrix4fv(reflLoc.secondaryCamera, false, camera);
    // Closed and two-sided surfaces share the same depth-tested range.
    this.drawRange(this.end, this.reflectedEnd);
    if (faceDraws(face) === 2) {
      state.useProgram(this.extProg);
      g.uniform1i(extLoc.pass, -1);
      g.uniformMatrix4fv(extLoc.secondaryCamera, false, camera);
      this.drawRange(this.interior, this.sky);
    }
  };

  private camera(mode: -2 | 0 | 1 | 4 | 5, eye: Vec, loc: typeof this.depthLoc) {
    this.g.uniform1i(loc.pass, mode);
    if (!mode) return;
    const { look, right, up } = this.projection;
    const m = this.secondary;
    m.set(eye);
    m.set(look, 4);
    m.set(right, 8);
    m.set(up, 12);
    const axis = mode === 1 ? 2 : 1;
    for (let i = axis; i < 16; i += 4) m[i] = -m[i]!;
    if (mode === 1) m[2] = m[2]! - 6.024;
    if (mode === 5) m[1] = m[1]! + 1.6;
    if (mode === -2) m[1] = m[1]! + 1.14;
    this.g.uniformMatrix4fv(loc.secondaryCamera, false, m);
  }

  draw(n: NightShift, s: Flat, f: Frame, hud: HudFrame, profiler?: GpuProfiler, preview = 0) {
    const state = this.state;
    // The compositor starts the frame before any terminal draws. Direct
    // callers without a profiler start here instead.
    const drawStart = profiler ? 0 : state.drawCount;
    const g = this.g,
      w = g.drawingBufferWidth,
      h = g.drawingBufferHeight;
    state.activeTexture(g.TEXTURE0);
    // Advance only the visual clocks on the title screen. An outage in a
    // saved game still holds the train while the player is in the menu.
    const time = s.time + preview;
    const power = lightsInto(this.power, s);
    const rail = preview && power[0] ? previewRail(s, preview) : s.rail;
    const { storm } = f;
    const weather = storm.weather;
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
    const tan = hall ? .52 : f.camera.focalLength(focalLength(s.fov, w / h, f.focus, f.swivel, f.pullIn), w / h);
    const train = trains(rail);
    const calmCat = n.game.crtSettings.reducedMotion;
    const visitor = this.catAttention.advance(time, f.pose, storm,
      power[3]! * f.roomLight ** 2 + f.dawn * (1 - f.slats), calmCat, f.catTouch, s.catTrust);
    catPoseInto(this.data, time, rail, train, power[0], calmCat, visitor, f.catTouch);
    this.strands.release(time, this.data, f.catTouch.brush, this.catAttention.rest.brush, calmCat);
    const pour = time - s.poured;
    const headphones = headsetPoseInto(this.headphones, f.pose, f.wear, f.swivel, f.slide);
    const data = this.data;
    f.camera.write(data);
    data[u.time] = time;
    data[u.turn] = f.turn;
    data[u.reach] = f.reach;
    data[u.grip] = f.grip;
    const servings = visibleServings(s, f.drink ?? 0);
    data[u.tip] = sipAngle(f.tip, servings);
    f.drain.write(data, s);
    data[u.cord] = f.cord;
    // A render-only preview can scrub the pour clock. On restoring a save
    // away from the worktop, the carafe stays seated and the cup is full.
    const pourPreview = !f.pour.matches(s.poured) && s.cup === 'counter' &&
      pour < coffeeTiming.release && f.pose.eye[0] < -2.35 && Math.abs(f.pose.eye[2] - .53) < .84;
    data[u.fillCup] = f.pour.active || pourPreview ? Math.min(servings, 4 * transferred(pour, true)) : servings;
    data[u.carafe] = f.pour.active ? f.pour.pose(time) : pourPreview ? carafePose(pour) : 0;
    carafeTravel(data, u.potTravel, data[u.carafe]!);
    const brewing = s.brew > s.poured;
    potInto(data, u.coffee, data[u.carafe]!, brewing ? -1 : f.pour.active || pourPreview ? pour : coffeeTiming.stop,
      s.brew < 0 ? 0 : brewing ? range(time - s.brew, 0.4, 6) : 1, s.drawn);
    data[u.detail] = f.scale;
    data[u.stream] = f.pour.active ? f.pour.stream(time) : pourPreview && pour > coffeeTiming.start && pour < coffeeTiming.last
      ? pour - coffeeTiming.start : 0;
    data[u.brewing] = s.brew >= 0 && time - s.brew < 6 ? 1 : 0;
    data[u.calm] = Number(n.game.crtSettings.reducedMotion);
    const typing = n.op === 17 && !n.game.missionCompleted && n.seconds > 5 && !data[u.calm];
    const stroke = typing ? remoteStroke(time) : undefined;
    data[u.mechanism] = stroke?.key ?? 0;
    data[u.mechanism + 1] = stroke?.travel ?? 0;
    data[u.mechanism + 2] = data[u.calm] ? 0 : power[0]! * railArc(rail) * (1 - f.dawn);
    data[u.mechanism + 3] = Number(n.knock || f.visitor > 0);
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
    const relay = f.projector;
    data.set(relay.lens.framing, u.lanternTiltXY);
    data.set(relay.lens.offset, u.lanternPitch);
    data[u.lanternPitch + 3] = relay.carrier;
    data[u.projector] = !hall && power[3]! > .98 && f.focus < .985 ? relay.iris : 0;
    data[u.projector + 1] = Number(!!relay.slide);
    data[u.projector + 2] = relay.motor;
    data[u.projector + 3] = relay.dim;
    data[u.switched] = f.lamp * (1 - relay.dim * .932);
    // Perceptual control, applied only to the fixed apartment fixtures.
    data[u.roomLight] = power[3]! * f.roomLight ** 2 * (1 - relay.dim * .969);
    const sink = f.sink;
    data[u.plumbing] = sink.hot;
    data[u.plumbing + 1] = sink.cold;
    data[u.plumbing + 2] = sink.wet;
    data[u.plumbing + 3] = sink.impact;
    data[u.alert] = s.output === 'lamp' && s.lamp ? f.alert * power[3]! : 0;
    data[u.off] = Number(f.off);
    data[u.train] = train;
    data[u.railTime] = rail;
    data[u.bus] = busPosition(time);
    data[u.lease] = s.phase === 'retained' ? 1 : power[2]!;
    data[u.dawn] = f.dawn;
    data[u.office] = f.office;
    data[u.fixedSign] = f.fixed;
    data[u.ringing] = handsetLevel(n.seconds, n.incoming, n.knock || s.pending === 11, f.callLight, f.callMeter);
    data[u.op] = n.op;
    data[u.wipe] = Number(f.pane.field.active);
    data[u.night] = s.phase === 'wave' ? 0 : s.phase === 'dark' ? range(s.elapsed, 1.5, 2.1) : 1;
    data[u.watch] = f.alert;
    data[u.bulletin] = Number(s.morning === 'glass-house' && f.dawn > 0.3);
    data[u.heat] = !s.cold ? range(data[u.fillCup]!, 0, 0.92) * (1 - range(pour + s.windChill, 14, 54)) : 0;
    data[u.ventilator] = f.fan.angle;
    data[u.ventilator + 1] = f.fan.speed;
    data[u.ventilator + 2] = f.fan.button;
    data[u.ventilator + 3] = f.fan.travel;
    data.set(f.mug, u.mug);
    data.set(f.pane.pad, u.clearSpot);
    data.set(f.pane.hand, u.paneHand);
    data.set(f.pane.signal, u.relayImage);
    data.set(f.elbow, u.elbow);
    f.body.write(data, f.pose);
    data.set(f.beamHand.wrist, u.beamWrist);
    data.set(f.beamHand.gesture, u.beamGesture);
    f.spill.write(data, s);
    data.set(f.lag, u.lag);
    data.set(locations[s.ring], u.ringPos);
    data.set(headphones, u.headsetPose);
    data.set(power, u.power);
    storm.write(data, f.slats);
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
    // At low Auto scales a scene-sized resolve costs less than running
    // FXAA at display size once settled. Keep Eco's single-frame path.
    const settle = (!f.camera.active || f.camera.aiming) && storm.flash + storm.glow < .02 && !hall && !f.focus && !f.peek && !f.pullIn && !f.grip && !data[u.carafe] &&
      !f.beamHand.wrist[3] && !crt.reducedMotion && s.graphics !== 'eco' && W * H <= 3_810_000 && s.antialias !== 'off';
    this.still.advance(settle, f.pose, W, H, tan, time, f.steadyPose);
    data[jitter] = this.still.dx;
    data[jitter + 1] = this.still.dy;
    const tier = f.scale < 0.8 ? 512 : 1024;
    const { main, either, top, look, right, up } = windowRectsInto(this.projection, f.pose, tan, w / h);
    data.set(f.pose.eye, u.cameraEye);
    data.set(look, u.cameraLook);
    data.set(right, u.cameraRight);
    data.set(up, u.cameraUp);
    g.bufferSubData(g.UNIFORM_BUFFER, 0, data);
    this.galley = seesSector(galleyBox, this.projection, f.pose.eye, tan, W / H);
    this.studio = seesSector(studioBox, this.projection, f.pose.eye, tan, W / H);
    this.catVisible = seesSector(catBox, this.projection, f.pose.eye, tan, W / H);
    const fibres = this.catVisible && !hall && !f.focus ? strandLevel(f.pose.eye, .5 * H * tan, tier > 512) : 0;
    this.armVisible = f.grip > .0009 || data[u.carafe]! > .0009 || data[u.stream]! > .0009 ||
      data[u.catTouch + 3]! > .0009 || data[u.paneHand]! > .0009 || f.camera.active ||
      data[u.bodyGait + 3]! >= 3 || data[u.beamWrist + 3]! > .0009;
    const outside = !hall && either && f.focus <= 0.82;
    const rect = outside ? pixelsInto(this.glassRect, either, W, H) : null;
    // Retain the moving water and cached fixture shadows on the first
    // two adaptive steps. Drop the additional cameras before those cues.
    const retainDetail = f.scale >= 0.72;
    const wet = !!rect && retainDetail;
    const water = (sink.visible || f.drain.airborne || s.basinFilm > 0) &&
      !hall && this.galley && seesSector(sinkBox, this.projection, f.pose.eye, tan, W / H);
    const projectRain = retainDetail && !hall && f.focus <= .82 && f.pose.eye[2] < 1.5 && f.pose.pitch < -.1;
    if ((wet || projectRain) && this.runoff.update(s.seed, time, weather[0]!, weather[2]!)) this.drawRain();
    state.enable(g.DEPTH_TEST);
    state.depthFunc(g.LEQUAL);
    state.depthMask(true);
    state.disable(g.BLEND);
    state.disable(g.CULL_FACE);
    state.bindVertexArray(this.vao);

    const key = this.shadowKey;
    key.add(tier);
    key.add(Number(data[u.finder] !== 0));
    key.add(data[u.rollers + 3]! * 8 + data[u.finder + 3]!);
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
    key.add(Math.round((f.tip + f.drain.roll) * 6));
    const pad = f.pane.hand[0] > .001;
    key.add(pad ? Math.round(f.pane.pad[0] * 96) : 0);
    key.add(pad ? Math.round(f.pane.pad[1] * 96) : 0);
    key.add(Math.round(f.pane.hand[0] * 30 + data[u.catTouch + 3]! * 36 + data[u.catReach + 3]! * 14));
    if (key.changed()) this.shadowDirty = true;
    // Quantise movement at approximately one texel of the window view.
    // Cosine as well as sine distinguishes a full head turn at departure.
    const pose = this.sillKey;
    pose.add(Math.round(data[u.catPose]!));
    pose.add(Math.round(data[u.catPose + 1]! * 30));
    pose.add(Math.round(data[u.catPose + 3]! * 7));
    pose.add(Math.round(data[u.catTurn]! * 19));
    pose.add(Math.round(data[u.catTurn + 1]! * 19));
    pose.add(Math.round(data[u.catTurn + 3]! * 19));
    pose.add(Math.round(data[u.catMuscle]! * 3));
    pose.add(Math.round(data[u.catMuscle + 1]! * 3));
    pose.add(Math.round(data[u.catReach]! * 21));
    // The paw travels across the face even with the elbow fully raised.
    // Quantise the projected contact point and the head's independent
    // translation to avoid freezing their shadows at the top of a wipe.
    for (let k = 0; k < 3; k++) {
      pose.add(Math.round(data[u.catOffer + k]! * 225));
      pose.add(Math.round(data[u.catPoise + k]! * 225));
    }
    if (pose.changed()) this.sillDirty = true;
    if (!hall && this.shadowDirty) {
      this.sillDirty = false;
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
    } else if (!hall && this.sillDirty) {
      this.sillDirty = false;
      this.skylight.bind(tier * 2, tier);
      state.useProgram(this.shade);
      g.uniform1i(this.depthLoc.pass, 3);
      state.enable(g.SCISSOR_TEST);
      const [x, y, width, height] = sillTile;
      state.scissor(x * tier * 2, y * tier, width * tier * 2, height * tier);
      g.clear(g.DEPTH_BUFFER_BIT);
      this.drawRange(this.sillStart, this.sillEnd);
      state.disable(g.SCISSOR_TEST);
    }
    // The lantern is stationary and the movable bedding is in its reach.
    // The two kitchen tiles also follow the pot and wrist. Changes at the
    // desk never force a rebuild of the other six projections.
    const fixtures = !hall && retainDetail && data[u.roomLight]! > 0.001;
    const bed = Math.round(f.bed * 15);
    const fixtureKey = this.fixturesKey;
    if (fixtures) {
      fixtureKey.add(bed);
      fixtureKey.add(Math.round(5 * sink.hot) * 8 + Math.round(5 * sink.cold));
      fixtureKey.add(Math.round(data[u.carafe]! * 31));
      fixtureKey.add(cupIndex[s.cup]);
      const near = f.mug[0] < -2.42 && f.grip > 0;
      for (const v of f.mug) fixtureKey.add(near ? Math.round(v * 45) : 0);
      fixtureKey.add(near ? Math.round(f.reach * 45) : 0);
      fixtureKey.add(near ? Math.round((f.tip + f.drain.roll) * 45) : 0);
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
    state.sample(15, (wet || projectRain) && this.rainSurface.w ? this.rainSurface.tex : this.paper);
    state.sample(0, this.paper);
    state.sample(1, this.terminal.tex);
    state.sample(2, this.shadow.tex);
    state.sample(3, this.scope.tex);
    state.sample(4, this.fur);
    state.sample(6, this.cards);
    state.sample(7, this.skylight.tex);
    this.pane.bind(f.pane.field, this.paper);
    if (data[u.projector]! > .0001) this.projectLight(f, time, tier > 512, yard);
    else this.opticalImage = undefined;
    this.bindLight();

    const reflections = this.reflectionKey;
    reflections.add(W);
    reflections.add(H);
    for (const v of f.pose.eye) reflections.add(Math.round(v * 512));
    for (const v of look) reflections.add(Math.round(v * 1024));
    reflections.add(tan);
    reflections.add(data[u.finder]!);
    reflections.add(this.printRevision);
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
    reflections.add(Math.round((storm.flash + storm.glow) * 14));
    reflections.add(Math.round(data[u.projector]! * 36));
    reflections.add(data[u.projector]! > .0001 ? Math.floor(time * 21) : 0);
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
    let drawFloor = floor && (floorMoved || (periodicBudget && Math.abs(time - this.floorUpdate) > 0.16));
    if (drawFloor && !floorMoved) periodicBudget = false;
    // Reflect the actual monitor, chair and lamps across the polished
    // writing surface. Blur from the mip pyramid follows local roughness.
    const table = !hall && tier > 512 && f.focus === 0 && top;
    const tableMoved = this.tableKey !== mirrorKey;
    let drawTable = !!table && (tableMoved || (periodicBudget && Math.abs(time - this.tableUpdate) > 0.11));
    const optics = this.optics;
    optics.add(W);
    optics.add(H);
    optics.add(tan);
    optics.add(f.slats);
    optics.add(f.lamp);
    optics.add(data[u.roomLight]!);
    optics.add(storm.flash + storm.glow);
    optics.add(Number(f.off));
    const hold = this.motion.advance(this.projection, f.pose.eye, time, !!table && floor, optics.changed(), f.steadyPose?.eye);
    if (hold === 1) drawFloor = false;
    if (hold === 2) drawTable = false;
    // Both wooden planes use one lacquer sampler. Prefer the larger desk
    // in the wide shots where its top and the sill can both be visible.
    const polished = !table && fibres > 0 && tier > 512 && f.pose.eye[1] > .5705 &&
      seesSector(sillBox, this.projection, f.pose.eye, tan, W / H);
    if (drawMirror || drawFloor || drawTable || polished) {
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
      this.drawReflected(this.end, this.mirrorEnd);
      state.disable(g.SCISSOR_TEST);
    }
    const planeW = Math.max(16, Math.ceil(W * .25 * mirrorExtent));
    const planeH = Math.max(16, Math.ceil(H * .25 * mirrorExtent));
    if (drawFloor || drawTable) this.planes.resize(planeW, planeH);
    if (drawFloor) {
      this.floorKey = mirrorKey;
      this.floorUpdate = time;
      // Keep the active target out of the shader’s sampler set.
      this.planes.bind(0);
      state.useProgram(this.reflProg);
      this.camera(4, f.pose.eye, this.reflLoc);
      // Clear outside the scissor too. Coarse blur levels see this border
      // when pitching past the horizon.
      state.clearColor(0.027, 0.053, 0.077, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      state.enable(g.SCISSOR_TEST);
      const above = Math.tan(-f.pose.pitch - 0.123) * tan * mirrorScale;
      state.scissor(0, 0, planeW, Math.ceil(planeH * Math.min(1, Math.max(0, 0.51 + above * 0.5))));
      this.drawReflected(this.end, this.mirrorEnd);
      if (outside) {
        state.useProgram(this.extProg);
        this.camera(4, f.pose.eye, this.extLoc);
        this.drawReflected(this.horizon, this.skyStart);
      }
      state.disable(g.SCISSOR_TEST);
    }
    if (drawTable && table) {
      this.tableUpdate = time;
      this.tableKey = mirrorKey;
      this.planes.bind(1);
      state.useProgram(this.reflProg);
      this.camera(5, f.pose.eye, this.reflLoc);
      state.clearColor(0.021, 0.036, 0.059, 1);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      state.enable(g.SCISSOR_TEST);
      state.scissor(...mirrorScissor(this.scissorRect, table, planeW, planeH));
      this.drawReflected(this.end, this.mirrorEnd);
      if (outside) {
        state.useProgram(this.extProg);
        this.camera(5, f.pose.eye, this.extLoc);
        this.drawReflected(this.horizon, this.skyStart);
      }
      state.disable(g.SCISSOR_TEST);
    }
    if (polished) {
      // A local, premultiplied reflection of just the moving animal and
      // hand over the board. The static room remains in the light probe.
      this.sillMirror.bind(Math.min(640, Math.max(16, Math.ceil(W / 4))),
        Math.min(448, Math.max(16, Math.ceil(H / 4))));
      state.useProgram(this.reflProg);
      this.camera(-2, f.pose.eye, this.reflLoc);
      state.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      this.drawRange(this.sillEnd, this.polishEnd);
      this.sillMirror.finish();
    }
    this.planes.filter(drawFloor, drawTable);
    this.bindLight();
    const prepass = W * H >= 1280 * 720 && tier > 512 && !f.focus;
    if (!hall) {
      const circuits = Number(f.off) | Number(power[0] > .5) << 1 |
        Number(power[1] > .5) << 2 | Number(power[2] > .5) << 3;
      this.probe.schedule.update(data[u.roomLight]!, data[u.taskLight + 3]!,
        f.slats, circuits, f.dawn, storm.flash + storm.glow);
      if (!this.probe.schedule.complete) {
        // All terminal draws precede the scene. Reserve only the remaining
        // opaque, translucent and post passes. A face must fit in full.
        const depthDraws = prepass ? (rect ? 3 : 1) : 0;
        const sceneDraws = depthDraws + Number(fibres > 0) + this.batches.length + (rect ? (tier > 512 ? 2 : 3) : 0) + 1 + Number(water);
        const postDraws = 3 + Number(this.still.count > 0) + Number(tier > 512) * (1 + Number(this.hasHalfFloat));
        const remaining = 28 - sceneDraws - postDraws - (state.drawCount - drawStart);
        if (remaining > 0) {
          state.useProgram(this.reflProg);
          g.uniform1i(this.reflLoc.practicalsOn, Number(fixtures));
          state.clearColor(.09 * yard, .196 * yard, .272 * yard, 1);
          this.probe.capture(Math.min(remaining, 3), this.captureFace);
        }
      }
    }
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
      this.drawRange(this.hall, this.silhouette);
    } else {
      if (prepass) {
        // Both programs share the invariant vertex projection and sample grid.
        state.useProgram(this.shade);
        this.camera(0, f.pose.eye, this.depthLoc);
        g.colorMask(false, false, false, false);
        this.drawDepthOpaque(rect);
        g.colorMask(true, true, true, true);
        state.depthFunc(g.EQUAL);
        state.depthMask(false);
      }
      state.sample(10, this.shadow.tex);
      g.bindSampler(10, this.blockers);
      this.drawShadedOpaque(f.pose.eye, rect, tier > 512, fixtures, hold, floor, !!table, polished);
      g.bindSampler(10, null);
      if (prepass) state.depthFunc(g.LEQUAL);
    }
    // Keep the opaque scene entirely on the GPU. Sample it again through
    // individual droplets only while the glazing is in view.
    const refract = wet && f.focus === 0;
    const transmit = water && retainDetail && f.focus === 0;
    const pot = data[u.carafe]! > .001 ? raisedPotBox : potBox;
    const glass = !hall && retainDetail && !f.focus && this.galley && f.pose.eye[0] < -1.38 &&
      seesSector(pot, this.projection, f.pose.eye, tan, W / H);
    state.useProgram(this.programs.film);
    this.bindLight();
    this.camera(0, f.pose.eye, this.filmLoc);
    state.sample(4, this.mirror.w ? this.mirror.tex : this.paper);
    g.uniform1i(this.filmLoc.refractGlass, Number(refract));
    g.uniform1i(this.filmLoc.refractPot, Number(glass));
    const copy = fibres > 0 || refract || transmit || glass;
    if (copy) {
      // Preserve the full-resolution destination under clear glass. Only
      // the optically blurred transmission needs the half-size backdrop.
      const bw = Math.max(1, W >> 1), bh = Math.max(1, H >> 1);
      if (bw !== this.backdrop.w || bh !== this.backdrop.h) {
        this.backdrop.bind(bw, bh);
        state.bindFramebuffer(g.READ_FRAMEBUFFER, this.scene.fb);
      } else state.bindFramebuffer(g.DRAW_FRAMEBUFFER, this.backdrop.fb);
      if (fibres > 0) {
        // Pigment and local light at each root are already in the opaque
        // buffer. Use the same downsample that feeds the wet glass.
        g.blitFramebuffer(0, 0, W, H, 0, 0, bw, bh, g.COLOR_BUFFER_BIT, g.LINEAR);
      } else {
        if (refract) this.copyBackdrop(rect, W, H);
        if (transmit) this.copyBackdrop(sinkRect(this.waterRect, this.projection, f.pose.eye, tan, W, H), W, H);
        if (glass) this.copyBackdrop(sinkRect(this.waterRect, this.projection, f.pose.eye, tan, W, H, pot), W, H);
      }
      this.scene.bind(W, H);
    }
    state.sample(10, copy ? this.backdrop.tex : this.paper);
    state.enable(g.BLEND);
    state.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA);
    // Keep the receiver's indirect-light share and raster mask intact.
    g.colorMask(true, true, true, false);
    state.depthMask(false);
    if (!hall) this.drawRange(this.exterior, this.hall);
    if (fibres > 0) this.strands.draw(fibres);
    if (water) {
      state.bindVertexArray(null);
      state.useProgram(this.programs.sink);
      g.uniform1fv(this.sinkLoc.volume, sink.history);
      g.uniform1i(this.sinkLoc.transmit, Number(transmit));
      g.uniform4f(this.sinkLoc.runoffState, sink.dropAge, sink.ringAge, sink.warmth, sink.drain);
      state.drawArrays(g.TRIANGLES, 0, f.drain.airborne ? basinVertices : sink.airborne ? sinkVertices : 6);
    }
    g.colorMask(true, true, true, true);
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
      state.sample(2, this.scene.depth!);
      g.uniformMatrix4fv(this.reprojection, false, this.still.reprojection);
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
    // Keep the skyline at infinity when looking outside. Rack towards
    // the cat, tube, carafe or raised cup. The terminal and HUD stay native.
    const x = tv[0] - f.pose.eye[0], y = tv[1] - f.pose.eye[1], z = tv[2] - f.pose.eye[2];
    const distance = Math.hypot(x, y, z);
    const facing = (x * look[0] + y * look[1] + z * look[2]) / Math.max(0.001, distance);
    const tubeFocus = (1 - range(distance, 0.58, 1.56)) * range(facing, 0.84, 0.988);
    const deskFocus = (1 - range(distance, .82, 1.21)) * range(facing, .79, .96);
    const subject = this.catVisible ? catFocus(f.pose.eye, look, data[u.catPose + 1]!) : 0;
    const closeUp = Math.max(tubeFocus * 1.08, deskFocus * 0.91, data[u.carafe]! * 1.32, f.grip * f.tip * 1.61, subject);
    const aperture = tier > 512 && !hall && !data[u.calm]! && !f.camera.active ? closeUp * (1 - range(f.focus, 0.0, 0.38)) : 0;
    // Outside the focal plane, prefilter depth and colour together. A
    // bokeh tap can now test a foreground occluder with one coherent read.
    const useHalfDepth = this.hasHalfFloat && (shafts || lensHeight > 0);
    const gather = aperture >= .05;
    const reduced = gather ? this.lensDepth : this.halfDepth;
    if (useHalfDepth) {
      reduced.bind(halfW, halfH);
      state.useProgram(this.programs.downDepth);
      state.sample(0, this.scene.depth!);
      state.sample(1, color);
      g.uniform1i(this.gatherColor, Number(gather));
      state.drawArrays(g.TRIANGLES, 0, 3);
    }
    const postDepth = useHalfDepth ? reduced.tex : this.scene.depth!;
    if (shafts) {
      this.shafts.bind(quarterW, quarterH);
      const fog = this.programs.scatter;
      state.useProgram(fog);
      state.sample(0, postDepth);
      state.sample(2, this.shadow.tex);
      state.sample(7, this.skylight.tex);
      g.uniform1i(this.fogLoc.depthIsInvZ, Number(useHalfDepth));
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
    g.uniform2f(this.extractLoc.skyAxis, right[0]*.354-right[2]*.832, up[0]*.354+up[1]*.427-up[2]*.832);
    state.drawArrays(g.TRIANGLES, 0, 3);
    this.glow.finish();
    if (!hall) {
      this.bloomTarget.bind(quarterW, quarterH);
      state.useProgram(this.programs.bloom);
      state.sample(0, this.glow.tex);
      g.uniform2f(this.bloomLoc.size, w, h);
      state.drawArrays(g.TRIANGLES, 0, 3);
    }
    state.bindFramebuffer(g.FRAMEBUFFER, null);
    state.viewport(0, 0, w, h);
    state.useProgram(this.finish);
    g.uniform1f(this.postLoc.diopters, aperture);
    g.uniform1i(this.postLoc.aaLevel, this.still.count >= 4 ? 0 : antialiasModes.indexOf(s.antialias));
    state.sample(3, this.scene.depth!);
    state.sample(4, shafts ? this.shafts.tex : this.paper);
    g.uniform1i(this.postLoc.shaftsOn, Number(shafts));
    state.sample(2, this.glow.tex);
    state.sample(6, this.bloomTarget.w ? this.bloomTarget.tex : this.paper);
    state.sample(7, postDepth);
    g.uniform1i(this.postLoc.depthIsInvZ, Number(useHalfDepth));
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
    // Resolve a single unobstructed frame when the shutter is pressed.
    // Copy it before browser compositing, then redraw the viewfinder.
    if (f.camera.shutter && !preview) {
      g.uniform1i(this.postLoc.exposing, 1);
      state.drawArrays(g.TRIANGLES, 0, 3);
      f.camera.expose(g.canvas as HTMLCanvasElement, s, label, f.camera.subject,
        f.camera.subject === 'reply' ? stationChime(f.pane.field.data, f.pane.replySeconds) : undefined);
      g.uniform1i(this.postLoc.exposing, 0);
    }
    state.drawArrays(g.TRIANGLES, 0, 3);
    state.activeTexture(g.TEXTURE0);
  }
  private copyBackdrop(rect: Rect, W: number, H: number) {
    const g = this.g, { w: bw, h: bh } = this.backdrop;
    const x0 = Math.floor(rect[0] * bw / W), y0 = Math.floor(rect[1] * bh / H);
    const x1 = Math.ceil((rect[0] + rect[2]) * bw / W);
    const y1 = Math.ceil((rect[1] + rect[3]) * bh / H);
    g.blitFramebuffer(Math.round(x0 * W / bw), Math.round(y0 * H / bh),
      Math.round(x1 * W / bw), Math.round(y1 * H / bh), x0, y0, x1, y1, g.COLOR_BUFFER_BIT, g.LINEAR);
  }
  dispose() {
    const g = this.g;
    for (const t of [
      this.scene,
      this.previous,
      this.resolved,
      this.rainSurface,
      this.lanternView,
      this.lanternDepth,
      this.scope,
      this.glow,
      this.halfDepth,
      this.lensDepth,
      this.bloomTarget,
      this.shafts,
      this.backdrop,
      this.practicalAtlas,
      this.mirror,
      this.sillMirror,
      this.shadow,
      this.skylight,
      this.terminal,
      this.focusedTerminal,
    ])
      t.dispose();
    this.runoff.dispose();
    this.strands.dispose();
    this.pane.dispose();
    g.deleteSampler(this.blockers);
    if (this.filmTexture) g.deleteTexture(this.filmTexture);
    if (this.glassPlate) g.deleteTexture(this.glassPlate);
    this.planes.dispose();
    this.probe.dispose();
    this.programs.dispose();
    for (const t of [
      this.paper,
      this.fur,
      this.undercoat,
      this.veneer,
      this.hud.texture,
      this.scopeGlyphs,
      this.cards,
      this.volume,
      this.grade,
      this.bounce,
      this.surfaces,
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
