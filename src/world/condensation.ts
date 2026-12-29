import { glState } from '../render/glState';
import { clamp } from './space';

// The warm side of the glass, in world coordinates. Rain is on the other
// side. Each texel keeps exposed glass, displaced water and condensed
// breath. The last channel holds a small, time-coded copy of a gesture.
export const paneWidth = 2048, paneHeight = 512, signatureSize = 96;
const density = paneWidth / 8;
const tile = 32, columns = paneWidth / tile;
const index = (x: number, y: number) => (y * paneWidth + x) * 4;
const across = (x: number) => (4 + x) * density;
const high = (y: number) => (y - .64) * density;
const quant = (t: number) => Math.round(255 * clamp(t));
const fieldBytes = paneWidth * paneHeight * 4;
export interface TracePoint { x: number; y: number; t: number }

export class Condensation {
  data?: Uint8Array;
  private updated = new Set<number>();
  private since = -1;
  private minX = paneWidth;
  private minY = paneHeight;
  private maxX = 0;
  private maxY = 0;
  private symbolChanged = false;
  get active() { return this.updated.size > 0; }
  get dirty() { return this.maxX > this.minX || this.symbolChanged; }

  // Sample before depositing the new wake. A second pass over a clean
  // track has less liquid between the finger and the glass.
  exposed(x: number, y: number) {
    if (!this.data) return 0;
    const u = Math.floor(across(x)), v = Math.floor(high(y));
    if (u < 0 || u >= paneWidth || v < 0 || v >= paneHeight) return 0;
    return this.data[index(u, v)]! / 255;
  }

  reset() {
    this.since = -1;
    this.updated.clear();
    this.data = undefined;
    this.uploaded();
  }
  private include(x0: number, y0: number, x1: number, y1: number) {
    this.minX = Math.min(this.minX, x0);
    this.minY = Math.min(this.minY, y0);
    this.maxX = Math.max(this.maxX, x1);
    this.maxY = Math.max(this.maxY, y1);
  }
  private changed(x0: number, y0: number, x1: number, y1: number) {
    this.include(x0, y0, x1, y1);
    for (let y = y0 >> 5; y < (y1 + tile - 1) >> 5; y++)
      for (let x = x0 >> 5; x < (x1 + tile - 1) >> 5; x++)
        this.updated.add(y * columns + x);
  }

  // Integrate evaporation and re-fogging at 8 Hz and only on touched
  // tiles. Keep the fractional remainder after a missed or slow frame.
  advance(now: number) {
    if (this.since < 0 || !this.active || now < this.since) {
      this.since = now;
      return;
    }
    const ticks = Math.floor((now - this.since) * 8 + .00001);
    if (!ticks || !this.data) return;
    this.since += ticks / 8;
    const data = this.data;
    for (const id of this.updated) {
      const x0 = id % columns * tile, y0 = Math.floor(id / columns) * tile;
      let alive = 0;
      for (let y = y0; y < y0 + tile; y++) {
        const row = index(x0, y), end = row + tile * 4;
        for (let i = row; i < end; i += 4) {
          const clear = Math.max(0, data[i]! - ticks);
          const lip = Math.max(0, data[i + 1]! - 4 * ticks);
          const vapor = Math.max(0, data[i + 2]! - 3 * ticks);
          data[i] = clear;
          data[i + 1] = lip;
          data[i + 2] = vapor;
          alive |= clear | lip | vapor;
        }
      }
      if (!alive) this.updated.delete(id);
      this.include(x0, y0, x0 + tile, y0 + tile);
    }
  }

  fog(x: number, y: number, rx: number, ry: number, strength: number) {
    if (strength < .009) return;
    const cx = across(x), cy = high(y), a = rx * density, b = ry * density;
    const x0 = Math.max(0, Math.floor(cx - a)), x1 = Math.min(paneWidth, Math.ceil(cx + a));
    const y0 = Math.max(0, Math.floor(cy - b)), y1 = Math.min(paneHeight, Math.ceil(cy + b));
    if (x1 <= x0 || y1 <= y0) return;
    const data = this.data ??= new Uint8Array(fieldBytes);
    for (let py = y0; py < y1; py++) {
      const v = (py + .5 - cy) / b;
      let i = index(x0, py);
      for (let px = x0; px < x1; px++, i += 4) {
        const u = (px + .5 - cx) / a + .1 * v * v;
        const q = Math.max(0, 1 - u * u - v * v);
        const amount = strength * q * q * (2.35 - 1.35 * q);
        data[i + 2] = Math.max(data[i + 2]!, quant(amount));
      }
    }
    this.changed(x0, y0, x1, y1);
  }

