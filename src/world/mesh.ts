import { labelSlots, legendUV } from './printShop';
import { fieldNotes } from './housewares';
import { deskInk } from './deskInk';
import { nightMap } from './nightMap';
import { nightline } from './print';
import { type Vec, add, sub, cross, dot, scale, unit, lerp } from './space';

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
  Fur,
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
  CatBody,
  CatTail,
  CatPaw,
  CatHead,
  CatEar,
  CatEye,
  CatFace,
  Drive,
  Link,
  Braid,
  Grate,
  Platform = 90,
  Collector = 91,
  MetalSpark = 92,
  Courier = 93,
  Traveller = 94,
  Headlamp = 95,
  Exchange = 96,
  Coat = 103,
  GateCarrier = 104,
  InstantCamera = 105,
  CameraStrap = 106,
  TapHot = 107,
  TapCold = 108,
  Basin = 109,
  InstantPrint = 110,
  WindowHand = 111,
  WindowCuff = 112,
  PhotoWall = 113,
  CameraGrip = 114,
  PrintGrip = 115,
  CameraCuff = 116,
  PrintCuff = 117,
  TrouserLeft = 118,
  TrouserRight = 119,
  Pullover = 120,
  Spill = 121,
  Splash = 122,
  RestHand = 123,
  RestCuff = 124,
  Objective = 125,
  ProjectorSwitch = 126,
  ProjectorBarrel = 127,
  Outline = 128,
  ShadowL = 129,
  ShadowR = 130,
  ShadowBody = 131,
  FanSwitch = 132,
  FanRibbon = 133,
  FanPrint = 134,
  FanDust = 135,
}
export const stride = 13;
const unitUV = [0, 0, 1, 1];
// CPU and GPU agree on these dimensions for every quality tier.
export const voxels = { x: 164, y: 72, z: 124, density: 20 } as const;
export const probeSpacing = 4;
export const probes = { x: voxels.x / probeSpacing, y: voxels.y / probeSpacing, z: voxels.z / probeSpacing };
// Each channel is one horizontal receiver. Project the underside of the
// actual geometry, including narrow feet and wires, onto the four planes.
export const receivers = [
  { y: 0.8, x: -1.2, z: -0.5, width: 2.66, depth: 1.03 },
  { y: 0.939, x: -4.01, z: -0.85, width: 0.81, depth: 2.08 },
  { y: 0.57, x: -4.1, z: -3.1, width: 8.2, depth: 0.5 },
  { y: 0, x: -4.1, z: -3.1, width: 8.2, depth: 6.2 },
] as const;

