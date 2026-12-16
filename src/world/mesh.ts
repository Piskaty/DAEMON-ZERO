import { labelSlots, legendUV } from './printShop';
import { fieldNotes } from './housewares';
import { nightMap } from './nightMap';
import { nightline } from './print';
import { type Vec, add, sub, cross, dot, scale, unit, rotate, lerp, clamp } from './space';

export const enum M {
  Plaster,
  Wood,
  Steel,
  Cloth,
  Enamel,
  Light,
  Windows,
  Asphalt,
  Glass,
  Tube,
  Print,
  Sign,
  Graph,
  Floor,
  Leather,
  Halo,
  Steam,
  Water,
  Keys,
  Wall,
  Shadow,
  Leaf,
  Board,
  Skin,
  Sky,
  Shade,
  Motes,
  Cabin,
}
export const enum Fx {
  None,
  Chair,
  Train,
  Blind,
  Cup,
  Drawer,
  Cord,
  Plug,
  Bus,
  Shade,
  Fan,
  Blanket,
  Lever,
  Phone,
  Doors,
  Slip,
  Hand,
  East = 20,
  Home,
  Helion,
  Lease,
  Mercy,
  Vacant,
  Reply,
  Street,
  Wash,
  Late,
  Lamp,
  Amber,
  Computer,
  Signal,
  Clock,
  Beacon,
  Office,
  Twin,
  Lift,
  News,
  Backup,
  Door,
  Kitchen,
  Glow,
  Watch,
  SignB,
  Press,
  Strip,
  Panel,
  LeftDoor,
  Carafe,
  Pour,
  Cab,
  Pedestrian,
  Brew,
  Proxy,
  Photo,
  PourHand,
  Lead,
  Air,
  Bedside,
  String,
  Visitor,
  Sleeve,
  PourSleeve,
  SideBlind,
  ChairBase,
  Headphones,
  Cafe,
  Vine,
  Opal,
}
export const stride = 13;
// CPU and GPU agree on these dimensions for every quality tier.
export const voxels = { x: 164, y: 72, z: 124, density: 20 } as const;
export const probeSpacing = 4;
export const probes = { x: voxels.x / probeSpacing, y: voxels.y / probeSpacing, z: voxels.z / probeSpacing };
export const tileSize = 256;
export const layers = 5;
const tau = Math.PI * 2;
export class Mesh {
  data: number[] = [];
  // One flag per quad during build only. Open profiles, fabric, decals,
  // moving slats and leaves are never assumed to have a sealed back.
  readonly closed: boolean[] = [];
  private solid = false;
  offset: Vec = [0, 0, 0];
  angle = 0;
  fx = Fx.None;
  constructor(readonly atlas: Atlas) {}
  at(p: Vec, a = 0) {
    this.offset = p;
    this.angle = a;
  }
  private vertex(p: Vec, n: Vec, u: number, v: number, c: number, m: M, f: number) {
    this.data.push(
      ...add(this.offset, rotate(p, this.angle)),
      ...rotate(n, this.angle),
      u,
      v,
      (c >> 16) / 255,
      ((c >> 8) & 255) / 255,
      (c & 255) / 255,
      m,
      f,
    );
  }
  quad(
    a: Vec,
    b: Vec,
    c: Vec,
    d: Vec,
    color: number,
    m = M.Plaster,
    f = this.fx,
    uv = [0, 0, 1, 1],
    normals?: Vec[],
  ) {
    const n = unit(cross(sub(b, a), sub(d, a)));
    this.closed.push(this.solid && f !== Fx.Blind && f !== Fx.SideBlind && m !== M.Leaf && m !== M.Sky);
    const points = [a, b, c, d];
    // Store each corner once. The shared index pattern is built during scene preparation.
    for (let k = 0; k < 4; k++)
      this.vertex(
        points[k]!,
        normals?.[k] ?? n,
        uv[k === 1 || k === 2 ? 2 : 0]!,
        uv[k > 1 ? 3 : 1]!,
        color,
        m,
        f,
      );
  }
  // Each face starts in its lower left corner, as seen from outside.
  plate(
    p: Vec,
    w: number,
    h: number,
    c: number,
    m = M.Print,
    f = this.fx,
    uv?: number[],
    x: Vec = [1, 0, 0],
    y: Vec = [0, 1, 0],
  ) {
    const a = scale(x, w / 2),
      b = scale(y, h / 2);
    this.quad(sub(sub(p, a), b), sub(add(p, a), b), add(add(p, a), b), add(sub(p, a), b), c, m, f, uv);
  }
  label(p: Vec, w: number, h: number, id: string, c = 0xffffff, m = M.Print, f = this.fx, x?: Vec, y?: Vec) {
    this.plate(p, w, h, c, m, f, this.atlas.tile(id), x, y);
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    m = M.Plaster,
    r = 0,
    f = this.fx,
  ) {
    this.solid = w > 0 && h > 0 && d > 0;
    const half: Vec = [w / 2, h / 2, d / 2];
    r = Math.min(r, w * 0.49, h * 0.49, d * 0.49);
    for (const i of [0, 1, 2] as const)
      for (const s of [-1, 1]) {
        const j = (i + 1) % 3,
          k = (i + 2) % 3;
        const cuts = (v: number) => (r ? [-v, r - v, v - r, v] : [-v, v]);
        const U = cuts(half[j]!),
          V = cuts(half[k]!);
        const point = (u: number, v: number) => {
          const a: Vec = [0, 0, 0];
          a[i] = s * half[i];
          a[j] = u * s;
          a[k] = v;
          const b = a.map((e, t) => clamp(e, r - half[t]!, half[t]! - r)) as Vec;
          const n = unit(sub(a, b));
          if (!r) n[i] = s;
          return { p: add([x, y, z], add(b, scale(n, r))), n };
        };
        for (let u = 1; u < U.length; u++)
          for (let v = 1; v < V.length; v++) {
            const l = U[u - 1]!,
              t = V[v - 1]!,
              right = U[u]!,
              bottom = V[v]!;
            const a = point(l, t),
              b = point(right, t),
              e = point(right, bottom),
              g = point(l, bottom);
            this.quad(a.p, b.p, e.p, g.p, c, m, f, undefined, [a.n, b.n, e.n, g.n]);
          }
      }
    this.solid = false;
  }
  // Revolve a profile along an arbitrary axis. Consecutive radii form rims, flanges and rolled edges.
  lathe(a: Vec, b: Vec, profile: [number, number][], c: number, m = M.Steel, N = 16, f = this.fx) {
    const axis = unit(sub(b, a)),
      u = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      v = cross(axis, u);
    const radial = (i: number) => add(scale(u, Math.cos((i * tau) / N)), scale(v, Math.sin((i * tau) / N)));
    const length = Math.hypot(...sub(b, a));
    // Smooth only shallow turns in the generating curve. A hard crease
    // remains at the cap, flange or lip. Work in the axial plane so the
    // normals match on both sides of a ring, including the wrap seam.
    const slopes = profile.slice(1).map(([s, y], i) => {
      const [t, x] = profile[i]!;
      return unit([(s - t) * length, x - y, 0]);
    });
    function bend(i: number, next: number) {
      const a = slopes[i]!,
        b = slopes[next];
      return b && dot(a, b) > 0.76 ? unit(add(a, b)) : a;
    }
    const ends = slopes.map((_, i) => [bend(i, i - 1), bend(i, i + 1)] as const);
    const normal = (d: Vec, s: Vec) => add(scale(d, s[0]), scale(axis, s[1]));
    for (let i = 0; i < N; i++) {
      const l = radial(i),
        r = radial((i + 1) % N);
      for (let j = 1; j < profile.length; j++) {
        const [t, x] = profile[j - 1]!,
          [s, y] = profile[j]!,
          p = lerp(a, b, t),
          q = lerp(a, b, s);
        const [bottom, top] = ends[j - 1]!;
        this.quad(
          add(p, scale(l, x)),
          add(p, scale(r, x)),
          add(q, scale(r, y)),
          add(q, scale(l, y)),
          c,
          m,
          f,
          [i / N, t, (i + 1) / N, s],
          [normal(l, bottom), normal(r, bottom), normal(r, top), normal(l, top)],
        );
      }
    }
  }
  rod(a: Vec, b: Vec, r: number, c: number, m = M.Steel, n = 10, f = this.fx) {
    this.solid = true;
    // Tessellate each convex end from its rim. Revolving two zero-radius
    // rings used to allocate two extra quads per side, half degenerate.
    const axis = unit(sub(b, a));
    const u = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const v = cross(axis, u);
    const normal = Array.from({ length: n }, (_, i) =>
      add(scale(u, Math.cos((tau * i) / n)), scale(v, Math.sin((tau * i) / n))),
    );
    const lo = normal.map((p) => add(a, scale(p, r)));
    const hi = normal.map((p) => add(b, scale(p, r)));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.quad(
        lo[i]!,
        lo[j]!,
        hi[j]!,
        hi[i]!,
        c,
        m,
        f,
        [i / n, 0, (i + 1) / n, 1],
        [normal[i]!, normal[j]!, normal[j]!, normal[i]!],
      );
    }
    for (let i = 1; i < n - 1; i += 2) {
      const j = Math.min(i + 2, n - 1);
      this.quad(lo[0]!, lo[j]!, lo[i + 1]!, lo[i]!, c, m, f);
      this.quad(hi[0]!, hi[i]!, hi[i + 1]!, hi[j]!, c, m, f);
    }
    this.solid = false;
  }
  wire(points: Vec[], r: number, c: number, m = M.Steel, n = 7) {
    // Transport a ring along the centreline. Adjacent spans share the
    // entire rim and its normals, including where the wire bends sharply.
    const last = points.length - 1;
    if (last < 1) return;
    const ring = Array.from(
      { length: n },
      (_, j) => [Math.cos((tau * j) / n), Math.sin((tau * j) / n)] as const,
    );
    let axis = unit(sub(points[1]!, points[0]!));
    let u = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    let previous: Vec[] = [],
      normals: Vec[] = [];
    for (let i = 0; i <= last; i++) {
      const p = points[i]!;
      if (i) {
        const incoming = unit(sub(p, points[i - 1]!));
        const outgoing = i < last ? unit(sub(points[i + 1]!, p)) : incoming;
        const next = unit(add(incoming, outgoing));
        const half = unit(add(axis, next));
        u = unit(sub(u, scale(half, 2 * dot(u, half))));
        axis = next;
      }
      const v = cross(axis, u);
      const radial = ring.map(([x, y]) => add(scale(u, x), scale(v, y)));
      const rim = radial.map((d) => add(p, scale(d, r)));
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n;
        // The lead uses the same bend parameter at every point on a ring.
        if (i)
          this.quad(
            previous[j]!,
            previous[k]!,
            rim[k]!,
            rim[j]!,
            c,
            m,
            this.fx,
            [j / n, (i - 1) / last, (j + 1) / n, i / last],
            [normals[j]!, normals[k]!, radial[k]!, radial[j]!],
          );
        if (this.fx === Fx.Lead) continue; // Both ends terminate inside sockets.
        if (!i) this.quad(rim[k]!, rim[j]!, p, p, c, m);
        if (i === last) this.quad(rim[j]!, rim[k]!, p, p, c, m);
      }
      previous = rim;
      normals = radial;
    }
  }
  curve(a: Vec, b: Vec, c: Vec, r: number, color: number, m = M.Steel, n = 12) {
    const pts: Vec[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(lerp(lerp(a, b, t), lerp(b, c, t), t));
    }
    this.wire(pts, r, color, m, this.fx === Fx.Lead ? 8 : r >= 0.009 ? 12 : 6);
  }
  shadow(p: Vec, w: number, d: number) {
    this.plate(p, w, d, 0x000000, M.Shadow, this.fx, undefined, [1, 0, 0], [0, 0, -1]);
  }
}
export class Atlas {
  private target?: HTMLCanvasElement;
  get canvas() {
    if (!this.target) {
      this.target = document.createElement('canvas');
      this.target.width = this.target.height = 2048;
    }
    return this.target;
  }
  ids = new Map<string, number[]>();
  constructor(private paint = true) {}
  tile(id: string) {
    if (/^[A-Z]$/.test(id)) return legendUV(id);
    const prev = this.ids.get(id);
    if (prev) return prev;
    const i = this.ids.size;
    if (i >= labelSlots) throw new Error('Full decal atlas');
    if (id === '@NIGHTMAP') {
      const uv = [517 / 2048, 2043 / 2048, 1019 / 2048, 1797 / 2048];
      this.ids.set(id, uv);
      if (this.paint) nightMap(this.canvas.getContext('2d')!);
      return uv;
    }
    if (id.startsWith('@NIGHTLINE')) {
      const poster = [5 / 2048, 2043 / 2048, 507 / 2048, 1797 / 2048];
      this.ids.set(id, poster);
      if (this.paint) nightline(this.canvas.getContext('2d')!);
      return poster;
    }
    const x = (i % 8) * 256,
      y = Math.floor(i / 8) * 128;
    const uv = [(x + 5) / 2048, (y + 123) / 2048, (x + 251) / 2048, (y + 5) / 2048];
    this.ids.set(id, uv);
    if (!this.paint) return uv;
    const ctx = this.canvas.getContext('2d')!;
    ctx.save();
    ctx.translate(x + 4, y + 4);
    ctx.beginPath();
    ctx.rect(0, 0, 248, 120);
    ctx.clip();
    if (id === '@FIELDNOTES') {
      fieldNotes(ctx);
      ctx.restore();
      return uv;
    }
    const [title = '', sub = '', extra = ''] = id.split('|');
    const poster = id.startsWith('@');
    ctx.fillStyle = poster ? '#d9c9a2' : '#10181b';
    ctx.fillRect(0, 0, 248, 120);
    if (title === 'SERVICE SUSPENDED') {
      // A single line of 5 by 7 amber cells. Paint the gaps into the
      // atlas so its mip chain integrates them cleanly at a distance.
      const cells: Record<string, number[]> = {
        S: [14, 17, 16, 14, 1, 17, 14],
        E: [31, 16, 16, 30, 16, 16, 31],
        R: [30, 17, 17, 30, 20, 18, 17],
        V: [17, 17, 17, 17, 10, 10, 4],
        I: [14, 4, 4, 4, 4, 4, 14],
        C: [14, 17, 16, 16, 16, 17, 14],
        U: [17, 17, 17, 17, 17, 17, 14],
        P: [30, 17, 17, 30, 16, 16, 16],
        N: [17, 25, 25, 21, 19, 19, 17],
        D: [30, 17, 17, 17, 17, 17, 30],
      };
      ctx.fillStyle = '#fff';
      Array.from(title).forEach((letter, i) => {
        cells[letter]?.forEach((row, j) => {
          for (let k = 0; k < 5; k++)
            if (row & (16 >> k)) ctx.fillRect(13 + (i * 6 + k) * 2.2, 29 + j * 9, 2, 7.4);
        });
      });
      ctx.restore();
      return uv;
    }
    if (poster) {
      ctx.fillStyle = '#bd5033';
      ctx.beginPath();
      ctx.arc(168, 55, 49, 0, tau);
      ctx.fill();
      ctx.fillStyle = '#16313a';
      for (let i = 0; i < 13; i++) ctx.fillRect(10 + i * 18, 55 + Math.sin(i * 37) * 26, 14, 100);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(9, 8, 35, 3);
      ctx.fillRect(49, 8, 8, 3);
      if (extra) {
        ctx.font = 'bold 11px monospace';
        ctx.fillText(extra, 130, 16, 104);
      }
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = poster ? '#fff5cd' : 'white';
    ctx.font = '900 74px sans-serif';
    ctx.fillText(title.replace('@', ''), 124, sub ? 77 : 89, 228);
    if (sub) {
      ctx.font = 'bold 23px monospace';
      ctx.fillText(sub, 124, 109, 227);
    }
    ctx.restore();
    return uv;
  }
}
