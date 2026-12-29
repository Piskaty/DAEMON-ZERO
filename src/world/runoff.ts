import { random } from './space';
import { dropSpread, focusedDrop } from './paneOptics';

// Unwrap both windows into one 10 m strip. No per-frame particle objects.
// Each moving bead stores position, radius, downward speed, crosswind and
// remaining adhesion. A ring of tapered segments records wet tracks.
const capacity = 896,
  trails = 4096,
  step = 1 / 60,
  buckets = 300;
export const floatsPerDrop = 6;
export const dropCapacity = floatsPerDrop * (capacity + trails);
export class Runoff {
  instances = new Float32Array(dropCapacity);
  private beads = new Float32Array(capacity * 6);
  private traces = new Float32Array(trails * 6);
  private head = new Int16Array(buckets);
  private next = new Int16Array(capacity);
  private count = 0;
  private tail = 0;
  private last = 0;
  private fraction = 0;
  private spawn = 0;
  private rng = random(0);
  private seed: number | undefined;
  visible = 0;

  private add(large: boolean) {
    if (this.count >= capacity) return;
    const r = this.rng,
      b = this.beads,
      i = this.count++ * 6;
    b[i] = 10 * r();
    b[i + 1] = large && r() < 0.32 ? 2.45 : 2.5 * r();
    b[i + 2] = large ? 0.0069 + r() * 0.0047 : 0.0033 + r() * 0.0029;
    b[i + 3] = 0;
    b[i + 4] = (r() - 0.5) * 0.084;
    b[i + 5] = large ? r() * 0.54 : 0.45 + r() * 5.4;
  }
  private tick(rain: number, wind: number) {
    const b = this.beads,
      t = this.traces,
      random = this.rng;
    this.spawn += (18 + rain * 183) * step;
    while (this.spawn >= 1) {
      this.add(random() < 0.18 + 0.28 * rain);
      this.spawn--;
    }
    this.head.fill(-1);
    // Bin by horizontal position. Only test collisions against adjacent
    // columns, even during heavy rain. Merged beads conserve volume.
    for (let i = 0; i < this.count; i++) {
      const k = i * 6;
      let x = b[k]!,
        y = b[k + 1]!,
        r = b[k + 2]!,
        speed = b[k + 3]!,
        lean = b[k + 4]!,
        hold = b[k + 5]!;
      if (r <= 0) continue;
      hold -= step;
      if (hold <= 0) {
        if (r < 0.0057 && speed === 0) r -= 0.000049;
        else {
          speed = Math.min(0.91, speed + step * (0.5 + 208 * (r - 0.004) - speed * 1.35));
          // Small beads pin readily while larger rivulets bend with the gust.
          lean = lean * 0.96 + wind * (.004 + r * .64) + (random() - 0.5) * 0.014;
          const dy = speed * step,
            dx = dy * lean;
          if (speed > 0.055) {
            const pos = this.tail * 6;
            this.tail = (this.tail + 1) % trails;
            t[pos] = x + 0.5 * dx;
            t[pos + 1] = y - 0.5 * dy;
            t[pos + 2] = r * (0.41 + 0.24 * random());
            t[pos + 3] = dy * 0.77 + 0.004;
            t[pos + 4] = lean;
            t[pos + 5] = 0.47 + 0.53 * random();
          }
          x += dx;
          y -= dy;
          r -= dy * 0.00248;
          // Contact-line pinning. Interrupted streams resume at different
          // times or after collecting a neighbour.
          if (random() < dy * 1.92 || r < 0.0044) {
            speed = 0;
            hold = 0.17 + random() * 1.14;
          }
        }
      }
      if (y < 0 || x < 0 || x >= 10 || r < 0.0019) {
        b[k + 2] = 0;
        continue;
      }
      const col = Math.floor((x * buckets) / 10);
      for (let j = Math.max(0, col - 1); j <= Math.min(buckets - 1, col + 1); j++) {
        for (let q = this.head[j]!; q >= 0; q = this.next[q]!) {
          const l = q * 6,
            other = b[l + 2]!;
          const dx = b[l]! - x,
            dy = b[l + 1]! - y;
          const sumR = r + other;
          if (!other || dx * dx + dy * dy > sumR * sumR) continue;
          const r3 = r * r * r, o3 = other * other * other;
          const mass = r3 + o3;
          x += (dx * o3) / mass;
          y += (dy * o3) / mass;
          r = Math.min(0.014, Math.cbrt(mass));
          speed = Math.max(speed, b[l + 3]!);
          hold = 0;
          b[l + 2] = 0;
        }
      }
      this.next[i] = this.head[col]!;
      this.head[col] = i;
      b[k] = x;
      b[k + 1] = y;
      b[k + 2] = r;
      b[k + 3] = speed;
      b[k + 4] = lean;
      b[k + 5] = hold;
    }
    let alive = 0;
    for (let i = 0; i < this.count; i++) {
      const j = i * 6;
      if (!b[j + 2]) continue;
      if (i !== alive) b.copyWithin(alive * 6, j, j + 6);
      alive++;
    }
    this.count = alive;
    for (let i = 5; i < t.length; i += 6) if (t[i]! > 0) t[i]! -= 0.0074;
  }