  // The skin sweeps a capsule, including between widely spaced input
  // samples. Deposit a small meniscus immediately outside the contact
  // patch. A subsequent pass can pick that water up again.
  drag(x: number, y: number, endX: number, endY: number, radius: number, pressure = 1) {
    const ax = across(x), ay = high(y), bx = across(endX), by = high(endY);
    const dx = bx - ax, dy = by - ay, inv = 1 / Math.max(.0001, dx * dx + dy * dy);
    const r = radius * density, pad = r + 2;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - pad));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - pad));
    const x1 = Math.min(paneWidth, Math.ceil(Math.max(ax, bx) + pad));
    const y1 = Math.min(paneHeight, Math.ceil(Math.max(ay, by) + pad));
    if (x1 <= x0 || y1 <= y0) return;
    const data = this.data ??= new Uint8Array(fieldBytes);
    for (let py = y0; py < y1; py++) {
      let i = index(x0, py);
      const v = py + .5 - ay;
      for (let px = x0; px < x1; px++, i += 4) {
        const u = px + .5 - ax, t = clamp((u * dx + v * dy) * inv);
        const a = u - t * dx, b = v - t * dy;
        const edge = Math.sqrt(a * a + b * b) - r;
        if (edge > 1.72) continue;
        const clear = clamp(.5 - edge * .8);
        const dry = data[i]! / 255;
        const water = (.34 + data[i + 2]! / 388) * (1 - dry);
        const ridge = clamp(1 - Math.abs(edge - .41) / 1.29) * water * pressure;
        data[i + 1] = Math.max(Math.round(data[i + 1]! * (1 - clear)), quant(ridge));
        data[i] = Math.max(data[i]!, quant(clear * pressure));
      }
    }
    this.changed(x0, y0, x1, y1);
  }

  // Fit the unmodified path into one square without stretching it. Store
  // first contact time, so intersections keep the earlier line lit.
  remember(points: readonly TracePoint[]) {
    if (points.length < 2) return false;
    let l = Infinity, b = Infinity, r = -Infinity, t = -Infinity;
    for (const p of points) {
      l = Math.min(l, p.x); b = Math.min(b, p.y);
      r = Math.max(r, p.x); t = Math.max(t, p.y);
    }
    const size = Math.max(r - l, t - b);
    if (size < .066) return false;
    const data = this.data ??= new Uint8Array(fieldBytes);
    const n = signatureSize;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[index(x, y) + 3] = 0;
    const k = (n - 11) / size, cx = (l + r) * .5, cy = (b + t) * .5;
    const span = Math.max(.01, points.at(-1)!.t - points[0]!.t);
    for (let j = 1; j < points.length; j++) {
      const p = points[j - 1]!, q = points[j]!;
      const dx = q.x - p.x, dy = q.y - p.y;
      const steps = Math.max(1, Math.ceil(k * Math.hypot(dx, dy)));
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const x = Math.round((p.x + f * dx - cx) * k + n / 2);
        const y = Math.round((p.y + f * dy - cy) * k + n / 2);
        const at = (p.t - points[0]!.t + (q.t - p.t) * f) / span;
        const value = 1 + Math.round(254 * at);
        for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
          if (v * v + u * u > 9) continue;
          const id = index(x + u, y + v) + 3;
          if (!data[id]) data[id] = value;
        }
      }
    }
    this.symbolChanged = true;
    return true;
  }

  private uploaded() {
    this.minX = paneWidth;
    this.minY = paneHeight;
    this.maxX = this.maxY = 0;
    this.symbolChanged = false;
  }
  upload(g: WebGL2RenderingContext, all: boolean) {
    if (!this.data) return;
    const send = (x: number, y: number, w: number, h: number) =>
      g.texSubImage2D(g.TEXTURE_2D, 0, x, y, w, h, g.RGBA, g.UNSIGNED_BYTE, this.data!, index(x, y));
    g.pixelStorei(g.UNPACK_ROW_LENGTH, paneWidth);
    if (all) send(0, 0, paneWidth, paneHeight);
    else {
      if (this.maxX > this.minX) send(this.minX, this.minY, this.maxX - this.minX, this.maxY - this.minY);
      if (this.symbolChanged) send(0, 0, signatureSize, signatureSize);
    }
    g.pixelStorei(g.UNPACK_ROW_LENGTH, 0);
    this.uploaded();
  }
}

// Share unit 8 with the opaque pass's 3D light field. Neither glass nor
// the city samples that volume. Only allocate the 2D layer on first use.
export class PaneTexture {
  private tex?: WebGLTexture;
  private from?: Uint8Array;
  constructor(private gl: WebGL2RenderingContext) {}
  bind(field: Condensation, fallback: WebGLTexture) {
    const g = this.gl, state = glState(g);
    if (!field.data) return state.sample(8, fallback);
    if (!this.tex) {
      this.tex = g.createTexture()!;
      state.activeTexture(g.TEXTURE8);
      state.bindTexture(g.TEXTURE_2D, this.tex);
      g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, paneWidth, paneHeight);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    }
    state.sample(8, this.tex);
    if (field.dirty || this.from !== field.data) {
      state.activeTexture(g.TEXTURE8);
      field.upload(g, this.from !== field.data);
      this.from = field.data;
    }
  }
  dispose() {
    this.gl.deleteTexture(this.tex ?? null);
    this.from = undefined;
  }
}
