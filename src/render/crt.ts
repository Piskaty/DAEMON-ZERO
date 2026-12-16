import { glState, type GLStateCache } from './glState';
import { hexToRgbaFloats, type TuiTheme } from '../tui/palette';
import { HudTexture } from './hudTexture';
import type { CrtSettings, HudFrame } from './types';

const inks = new Map<string, [number, number, number, number]>();
export function crtInk(theme: TuiTheme, mode: CrtSettings['tintMode']) {
  const color = mode === 'mono' ? theme.fg[1]! : theme.crtTint[mode];
  let ink = inks.get(color);
  if (!ink) inks.set(color, ink = hexToRgbaFloats(color));
  return ink;
}

const CRT_VERT = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`;

const CRT_FRAG = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform sampler2D uControls;
uniform int uControlHeight;
uniform float uScanlines;
uniform float uPitch;
uniform float uGrain;
uniform float uVignette;
uniform float uTint;
uniform vec3 uLineInk;
uniform vec3 uMotion; // x: grainSeed, y: glitchCenterY (<0 when idle), z: glitchStrength

out vec4 fragColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  vec2 uv = (p / uResolution) * 2.0 - 1.0;

  // Cosine horizontal scanlines
  float beam = 0.5 + 0.5 * cos(6.2831853 * (uResolution.y - p.y - 0.5) / max(2.0, uPitch));
  float scan = uScanlines * (1.0 - beam);

  // Subtle corner vignette
  float vig = smoothstep(0.35, 1.65, dot(uv, uv)) * uVignette;

  // Deterministic film grain
  float gRand = hash12(floor(p) + vec2(uMotion.x * 17.3, uMotion.x * 31.7)) - 0.5;
  float grain = gRand * uGrain;

  // Horizontal tracking glitch band
  float glitchAdd = 0.0;
  if (uMotion.y >= 0.0 && uMotion.z > 0.001) {
    float dist = abs(p.y / uResolution.y - uMotion.y);
    float band = exp(-dist * 52.0);
    float stripe = hash12(vec2(floor(p.y * 0.5), uMotion.x * 9.1));
    glitchAdd = band * (stripe * 0.45 + 0.15) * uMotion.z;
  }

  float remaining = clamp(1.0 - vig, 0.0, 1.0);
  float alpha = clamp(1.0 - (1.0 - scan) * remaining + glitchAdd * 0.35, 0.0, 0.85);
  vec3 rgb =
    uLineInk * (scan * uTint * 1.4 + glitchAdd * 0.55) * remaining +
    vec3(max(grain, 0.0));

  vec4 control = vec4(0.);
  if (int(p.y) < uControlHeight) {
    control = texelFetch(uControls, ivec2(int(p.x), uControlHeight - 1 - int(p.y)), 0);
    // Keep fine lettering readable at the lower corners of the tube.
    alpha *= 1. - control.a * .55;
  }
  float cover = control.a * (1. - alpha);
  fragColor = vec4(clamp(rgb + control.rgb * cover, 0., 1.), alpha + cover);
}
`;

export class TerminalPass {
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uRes: WebGLUniformLocation | null = null;
  private uScan: WebGLUniformLocation | null = null;
  private uPitch: WebGLUniformLocation | null = null;
  private uGrain: WebGLUniformLocation | null = null;
  private uVig: WebGLUniformLocation | null = null;
  private uTint: WebGLUniformLocation | null = null;
  private uInk: WebGLUniformLocation | null = null;
  private uMotion: WebGLUniformLocation | null = null;
  private controls?: HudTexture;
  private uHeight: WebGLUniformLocation | null = null;

  private state!: GLStateCache;
  private previous = new Float64Array(9);
  private ink?: number[];
  private lastGrainTick = 0;
  private grainSeed = 1;
  private glitchSurge = 0;

