import { SCENE_BG, type AsciiFramebuffer } from '../tui/framebuffer';
import { GlyphAtlas, packCells } from '../tui/atlas';
import type { FrameDamage } from '../tui/damage';
import type { GridMetrics } from '../tui/grid';
import {
  buildPaletteUniforms,
  hexToRgbaFloats,
  type TuiTheme,
} from '../tui/palette';
import { glState, type GLStateCache } from './glState';
import { computeCellScissorInto, computeUploadRangesInto, type UploadRange } from './cellUploads';
import type { Renderer, RenderStats } from './types';

const GRID_VERT = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in uint aCell;

uniform int uCols;
uniform float uCellW;
uniform float uCellH;
uniform float uOffsetX;
uniform float uOffsetY;
uniform float uDpr;
uniform vec2 uPixelSize;

flat out uint vCell;
out vec2 vLocalUv;
out vec2 vSceneUv;
uniform float uRows;

void main() {
  int idx = gl_InstanceID;
  int col = idx % uCols;
  int row = idx / uCols;

  float x0 = floor((uOffsetX + float(col) * uCellW) * uDpr + 0.5);
  float x1 = floor((uOffsetX + float(col + 1) * uCellW) * uDpr + 0.5);
  float y0 = floor((uOffsetY + float(row) * uCellH) * uDpr + 0.5);
  float y1 = floor((uOffsetY + float(row + 1) * uCellH) * uDpr + 0.5);

  float vx = float(gl_VertexID & 1);
  float vy = float((gl_VertexID >> 1) & 1);

  float px = mix(x0, x1, vx);
  float py = mix(y0, y1, vy);

  vec2 ndc = vec2(
    (px / uPixelSize.x) * 2.0 - 1.0,
    1.0 - (py / uPixelSize.y) * 2.0
  );

  gl_Position = vec4(ndc, 0.0, 1.0);
  vCell = aCell;
  vLocalUv = vec2(vx, vy);
  vSceneUv = (vec2(col, row) + vLocalUv) / vec2(float(uCols), uRows);
}
`;

const GRID_FRAG = `#version 300 es
precision highp float;
precision highp int;

flat in uint vCell;
in vec2 vLocalUv;
in vec2 vSceneUv;
uniform sampler2D uScene;

uniform sampler2D uRegTex;
uniform sampler2D uBoldTex;
uniform int uColsPerSheet;
uniform vec2 uGlyphPx;
uniform vec4 uFg[16];
uniform vec4 uBg[10];

out vec4 fragColor;

void main() {
  uint slotRaw = vCell & 0xFFFFu;
  uint fgIdx = (vCell >> 16u) & 0xFu;
  uint bgIdx = (vCell >> 20u) & 0xFu;
  uint attr = (vCell >> 24u) & 0xFFu;

  vec3 bg = bgIdx == ${SCENE_BG}u ? texture(uScene, vSceneUv).rgb : uBg[min(bgIdx, 9u)].rgb;
  vec3 fg = uFg[min(fgIdx, 15u)].rgb;

  if ((attr & 2u) != 0u) {
    fg = mix(bg, fg, 0.58);
  }

  float cov = 0.0;
  uint slotIndex = slotRaw & 0x7FFFu;
  if (slotIndex > 0u) {
    int gIdx = int(slotIndex - 1u);
    int gx = (gIdx % uColsPerSheet) * int(uGlyphPx.x);
    int gy = (gIdx / uColsPerSheet) * int(uGlyphPx.y);
    ivec2 localPx = ivec2(
      clamp(floor(vLocalUv.x * uGlyphPx.x), 0.0, uGlyphPx.x - 1.0),
      clamp(floor(vLocalUv.y * uGlyphPx.y), 0.0, uGlyphPx.y - 1.0)
    );
    ivec2 texCoord = ivec2(gx + localPx.x, gy + localPx.y);
    if ((slotRaw & 0x8000u) != 0u) {
      cov = texelFetch(uBoldTex, texCoord, 0).a;
    } else {
      cov = texelFetch(uRegTex, texCoord, 0).a;
    }
  }

  vec3 color = mix(bg, fg, cov);

  if ((attr & 4u) != 0u && vLocalUv.y > 0.90) {
    color = fg;
  }

  fragColor = vec4(color, 1.0);
}
`;

const SWATCH_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aColor;
out vec4 vColor;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
  vColor = aColor;
}
`;

