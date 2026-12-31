import { FilmAlbum, frameGate, slots } from './filmAlbum';
import { offset } from './frameUniforms';
import type { Flat } from './state';
import { clamp, mix, range } from './space';

const lenses = [35, 60, 105] as const;
const subjects: Record<string, string> = {
  cat: 'ON THE SILL', terminal: 'DAEMON   /   4B', desk: 'NIGHT SHIFT',
  bed: 'THE OTHER SIDE', clock: 'LAST CALL', tape: 'LOOPBACK', radio: 'SHORTWAVE',
  board: 'THE THREAD', photo: 'THE ARCHIVE', door: 'THE LANDING',
  maker: 'LAST POT', window: 'METRO EAST', blinds: 'EAST LINE', rest: 'AFTER HOURS',
  service: '04   /   UNSCHEDULED', station: 'METRO EAST', train: 'EAST LINE   /   04',
  reply: '4B   /   RETURN SIGNAL',
  projector: 'THE LIGHT HOUSE',
  shadow: '4B   /   SHADOW PLAY',
  phone: 'ON HOLD', drawer: 'THE ARCHIVE', feed: 'LIVE FEED', lamp: 'WORK LIGHT',
};
export type CameraMode = 'away' | 'aim' | 'develop' | 'album';

export class Photography {
  readonly album = new FilmAlbum();
  mode: CameraMode = 'away';
  selected = 0;
  subject = '';
  filed = false;
  private returning = false;
  private lens = 0;
  private focal = Number(lenses[0]);
  private age = 0;
  private raise = 0;
  private settled = false;
  private request = false;
  private calm = false;
  private withdrawal = -1;
  failed = false;
  get active() { return this.mode !== 'away'; }
  get aiming() { return this.mode === 'aim' && this.raise === 1; }
  get composing() { return this.mode === 'aim'; }
  get gallery() { return this.mode === 'album'; }
  get shutter() { return this.request && this.aiming; }
  get winding() { return this.mode === 'develop' && this.age < 1.94; }
  get sending() { return this.withdrawal >= 0; }
  get image() { return this.mode === 'develop' || this.gallery ? this.album.frames[this.selected]?.image : undefined; }
  get mm() { return lenses[this.lens]!; }
  get sensitivity() { return this.composing ? Math.min(1, 38 / this.focal) : 1; }

  reset(s: Flat) {
    this.stow();
    void this.album.restore(s.album);
  }
  stow() {
    this.withdrawal = -1;
    this.mode = 'away';
    this.filed = false;
    this.raise = 0;
    this.age = 0;
    this.returning = this.request = this.failed = this.settled = false;
  }
  // Keep the original in hand while the projector picks up a copy.
  // Lower it into the album on the same beat as the gate latching.
  send() {
    if (this.calm || !this.image || this.winding) return this.stow();
    this.withdrawal = 0;
  }
  aim() {
    this.filed = false;
    this.settled = this.active;
    this.mode = 'aim';
    this.returning = false;
    this.age = 0;
    this.request = false;
    this.failed = false;
  }
  press() {
    if (this.mode !== 'aim' || this.album.loading) return false;
    this.request = true;
    return true;
  }
  lensStep(direction: number) {
    if (this.composing) this.lens = (lenses.length + this.lens + direction) % lenses.length;
  }
  inspect(index = this.album.count - 1) {
    if (!this.album.frames[index]) return;
    if (!this.gallery) this.returning = this.active;
    this.mode = 'album';
    this.selected = index;
    this.age = this.raise = 0;
    this.request = false;
  }
  page(direction: number) {
    if (this.album.count > 1)
      this.inspect((this.selected + this.album.count + direction) % this.album.count);
  }
  back() {
    if (this.gallery && this.returning) this.aim();
    else this.stow();
  }

  // Draw only the scene on the shutter frame. The camera never reads a
  // pixel from the desktop, the microphone or a DOM overlay.
  expose(source: HTMLCanvasElement, s: Flat, stamp: string, hit: string, chime?: string) {
    if (!this.shutter) return;
    this.request = false;
    try {
      this.album.expose(s, source, stamp, subjects[hit] ?? 'APARTMENT 4B', hit === 'service', hit === 'reply' ? chime : undefined);
      this.selected = this.album.count - 1;
      this.mode = 'develop';
      this.age = 0;
    } catch { this.failed = true; }
  }

