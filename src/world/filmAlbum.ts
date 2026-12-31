import type { Flat } from './state';
import { contactWidth, contactHeight, packContact } from '../game/contactPrint';
import { validChime } from './stationChime';

// The masked area, the saved frame and the physical emulsion have the
// same aspect ratio, even on a portrait screen or a HiDPI canvas.
export const slots = 6;
export function frameGate(w: number, h: number) {
  const width = Math.min(w * .884, h * 1.036);
  const height = width * .8;
  return { x: .5 * (w - width), y: .5 * (h - height), width, height };
}
export function tile(i: number) {
  const x = 520 + i * 256, y = 1208;
  return { x, y, w: 240, h: 230, uv: [(x + .5) / 2048, (y + 229.5) / 1600, (x + 239.5) / 2048, (y + .5) / 1600] };
}

interface Negative { serial: number; label: string; jpeg: Blob; chime?: string }
interface Print {
  serial: number;
  label: string;
  image: HTMLCanvasElement | HTMLImageElement;
  jpeg: Promise<Blob>;
  contact?: Promise<string>;
  chime?: string;
}
interface DevelopedPrint { jpeg: Blob; contact: string }

// Copy the actual exposed area, leaving the serial and time in the file
// caption. A missing readback must never discard the original print.
export function contactPrint(image: Print['image']) {
  try {
    const stock = document.createElement('canvas');
    stock.width = contactWidth;
    stock.height = contactHeight;
    const c = stock.getContext('2d', { alpha: false, willReadFrequently: true })!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(image, 60, 60, 880, 704, 0, 0, contactWidth, contactHeight);
    return packContact(c.getImageData(0, 0, contactWidth, contactHeight).data);
  } catch { return ''; }
}

function develop(source: HTMLCanvasElement, stamp: string, label: string, serial: number) {
  const { x, y, width, height } = frameGate(source.width, source.height);
  const stock = document.createElement('canvas');
  stock.width = 1000;
  stock.height = 960;
  const c = stock.getContext('2d', { alpha: false })!;
  c.fillStyle = '#f2eddb';
  c.fillRect(0, 0, 1000, 960);
  c.fillStyle = '#b7b2a1';
  c.fillRect(58, 57, 884, 709);
  c.imageSmoothingQuality = 'high';
  c.drawImage(source, x, y, width, height, 60, 60, 880, 704);
  // Hairline in the heat seal, before the edge of the dye packet.
  c.fillStyle = '#c6b59b88';
  c.fillRect(16, 933, 968, 1);
  c.fillStyle = '#fff8ebbb';
  c.fillRect(16, 935, 968, 2);
  c.fillStyle = '#524336';
  c.font = 'bold 34px monospace';
  c.fillText(label, 204, 875, 476);
  c.fillStyle = '#814731';
  c.font = '32px monospace';
  c.textAlign = 'right';
  c.fillText(stamp, 940, 875);
  c.fillStyle = '#a59a80';
  c.font = '19px monospace';
  c.fillText(String(serial).padStart(3, '0'), 118, 875);
  return stock;
}

// Keep the gate and lettering on the GPU for the physical print. Forcing
// a CPU JPEG readback and a second canvas copy on the exposure frame can
// take three frames on a tiler. The lab works from a transferable snapshot.
async function encode(stock: HTMLCanvasElement, evidence: boolean): Promise<DevelopedPrint> {
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function') {
    let worker: Worker | undefined, image: ImageBitmap | undefined, timer: number | undefined;
    try {
      // The snapshot is immutable. Let the browser submit the shutter
      // frame before transferring it across the worker boundary.
      await new Promise<void>(resolve => setTimeout(resolve, 32));
      image = await createImageBitmap(stock);
      worker = new Worker(new URL('./darkroom.worker.ts', import.meta.url), { type: 'module' });
      return await new Promise<DevelopedPrint>((resolve, reject) => {
        timer = window.setTimeout(reject, 3000);
        const fail = (e: Event) => { e.preventDefault(); reject(); };
        worker!.onerror = fail;
        worker!.onmessageerror = fail;
        worker!.onmessage = ({ data }: MessageEvent<DevelopedPrint | null>) => {
          if (data?.jpeg instanceof Blob && data.jpeg.size > 0) resolve(data);
          else reject();
        };
        worker!.postMessage({ image, evidence }, [image!]);
      });
    } catch {
      // A blocked worker or a lost context must not cost an exposure.
    } finally {
      window.clearTimeout(timer);
      worker?.terminate();
      image?.close();
    }
  }
  const contact = evidence ? contactPrint(stock) : '';
  return new Promise<DevelopedPrint>((resolve, reject) =>
    stock.toBlob(jpeg => jpeg ? resolve({ jpeg, contact }) : reject(new Error('Encoding failed')), 'image/jpeg', .952));
}