  attach(gl: WebGL2RenderingContext): boolean {
    const vs = gl.createShader(gl.VERTEX_SHADER);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    if (!vs || !fs) return false;
    gl.shaderSource(vs, CRT_VERT);
    gl.compileShader(vs);
    gl.shaderSource(fs, CRT_FRAG);
    gl.compileShader(fs);
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS) || !gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return false;
    }

    const prog = gl.createProgram();
    if (!prog) return false;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return false;
    }

    this.gl = gl;
    this.state = glState(gl);
    this.previous.fill(NaN);
    this.ink = undefined;
    this.prog = prog;
    this.vao = gl.createVertexArray();
    this.uRes = gl.getUniformLocation(prog, 'uResolution');
    this.uScan = gl.getUniformLocation(prog, 'uScanlines');
    this.uPitch = gl.getUniformLocation(prog, 'uPitch');
    this.uGrain = gl.getUniformLocation(prog, 'uGrain');
    this.uVig = gl.getUniformLocation(prog, 'uVignette');
    this.uTint = gl.getUniformLocation(prog, 'uTint');
    this.uInk = gl.getUniformLocation(prog, 'uLineInk');
    this.uMotion = gl.getUniformLocation(prog, 'uMotion');
    this.uHeight = gl.getUniformLocation(prog, 'uControlHeight');
    this.state.useProgram(prog);
    gl.uniform1i(gl.getUniformLocation(prog, 'uControls'), 0);
    this.state.activeTexture(gl.TEXTURE0);
    this.controls = new HudTexture(gl);
    return true;
  }

  triggerGlitchSurge(strength = 0.85): void {
    this.glitchSurge = Math.max(this.glitchSurge, Math.min(1, strength));
  }

  render(settings: CrtSettings, theme: TuiTheme, nowMs: number, traceRatio: number, hud?: HudFrame): void {
    const gl = this.gl;
    if (!gl || !this.prog || !this.vao || (!settings.enabled && !hud)) return;
    this.state.useProgram(this.prog);
    this.state.activeTexture(gl.TEXTURE0);
    this.controls!.bind(hud);
    const last = this.previous;
    const height = hud?.pixels.height ?? 0;
    if (last[0] !== height) gl.uniform1i(this.uHeight, last[0] = height);

    const reduced = settings.reducedMotion || !settings.enabled;
    const grainRate = reduced ? 0 : settings.grainRate;
    if (grainRate > 0 && nowMs - this.lastGrainTick >= 1000 / grainRate) {
      this.lastGrainTick = nowMs;
      this.grainSeed = (this.grainSeed + 1) % 997;
    }

    // Decay transient glitch surges
    this.glitchSurge = Math.max(0, this.glitchSurge - 0.025);

    const effectiveGlitch = reduced
      ? 0
      : Math.min(1, settings.glitches / 100 + this.glitchSurge + (traceRatio >= 0.75 ? 0.35 : 0));

    let glitchY = -1.0;
    let glitchAmp = 0.0;
    if (effectiveGlitch > 0.01) {
      const cycle = (nowMs * 0.00055) % 1;
      const trigger = Math.sin(nowMs * 0.0031) * Math.sin(nowMs * 0.0073);
      if (this.glitchSurge > 0.05 || traceRatio >= 0.75 || trigger > 1 - effectiveGlitch * 0.35) {
        glitchY = cycle;
        glitchAmp = Math.max(effectiveGlitch * 0.65, this.glitchSurge);
      }
    }

    const ink = crtInk(theme, settings.tintMode);
    if (ink !== this.ink) {
      this.ink = ink;
      gl.uniform3f(this.uInk, ink[0], ink[1], ink[2]);
    }
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    if (w !== last[1] || h !== last[2]) gl.uniform2f(this.uRes, last[1] = w, last[2] = h);
    const scan = settings.enabled ? settings.scanlines / 100 : 0;
    const pitch = settings.pitch * (window.devicePixelRatio || 1);
    const grain = reduced ? 0 : settings.grain / 100;
    const vig = settings.enabled ? settings.vignette / 100 : 0;
    const tint = settings.tint / 100;
    if (last[3] !== scan) gl.uniform1f(this.uScan, last[3] = scan);
    if (last[4] !== pitch) gl.uniform1f(this.uPitch, last[4] = pitch);
    if (last[5] !== grain) gl.uniform1f(this.uGrain, last[5] = grain);
    if (last[6] !== vig) gl.uniform1f(this.uVig, last[6] = vig);
    if (last[7] !== tint) gl.uniform1f(this.uTint, last[7] = tint);
    if (last[8] !== this.grainSeed || glitchY >= 0) {
      gl.uniform3f(this.uMotion, this.grainSeed, glitchY, glitchAmp);
      last[8] = glitchY >= 0 ? NaN : this.grainSeed;
    }
    // Composite onto the freshly rendered grid, never onto the CRT texture
    // inside the apartment or the browser's previous frame.
    this.state.enable(gl.BLEND);
    this.state.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.state.bindVertexArray(this.vao);
    this.state.drawArrays(gl.TRIANGLES, 0, 3);
    this.state.bindVertexArray(null);
    this.state.disable(gl.BLEND);
  }

  dispose(): void {
    const gl = this.gl;
    if (gl) {
      if (this.prog) gl.deleteProgram(this.prog);
      if (this.vao) gl.deleteVertexArray(this.vao);
      if (this.controls) gl.deleteTexture(this.controls.texture);
    }
    this.gl = null;
    this.prog = null;
    this.vao = null;
    this.controls = undefined;
  }
}