  update(seed: number, time: number, rain: number, wind: number) {
    if (seed !== this.seed || time < this.last) {
      this.seed = seed;
      this.rng = random(seed ^ 0x4b);
      this.count = this.tail = this.fraction = this.spawn = 0;
      this.traces.fill(0);
      for (let i = 0; i < rain * 530; i++) this.add(this.rng() < 0.24);
      this.last = time;
      for (let i = 0; i < 74; i++) this.tick(rain, wind);
    } else {
      // Do not catch up minutes of rain after a visit to the terminal.
      this.fraction += Math.min(0.1, time - this.last);
      this.last = time;
      if (this.fraction + 1e-8 < step) return false;
      while (this.fraction + 1e-8 >= step) {
        this.tick(rain, wind);
        this.fraction -= step;
      }
    }
    const p = this.instances,
      b = this.beads,
      t = this.traces;
    let j = 0;
    for (let i = 0; i < this.count * 6; i += 6) {
      const r = b[i + 2]!,
        speed = b[i + 3]!;
      p[j++] = b[i]!;
      p[j++] = b[i + 1]!;
      p[j++] = r;
      p[j++] = r * (1.12 + speed * 2.7);
      p[j++] = b[i + 4]!;
      p[j++] = Math.min(1, r * 124);
    }
    for (let i = 0; i < t.length; i += 6) {
      if (t[i + 5]! <= 0) continue;
      p[j++] = t[i]!;
      p[j++] = t[i + 1]!;
      p[j++] = t[i + 2]!;
      p[j++] = t[i + 3]!;
      p[j++] = t[i + 4]!;
      p[j++] = -t[i + 5]!;
    }
    this.visible = j / floatsPerDrop;
    return true;
  }
}

export const runoffVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 body;
layout(location=1) in vec2 state;
out vec2 q;
flat out float amount;
void main(){
 // Keep RGB at the original scale. The extra margin only holds the
 // light concentrated around the drop, encoded in the free alpha.
 q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*${dropSpread};
 amount=state.y;
 vec2 p=q*body.zw;
 p.x-=state.x*p.y;
 gl_Position=vec4((body.xy+p)*vec2(.2,.8)-1.,0.,1.);
}`;
export const runoffFragment = `#version 300 es
precision highp float;
in vec2 q;
flat in float amount;
out vec4 water;
${focusedDrop}
void main(){
 vec2 d=q;
 d.x*=1.24+.24*d.y;
 float cap=max(0.,1.-dot(d,d));
 float wake=max(-amount,0.)*cap;
 float bead=max(amount,0.)*sqrt(cap);
 water=vec4(bead+wake*.26,wake,bead*cap,concentration(q,amount));
}`;