// A bounded set of binary images, independent from editor buffers and
// campaign checkpoints. A private window without IndexedDB keeps a live
// album in this tab, including the ability to save a single photograph.
async function storage(id: string, write?: Negative[]) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('daemon-zero-4b', 1);
    open.onerror = open.onblocked = () => reject(new Error('Photo album unavailable'));
    open.onupgradeneeded = () => open.result.createObjectStore('film');
    open.onsuccess = () => resolve(open.result);
  });
  try {
    return await new Promise<Negative[]>((resolve, reject) => {
      const tx = db.transaction('film', write ? 'readwrite' : 'readonly');
      const film = tx.objectStore('film');
      const req = write ? film.put(write, id) : film.get(id);
      tx.oncomplete = () => resolve(write ?? (Array.isArray(req.result) ? req.result.slice(-slots) : []));
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}

async function unpack(frame: Negative): Promise<Print> {
  const image = new Image();
  if (!(frame.jpeg instanceof Blob) || !Number.isSafeInteger(frame.serial) || typeof frame.label !== 'string')
    throw Error('Unreadable print');
  image.src = URL.createObjectURL(frame.jpeg);
  try {
    await image.decode();
    return { image, label: frame.label, serial: frame.serial, jpeg: Promise.resolve(frame.jpeg),
      chime: validChime(frame.chime) ? frame.chime : undefined };
  } finally { URL.revokeObjectURL(image.src); }
}

export class FilmAlbum {
  frames: Print[] = [];
  private key = '';
  private version = 0;
  private pending = Promise.resolve();
  revision = 0;
  temporary = false;
  loading = false;
  get count() { return this.frames.length; }
  async restore(id: string) {
    if (this.key === id) return;
    this.key = id;
    this.frames = [];
    this.temporary = false;
    this.loading = !!id;
    const generation = ++this.version;
    this.revision++;
    if (!id) return;
    try {
      await this.pending;
      const decoded = await Promise.allSettled((await storage(id)).map(unpack));
      if (this.version !== generation) return;
      this.frames = decoded.flatMap(row => row.status === 'fulfilled' ? [row.value] : []);
      this.revision++;
    } catch {
      if (this.version === generation) this.temporary = true;
    } finally {
      if (this.version === generation) this.loading = false;
    }
  }

  expose(s: Flat, source: HTMLCanvasElement, stamp: string, label: string, evidence = false, chime?: string) {
    if (!s.album) {
      this.key = s.album = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    }
    const serial = (this.frames.at(-1)?.serial ?? 0) + 1;
    const image = develop(source, stamp, label, serial);
    const lab = encode(image, evidence);
    const jpeg = lab.then(p => p.jpeg);
    const contact = evidence ? lab.then(p => p.contact, () => contactPrint(image)) : undefined;
    // A reply stores a short score derived from the trace. Keep it with
    // this exposure even if a different shape is drawn tomorrow.
    const next = [...this.frames, { image, serial, label, jpeg, contact, chime }].slice(-slots);
    this.frames = next;
    this.revision++;
    const key = this.key;
    // Serialize writes so closing the shutter twice cannot resurrect the
    // older set. Every write is one atomic row, even when the roll wraps.
    const roll = Promise.all(next.map(async p => ({
      label: p.label, serial: p.serial, jpeg: await p.jpeg, chime: p.chime,
    })));
    this.pending = Promise.all([this.pending, roll]).then(async ([, prints]) => {
      await storage(key, prints);
      if (key === this.key) this.temporary = false;
    }).catch(() => { if (key === this.key) this.temporary = true; });
  }

  async download(index: number) {
    const print = this.frames[index];
    if (!print) return false;
    try {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await print.jpeg);
      link.download = '4B-' + String(print.serial).padStart(3, '0') + '.jpg';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      return true;
    } catch { return false; }
  }

  thumbnails = (c: CanvasRenderingContext2D) => {
    c.save();
    c.imageSmoothingQuality = 'high';
    this.frames.forEach(({ image }, i) => {
      const { x, y, w, h } = tile(i);
      c.fillStyle = '#eee8d6';
      c.fillRect(x - 6, y - 6, w + 12, h + 12);
      c.drawImage(image, x, y, w, h);
    });
    c.restore();
  };
}