  advance(dt: number, calm: boolean) {
    if (!this.active) return;
    if (this.sending && ((this.withdrawal += dt) >= .374 || calm)) return this.stow();
    this.calm = calm;
    this.age += dt;
    this.focal = mix(this.focal, this.mm, calm ? 1 : 1 - Math.exp(-dt * 22));
    if (Math.abs(this.focal - this.mm) < .02) this.focal = this.mm;
    if (this.composing) this.raise = calm ? 1 : range(this.age, .13, this.settled ? .37 : .51);
    else this.raise = calm ? 0 : 1 - range(this.age, .042, .421);
  }
  focalLength(regular: number, aspect: number) {
    if (!this.raise) return regular;
    // 36 mm equivalent on the long side. On very narrow screens keep
    // overscan within a natural vertical angle of view.
    const magnification = Math.max(.809, frameGate(aspect, 1).width);
    return mix(regular, magnification * this.focal / 18, range(this.raise, .46, 1));
  }
  write(data: Float32Array) {
    const k = offset.finder, r = offset.rollers;
    const age = this.age, gallery = this.gallery;
    const ejecting = this.mode === 'develop';
    // Off the table, at the eye (inside the finder), or looking at a loose print.
    data[k] = !this.active || gallery && !this.returning ? 0 : this.raise > .88 ? 2 : 1;
    data[k + 1] = this.raise;
    data[k + 2] = this.sending ? -range(this.withdrawal, .016, .374) :
      this.composing && !this.calm && !this.settled ? 1 - range(age, 0, .224) : 0;
    data[k + 3] = ejecting || gallery ? this.selected + 1 : 0;
    data[r] = gallery || ejecting && this.calm ? 1 : ejecting ? clamp((age - .29) / 1.58) : 0;
    data[r + 1] = this.calm || gallery ? 1 : ejecting ? range(age, 1.86, 2.67) : 0;
    data[r + 2] = ejecting && !this.calm ? clamp((age - .98) / 4.65) : 1;
    data[r + 3] = this.album.count;
  }

  get title() {
    if (this.sending) return 'IRIS   /   Receiving print';
    if (this.failed) return 'Exposure failed. Try another frame.';
    if (this.filed && this.mode === 'develop' && !this.winding) return 'Metro East   /   Photo filed on F6';
    if (this.album.temporary) return 'Prints available in this tab only';
    if (this.album.loading) return 'Loading photographs…';
    if (this.gallery) return '4B    /    ' + (this.selected + 1) + '  of  ' + this.album.count;
    return '';
  }
  get hint() {
    if (this.sending) return '';
    if (this.composing)
      return 'E   Shutter     + / −   Lens' + (this.album.count ? '     T   Prints' : '') + '     F   Put away';
    if (this.winding) return 'F   Put away';
    if (this.gallery) return (this.album.count > 1 ? '← / →   Browse     ' : '') + 'O   Project     Y   Save JPG     E   Back';
    return 'E   Next shot     O   Project     Y   Save JPG     F   Put away';
  }
  get hudKey() {
    return this.active ? this.mode + this.aiming + this.mm + this.album.revision + this.selected +
      (this.mode === 'develop' && this.age < .155 ? 'shutter' : '') : '';
  }
  paint(c: CanvasRenderingContext2D, w: number, h: number, hide: boolean) {
    if (!this.calm && this.mode === 'develop' && this.age < .155) {
      c.fillStyle = '#090908';
      c.fillRect(0, 0, w, h);
    }
    if (!this.aiming) return;
    const { x, y, width, height } = frameGate(w, h);
    c.save();
    c.beginPath();
    c.rect(0, 0, w, h);
    c.rect(x, y, width, height);
    c.fillStyle = 'rgba(5,6,6,.78)';
    c.fill('evenodd');
    if (!hide) {
      const arm = Math.min(33, height * .077);
      c.lineWidth = 1.25;
      c.strokeStyle = '#fffae0dc';
      c.shadowColor = '#101110';
      c.shadowBlur = 2;
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        const a = w / 2 + i * width / 2, b = h / 2 + j * height / 2;
        c.beginPath();
        c.moveTo(a - i * arm, b);
        c.lineTo(a, b);
        c.lineTo(a, b - j * arm);
        c.stroke();
      }
      const baseline = y > 45 ? y - 13 : y + 18;
      c.font = '500 ' + (w < 700 ? '11px' : '12px') + ' "JetBrains Mono", monospace';
      c.fillStyle = '#e9e3cb';
      c.textBaseline = 'alphabetic';
      c.textAlign = 'left';
      c.fillText('LUMEN   80     ' + this.mm + ' mm', x, baseline);
      c.textAlign = 'right';
      c.fillText('4B    ' + this.album.count + ' / ' + slots, x + width, baseline);
      c.strokeStyle = '#fbe5b99d';
      for (const i of [-1, 1]) {
        c.beginPath();
        c.moveTo(w / 2 + i * 12, h / 2 - 5);
        c.lineTo(w / 2 + i * 16, h / 2 - 5);
        c.lineTo(w / 2 + i * 16, h / 2 + 5);
        c.lineTo(w / 2 + i * 12, h / 2 + 5);
        c.stroke();
      }
    }
    c.restore();
  }
}