const SWATCH_FRAG = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 fragColor;
void main() {
  fragColor = vColor;
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export class WebGL2Renderer implements Renderer {
  readonly name = 'webgl2' as const;
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private metrics: GridMetrics | null = null;
  private theme: TuiTheme | null = null;
  private atlas: GlyphAtlas | null = null;
  private tubeAtlas: GlyphAtlas | null = null;
  private uploadedAtlas: GlyphAtlas | null = null;

  private gridProg: WebGLProgram | null = null;
  private swatchProg: WebGLProgram | null = null;
  private gridVao: WebGLVertexArrayObject | null = null;
  private swatchVao: WebGLVertexArrayObject | null = null;
  private cellBuf: WebGLBuffer | null = null;
  private swatchBuf: WebGLBuffer | null = null;
  private regTex: WebGLTexture | null = null;
  private sceneTex: WebGLTexture | null = null;
  private sceneWidth = 0;
  private sceneHeight = 0;
  private uSceneLoc: WebGLUniformLocation | null = null;
  private uRowsLoc: WebGLUniformLocation | null = null;
  private boldTex: WebGLTexture | null = null;

  private packedCells = new Uint32Array(0);
  private themeDirty = true;
  private state!: GLStateCache;
  private lastLayout?: GridMetrics;
  private lastGrid?: AsciiFramebuffer;
  private lastTubeTarget: WebGLFramebuffer | null = null;
  private readonly clip: [number, number, number, number] = [0, 0, 0, 0];
  private ranges: UploadRange[] = [];
  private swatches = new Float32Array(0);
  private clear: [number, number, number, number] = [0, 0, 0, 1];
  private stats = { backend: this.name, drawCalls: 0, uploadedCells: 0, lastFrameMs: 0 };
  private onContextLostCb: (() => void) | null = null;

  private uColsLoc: WebGLUniformLocation | null = null;
  private uCellWLoc: WebGLUniformLocation | null = null;
  private uCellHLoc: WebGLUniformLocation | null = null;
  private uOffsetXLoc: WebGLUniformLocation | null = null;
  private uOffsetYLoc: WebGLUniformLocation | null = null;
  private uDprLoc: WebGLUniformLocation | null = null;
  private uPixelSizeLoc: WebGLUniformLocation | null = null;
  private uColsPerSheetLoc: WebGLUniformLocation | null = null;
  private uGlyphPxLoc: WebGLUniformLocation | null = null;
  private uFgLoc: WebGLUniformLocation | null = null;
  private uBgLoc: WebGLUniformLocation | null = null;
  private uRegTexLoc: WebGLUniformLocation | null = null;
  private uBoldTexLoc: WebGLUniformLocation | null = null;

  constructor(onContextLost?: () => void) {
    this.onContextLostCb = onContextLost ?? null;
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLostCb?.();
  };

  attach(canvas: HTMLCanvasElement, metrics: GridMetrics, theme: TuiTheme): boolean {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return false;

    const gridProg = linkProgram(gl, GRID_VERT, GRID_FRAG);
    const swatchProg = linkProgram(gl, SWATCH_VERT, SWATCH_FRAG);
    if (!gridProg || !swatchProg) return false;

    this.canvas = canvas;
    this.gl = gl;
    this.state = glState(gl);
    this.gridProg = gridProg;
    this.swatchProg = swatchProg;
    this.theme = theme;

    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);

    this.uRowsLoc = gl.getUniformLocation(gridProg, 'uRows');
    this.uSceneLoc = gl.getUniformLocation(gridProg, 'uScene');
    this.uColsLoc = gl.getUniformLocation(gridProg, 'uCols');
    this.uCellWLoc = gl.getUniformLocation(gridProg, 'uCellW');
    this.uCellHLoc = gl.getUniformLocation(gridProg, 'uCellH');
    this.uOffsetXLoc = gl.getUniformLocation(gridProg, 'uOffsetX');
    this.uOffsetYLoc = gl.getUniformLocation(gridProg, 'uOffsetY');
    this.uDprLoc = gl.getUniformLocation(gridProg, 'uDpr');
    this.uPixelSizeLoc = gl.getUniformLocation(gridProg, 'uPixelSize');
    this.uColsPerSheetLoc = gl.getUniformLocation(gridProg, 'uColsPerSheet');
    this.uGlyphPxLoc = gl.getUniformLocation(gridProg, 'uGlyphPx');
    this.uFgLoc = gl.getUniformLocation(gridProg, 'uFg');
    this.uBgLoc = gl.getUniformLocation(gridProg, 'uBg');
    this.uRegTexLoc = gl.getUniformLocation(gridProg, 'uRegTex');
    this.uBoldTexLoc = gl.getUniformLocation(gridProg, 'uBoldTex');

    this.state.useProgram(gridProg);
    gl.uniform1i(this.uSceneLoc, 2);
    gl.uniform1i(this.uRegTexLoc, 0);
    gl.uniform1i(this.uBoldTexLoc, 1);

    this.gridVao = gl.createVertexArray();
    this.cellBuf = gl.createBuffer();
    this.state.bindVertexArray(this.gridVao);
    this.state.bindBuffer(gl.ARRAY_BUFFER, this.cellBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, 0);
    gl.vertexAttribDivisor(0, 1);

    this.swatchVao = gl.createVertexArray();
    this.swatchBuf = gl.createBuffer();
    this.state.bindVertexArray(this.swatchVao);
    this.state.bindBuffer(gl.ARRAY_BUFFER, this.swatchBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    this.state.bindVertexArray(null);

    this.state.activeTexture(gl.TEXTURE2);
    this.sceneTex = this.createAtlasTexture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.state.activeTexture(gl.TEXTURE0);
    this.regTex = this.createAtlasTexture(gl);
    this.boldTex = this.createAtlasTexture(gl);

    this.resize(metrics);
    this.themeDirty = true;
    return true;
  }

  private createAtlasTexture(gl: WebGL2RenderingContext): WebGLTexture | null {
    const tex = gl.createTexture();
    if (!tex) return null;
    this.state.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private uploadAtlasTextures(atlas = this.atlas): void {
    const gl = this.gl;
    if (!gl || !atlas || atlas === this.uploadedAtlas || !this.regTex || !this.boldTex) return;

    this.state.activeTexture(gl.TEXTURE0);
    this.state.bindTexture(gl.TEXTURE_2D, this.regTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.regularMask);

    this.state.activeTexture(gl.TEXTURE1);
    this.state.bindTexture(gl.TEXTURE_2D, this.boldTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.boldMask);
    this.uploadedAtlas = atlas;
  }

  resize(metrics: GridMetrics): void {
    this.metrics = metrics;
    this.lastGrid = this.lastLayout = undefined;
    if (this.canvas) {
      this.canvas.width = metrics.pixelW;
      this.canvas.height = metrics.pixelH;
    }
    const total = metrics.cols * metrics.rows;
    this.packedCells = new Uint32Array(total);
    this.atlas = new GlyphAtlas(metrics.cellW, metrics.cellH, metrics.dpr);

    if (this.gl && this.cellBuf) {
      this.state.viewport(0, 0, metrics.pixelW, metrics.pixelH);
      this.state.bindBuffer(this.gl.ARRAY_BUFFER, this.cellBuf);
      this.gl.bufferData(this.gl.ARRAY_BUFFER, this.packedCells.byteLength, this.gl.DYNAMIC_DRAW);
      this.uploadAtlasTextures();
    }
  }

  setTheme(theme: TuiTheme): void {
    this.theme = theme;
    this.themeDirty = true;
  }

  rebuildAtlas(): void {
    if (!this.metrics) return;
    this.tubeAtlas = null;
    this.lastGrid = this.lastLayout = undefined;
    this.atlas = new GlyphAtlas(this.metrics.cellW, this.metrics.cellH, this.metrics.dpr);
    this.uploadAtlasTextures();
  }

  get context() { return this.gl; }

  render(fb: AsciiFramebuffer, damage: FrameDamage, target: WebGLFramebuffer | null = null, metrics = this.metrics): RenderStats {
    const t0 = performance.now();
    const gl = this.gl;
    const theme = this.theme;
    // Bake the physical CRT's glyphs at their actual texel size, even on a 1x display.
    const tube = metrics && metrics !== this.metrics;
    if (tube && this.tubeAtlas?.dpr !== metrics.dpr)
      this.tubeAtlas = new GlyphAtlas(metrics.cellW, metrics.cellH, metrics.dpr);
    const atlas = tube ? this.tubeAtlas : this.atlas;
    if (!gl || !metrics || !theme || !atlas || !this.gridProg || !this.gridVao || !this.cellBuf) {
      return { backend: 'webgl2', drawCalls: 0, uploadedCells: 0, lastFrameMs: 0 };
    }

    // Only the physical tube has persistent pixels and a dedicated damage tracker.
    const tubeTarget = tube && !fb.scene && !fb.customSwatches.length ? target : null;
    const clipped = tubeTarget !== null && tubeTarget === this.lastTubeTarget &&
      this.lastGrid === fb && this.lastLayout === metrics && this.uploadedAtlas === atlas &&
      !this.themeDirty && computeCellScissorInto(damage, metrics, this.clip);
    this.lastTubeTarget = null;
    this.uploadAtlasTextures(atlas);
    this.state.bindFramebuffer(gl.FRAMEBUFFER, target);
    this.state.viewport(0, 0, metrics.pixelW, metrics.pixelH);
    this.state.disable(gl.DEPTH_TEST);
    this.state.disable(gl.BLEND);
    const total = fb.cols * fb.rows;
    if (this.packedCells.length !== total) {
      this.packedCells = new Uint32Array(total);
      this.state.bindBuffer(gl.ARRAY_BUFFER, this.cellBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.packedCells.byteLength, gl.DYNAMIC_DRAW);
    }

    // The tube and native targets have independent snapshots but share
    // this instance buffer. Repack it even for equal-sized grids on a swap.
    const ranges = this.ranges;
    const count = computeUploadRangesInto(this.lastGrid === fb ? damage : {
      full: true, changedCells: total, hasSwatches: false,
    }, fb.cols, total, ranges);
    this.lastGrid = fb;
    let uploadedCells = 0;
    if (count > 0) {
      this.state.bindBuffer(gl.ARRAY_BUFFER, this.cellBuf);
      for (let i = 0; i < count; i++) {
        const rng = ranges[i]!;
        packCells(fb, this.packedCells, rng.start, rng.end, atlas.tables);
        gl.bufferSubData(gl.ARRAY_BUFFER, rng.start * 4, this.packedCells, rng.start, rng.end - rng.start);
        uploadedCells += rng.end - rng.start;
      }
    }

    if (!clipped) {
      if (this.themeDirty) this.clear = hexToRgbaFloats(theme.bg[0]!);
      const [vr, vg, vb] = this.clear;
      this.state.clearColor(vr, vg, vb, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    this.state.useProgram(this.gridProg);
    this.state.activeTexture(gl.TEXTURE2);
    this.state.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    if (fb.scene) {
      if (this.sceneWidth !== fb.scene.width || this.sceneHeight !== fb.scene.height) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fb.scene);
        this.sceneWidth = fb.scene.width;
        this.sceneHeight = fb.scene.height;
      } else {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, fb.scene);
      }
    }
    if (metrics !== this.lastLayout) {
      this.lastLayout = metrics;
      gl.uniform1f(this.uRowsLoc, fb.rows);
      gl.uniform1i(this.uColsLoc, fb.cols);
      gl.uniform1f(this.uCellWLoc, metrics.cellW);
      gl.uniform1f(this.uCellHLoc, metrics.cellH);
      gl.uniform1f(this.uOffsetXLoc, metrics.offsetX);
      gl.uniform1f(this.uOffsetYLoc, metrics.offsetY);
      gl.uniform1f(this.uDprLoc, metrics.dpr);
      gl.uniform2f(this.uPixelSizeLoc, metrics.pixelW, metrics.pixelH);
      gl.uniform1i(this.uColsPerSheetLoc, atlas.colsPerSheet);
      gl.uniform2f(this.uGlyphPxLoc, atlas.cellPxW, atlas.cellPxH);
    }

    if (this.themeDirty) {
      const uniforms = buildPaletteUniforms(theme);
      gl.uniform4fv(this.uFgLoc, uniforms.fg);
      gl.uniform4fv(this.uBgLoc, uniforms.bg);
      this.themeDirty = false;
    }

    this.state.activeTexture(gl.TEXTURE0);
    this.state.bindTexture(gl.TEXTURE_2D, this.regTex);
    this.state.activeTexture(gl.TEXTURE1);
    this.state.bindTexture(gl.TEXTURE_2D, this.boldTex);

    this.state.bindVertexArray(this.gridVao);
    // Every cell writes opaque pixels, so a partial update needs no clear.
    if (clipped) {
      this.state.scissor(...this.clip);
      this.state.enable(gl.SCISSOR_TEST);
    }
    try {
      this.state.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, total);
    } finally {
      if (clipped) this.state.disable(gl.SCISSOR_TEST);
    }
    let drawCalls = 1;

    // Optional second micro-pass for true-hex custom swatches
    if (fb.customSwatches.length > 0 && this.swatchProg && this.swatchVao && this.swatchBuf) {
      const floatsPerQuad = 6 * 6; // 6 vertices * (x, y, r, g, b, a)
      const size = fb.customSwatches.length * floatsPerQuad;
      if (this.swatches.length < size) this.swatches = new Float32Array(size);
      const data = this.swatches;
      const pad = Math.max(1, Math.round(metrics.dpr * 2));
      let ptr = 0;

      for (let i = 0; i < fb.customSwatches.length; i++) {
        const sw = fb.customSwatches[i];
        if (sw.row < 0 || sw.row >= fb.rows || sw.col < 0 || sw.col >= fb.cols) continue;
        const px0 = metrics.colPx[sw.col] + pad;
        const px1 = metrics.colPx[Math.min(fb.cols, sw.col + sw.wCols)] - pad;
        const py0 = metrics.rowPx[sw.row] + pad;
        const py1 = metrics.rowPx[sw.row + 1] - pad;

        const nx0 = (px0 / metrics.pixelW) * 2 - 1;
        const nx1 = (px1 / metrics.pixelW) * 2 - 1;
        const ny0 = 1 - (py0 / metrics.pixelH) * 2;
        const ny1 = 1 - (py1 / metrics.pixelH) * 2;

        const [r, g, b, a] = hexToRgbaFloats(sw.hex);
        for (let v = 0; v < 6; v++) {
          data[ptr++] = v === 1 || v === 3 || v === 4 ? nx1 : nx0;
          data[ptr++] = v === 2 || v >= 4 ? ny1 : ny0;
          data[ptr++] = r;
          data[ptr++] = g;
          data[ptr++] = b;
          data[ptr++] = a;
        }
      }

      if (ptr > 0) {
        this.state.useProgram(this.swatchProg);
        this.state.bindVertexArray(this.swatchVao);
        this.state.bindBuffer(gl.ARRAY_BUFFER, this.swatchBuf);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW, 0, ptr);
        this.state.drawArrays(gl.TRIANGLES, 0, ptr / 6);
        drawCalls++;
      }
    }

    this.state.bindVertexArray(null);

    this.lastTubeTarget = tubeTarget;
    this.stats.drawCalls = drawCalls;
    this.stats.uploadedCells = uploadedCells;
    this.stats.lastFrameMs = performance.now() - t0;
    return this.stats;
  }

  dispose(): void {
    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    }
    const gl = this.gl;
    if (gl) {
      if (this.gridProg) gl.deleteProgram(this.gridProg);
      if (this.swatchProg) gl.deleteProgram(this.swatchProg);
      if (this.gridVao) gl.deleteVertexArray(this.gridVao);
      if (this.swatchVao) gl.deleteVertexArray(this.swatchVao);
      if (this.cellBuf) gl.deleteBuffer(this.cellBuf);
      if (this.swatchBuf) gl.deleteBuffer(this.swatchBuf);
      if (this.regTex) gl.deleteTexture(this.regTex);
      if (this.boldTex) gl.deleteTexture(this.boldTex);
      if (this.sceneTex) gl.deleteTexture(this.sceneTex);
    }
    this.sceneWidth = this.sceneHeight = 0;
    this.gl = null;
    this.canvas = null;
    this.lastTubeTarget = null;
    this.atlas = this.tubeAtlas = this.uploadedAtlas = null;
  }
}
