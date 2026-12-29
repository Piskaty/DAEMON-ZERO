// One contact print lives with the case even after the six exposures in
// the camera roll turn over. Raster cells on the board are 4 × 8 pixels.
// Fixed RGB565 is small, safe to load from a save and needs no image URL.
export const stationPrint = 'clip:4b:metro';
export const contactWidth = 120, contactHeight = 96;
const pixels = contactWidth * contactHeight;

export function validContact(value: unknown): value is string {
  return typeof value === 'string' && value.length === pixels * 8 / 3 && !/[^A-Za-z0-9+/]/.test(value);
}

export function packContact(rgba: Uint8ClampedArray) {
  if (rgba.length !== 4 * pixels) throw RangeError('Wrong size for a contact print');
  const bytes = new Uint8Array(2 * pixels);
  for (let i = 0, j = 0; i < rgba.length; i += 4) {
    const r = Math.round(rgba[i]! * 31 / 255);
    const g = Math.round(rgba[i + 1]! * 63 / 255);
    const b = Math.round(rgba[i + 2]! * 31 / 255);
    bytes[j++] = (r << 3) | (g >> 3);
    bytes[j++] = (g << 5) | b;
  }
  return btoa(String.fromCharCode(...bytes));
}

export function readContact(contact: string, dest: Uint8ClampedArray) {
  if (!validContact(contact) || dest.length !== 4 * pixels) return false;
  const bytes = atob(contact);
  for (let i = 0, j = 0; i < bytes.length; i += 2) {
    const v = (bytes.charCodeAt(i) << 8) | bytes.charCodeAt(i + 1);
    dest[j++] = (v >> 11) * (255 / 31);
    dest[j++] = ((v >> 5) & 63) * (255 / 63);
    dest[j++] = (v & 31) * (255 / 31);
    dest[j++] = 255;
  }
  return true;
}