export const tileSize = 256;
export const enum Tile { Contact = 5, Glass, Leaf, Rooms, Beads, Mould, Weather, Galley, Lantern, Patina }
export const layers = Tile.Patina + 1;
const tau = Math.PI * 2;
export class Mesh {
  private storage: Float64Array;
  private used = 0;
  // Optional conservative bound on *all* cameras viewing a group of
  // static boxes. Only planar, unrotated faces can be omitted this way.
  boxViews?: { radius: readonly [number, number, number]; fixed: ReadonlySet<Fx> };
  // Rigid attachments use the first UV channel as their joint index.
  joint?: number;
  get length() {
    return this.closed.length * 4 * stride;
  }
  get data() {
    if (this.stream) throw Error('Streamed mesh has no contiguous vertex data');
    return this.storage.subarray(0, this.used);
  }
  // One flag per quad during build only. Open profiles, fabric, decals,
  // moving slats and leaves are never assumed to have a sealed back.
  readonly closed: boolean[] = [];
  private solid = false;
  offset: Vec = [0, 0, 0];
  private _angle = 0;
  private cos = 1;
  private sin = 0;
  get angle() { return this._angle; }
  set angle(a: number) {
    this._angle = a;
    this.cos = Math.cos(a);
    this.sin = Math.sin(a);
  }
  fx = Fx.None;
  constructor(readonly atlas: Atlas, quads = 256, private readonly stream?: (data: Float64Array) => void) {
    this.storage = new Float64Array(Math.max(1, quads) * 4 * stride);
  }
  // Deliver only complete quads. The callback consumes its view before
  // returning, so the same storage can hold the next chunk.
  flush(write = this.stream) {
    if (!write || !this.used) return;
    write(this.storage.subarray(0, this.used));
    this.used = 0;
  }
  at(p: Vec, a = 0) {
    this.offset = p;
    this.angle = a;
  }
  private vertex(p: Vec, n: Vec, u: number, v: number, c: number, m: M, f: number) {
    const ox = this.offset[0], oy = this.offset[1], oz = this.offset[2];
    const ca = this.cos, sa = this.sin;
    const px = p[0], py = p[1], pz = p[2];
    const nx = n[0], ny = n[1], nz = n[2];
    const d = this.storage;
    let j = this.used;
    d[j++] = ox + px * ca - pz * sa;
    d[j++] = oy + py;
    d[j++] = oz + px * sa + pz * ca;
    d[j++] = nx * ca - nz * sa;
    d[j++] = ny;
    d[j++] = nx * sa + nz * ca;
    d[j++] = this.joint ?? u;
    d[j++] = v;
    d[j++] = (c >> 16) / 255;
    d[j++] = ((c >> 8) & 255) / 255;
    d[j++] = (c & 255) / 255;
    d[j++] = m;
    d[j++] = f;
    this.used = j;
  }
  quad(
    a: Vec,
    b: Vec,
    c: Vec,
    d: Vec,
    color: number,
    m = M.Plaster,
    f = this.fx,
    uv = unitUV,
    normals?: Vec[],
    colors?: readonly [number, number, number, number],
  ) {
    if (this.used === this.storage.length) {
      if (this.stream) this.flush();
      else {
        const larger = new Float64Array(this.used * 2);
        larger.set(this.storage);
        this.storage = larger;
      }
    }
    this.closed.push(this.solid && f !== Fx.Blind && f !== Fx.SideBlind && m !== M.Leaf && m !== M.Sky);
    let n0: Vec, n1: Vec, n2: Vec, n3: Vec;
    if (normals) {
      n0 = normals[0]!; n1 = normals[1]!; n2 = normals[2]!; n3 = normals[3]!;
    } else {
      const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
      const dax = d[0] - a[0], day = d[1] - a[1], daz = d[2] - a[2];
      const cx = bay * daz - baz * day;
      const cy = baz * dax - bax * daz;
      const cz = bax * day - bay * dax;
      const l = Math.hypot(cx, cy, cz) || 1;
      n0 = n1 = n2 = n3 = [cx / l, cy / l, cz / l];
    }
    // Let coatings fade across the surface without adding more geometry.
    let c0 = color, c1 = color, c2 = color, c3 = color;
    if (colors) {
      c0 = colors[0]; c1 = colors[1]; c2 = colors[2]; c3 = colors[3];
    }
    // Unwrapped surfaces can supply an independent UV per corner.
    if (uv.length === 8) {
      this.vertex(a, n0, uv[0]!, uv[1]!, c0, m, f);
      this.vertex(b, n1, uv[2]!, uv[3]!, c1, m, f);
      this.vertex(c, n2, uv[4]!, uv[5]!, c2, m, f);
      this.vertex(d, n3, uv[6]!, uv[7]!, c3, m, f);
      return;
    }
    const u0 = uv[0]!, v0 = uv[1]!, u1 = uv[2]!, v1 = uv[3]!;
    this.vertex(a, n0, u0, v0, c0, m, f);
    this.vertex(b, n1, u1, v0, c1, m, f);
    this.vertex(c, n2, u1, v1, c2, m, f);
    this.vertex(d, n3, u0, v1, c3, m, f);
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
    const hx = w * 0.5, hy = h * 0.5, hz = d * 0.5;
    r = Math.min(r, w * 0.49, h * 0.49, d * 0.49);
    if (!r) {
      // Fast path for unrounded boxes (no bevel subdivision or per-corner closures).
      const x0 = x - hx, x1 = x + hx, y0 = y - hy, y1 = y + hy, z0 = z - hz, z1 = z + hz;
      const nx: Vec = [-1, 0, 0], px: Vec = [1, 0, 0], ny: Vec = [0, -1, 0], py: Vec = [0, 1, 0], nz: Vec = [0, 0, -1], pz: Vec = [0, 0, 1];
      const eyes = this._angle === 0 && this.boxViews?.fixed.has(f) ? this.boxViews.radius : undefined;
      if (!eyes || this.offset[0] + x0 >= -eyes[0])
        this.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], c, m, f, undefined, [nx, nx, nx, nx]);
      if (!eyes || this.offset[0] + x1 <= eyes[0])
        this.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], c, m, f, undefined, [px, px, px, px]);
      if (!eyes || this.offset[1] + y0 >= -eyes[1])
        this.quad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], c, m, f, undefined, [ny, ny, ny, ny]);
      if (!eyes || this.offset[1] + y1 <= eyes[1])
        this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], c, m, f, undefined, [py, py, py, py]);
      if (!eyes || this.offset[2] + z0 >= -eyes[2])
        this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c, m, f, undefined, [nz, nz, nz, nz]);
      if (!eyes || this.offset[2] + z1 <= eyes[2])
        this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, m, f, undefined, [pz, pz, pz, pz]);
      this.solid = false;
      return;
    }
    const half: Vec = [hx, hy, hz];
    for (const i of [0, 1, 2] as const) {
      const j = (i + 1) % 3, k = (i + 2) % 3;
      const hj = half[j]!, hk = half[k]!;
      const U = [-hj, r - hj, hj - r, hj];
      const V = [-hk, r - hk, hk - r, hk];
      const lim0 = hx - r, lim1 = hy - r, lim2 = hz - r;
      for (const s of [-1, 1]) {
        const ai = s * half[i]!;
        const point = (u: number, v: number) => {
          let a0 = 0, a1 = 0, a2 = 0;
          if (i === 0) { a0 = ai; a1 = u * s; a2 = v; }
          else if (i === 1) { a1 = ai; a2 = u * s; a0 = v; }
          else { a2 = ai; a0 = u * s; a1 = v; }
          const b0 = a0 < -lim0 ? -lim0 : a0 > lim0 ? lim0 : a0;
          const b1 = a1 < -lim1 ? -lim1 : a1 > lim1 ? lim1 : a1;
          const b2 = a2 < -lim2 ? -lim2 : a2 > lim2 ? lim2 : a2;
          const d0 = a0 - b0, d1 = a1 - b1, d2 = a2 - b2;
          const len = Math.hypot(d0, d1, d2) || 1;
          const n0 = d0 / len, n1 = d1 / len, n2 = d2 / len;
          return { p: [x + b0 + n0 * r, y + b1 + n1 * r, z + b2 + n2 * r] as Vec, n: [n0, n1, n2] as Vec };
        };
        for (let u = 1; u < 4; u++)
          for (let v = 1; v < 4; v++) {
            const l = U[u - 1]!, t = V[v - 1]!, right = U[u]!, bottom = V[v]!;
            const a = point(l, t), b = point(right, t), e = point(right, bottom), g = point(l, bottom);
            this.quad(a.p, b.p, e.p, g.p, c, m, f, undefined, [a.n, b.n, e.n, g.n]);
          }
      }
    }
    this.solid = false;
  }
  // Revolve a profile along an arbitrary axis. Consecutive radii form rims, flanges and rolled edges.
  lathe(a: Vec, b: Vec, profile: [number, number][], c: number, m = M.Steel, N = 16, f = this.fx) {
    let sealed = profile.length >= 3 && profile[0]![1] === 0 && profile[profile.length - 1]![1] === 0;
    if (sealed) {
      for (let j = 1; j < profile.length; j++) {
        if (profile[j]![0] < profile[j - 1]![0]) { sealed = false; break; }
      }
    }
    this.solid = sealed;
    const axis = unit(sub(b, a)),
      u = unit(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      v = cross(axis, u);
    const radial = Array.from({ length: N }, (_, i) =>
      add(scale(u, Math.cos((i * tau) / N)), scale(v, Math.sin((i * tau) / N))),
    );
    const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    // Smooth only shallow turns in the generating curve. A hard crease
    // remains at the cap, flange or lip. Work in the axial plane so the
    // normals match on both sides of a ring, including the wrap seam.
    const slopes = profile.slice(1).map(([s, y], i) => {
      const [t, x] = profile[i]!;
      return unit([(s - t) * length, x - y, 0]);
    });
    function bend(i: number, next: number) {
      const sa = slopes[i]!,
        sb = slopes[next];
      return sb && dot(sa, sb) > 0.76 ? unit(add(sa, sb)) : sa;
    }
    const ends = slopes.map((_, i) => [bend(i, i - 1), bend(i, i + 1)] as const);
    const normal = (d: Vec, s: Vec) => add(scale(d, s[0]), scale(axis, s[1]));
    for (let i = 0; i < N; i++) {
      const l = radial[i]!,
        r = radial[(i + 1) % N]!;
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
    this.solid = false;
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
    this.solid = true;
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
    this.solid = false;
  }
  curve(a: Vec, b: Vec, c: Vec, r: number, color: number, m = M.Steel, n = 12) {
    const pts: Vec[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push(lerp(lerp(a, b, t), lerp(b, c, t), t));
    }
    // A distant cable needs fewer radial slices. The Bezier stays inside
    // its control hull. Bound r * (1 - cos(pi/sides)) at a 7,000 pixel
    // focal length, just above the 105 mm finder at 2160p.
    let sides = this.fx === Fx.Lead ? 8 : r >= 0.009 ? 12 : 6;
    if (sides === 12 && this._angle === 0 && this.boxViews?.fixed.has(this.fx)) {
      const eyes = this.boxViews.radius, o = this.offset;
      const separation = (i: 0 | 1 | 2) => Math.max(0,
        Math.min(a[i], b[i], c[i]) + o[i] - eyes[i],
        -Math.max(a[i], b[i], c[i]) - o[i] - eyes[i]);
      const distance = Math.hypot(separation(0), separation(1), separation(2)) / r;
      sides = distance > 960 ? 6 : distance > 550 ? 8 : distance > 360 ? 10 : 12;
    }
    this.wire(pts, r, color, m, sides);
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
    if (id === '@FIELDNOTES' || deskInk(ctx, id)) {
      if (id === '@FIELDNOTES') fieldNotes(ctx);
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
