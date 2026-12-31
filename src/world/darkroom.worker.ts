import { contactHeight, contactWidth, packContact } from '../game/contactPrint';

// The print is available on the desk as soon as the shutter closes. Only
// encoding the archive and reading a much smaller copy need a CPU image.
self.onmessage = async ({ data }: MessageEvent<{ image: ImageBitmap; evidence: boolean }>) => {
  const { image, evidence } = data;
  try {
    const stock = new OffscreenCanvas(image.width, image.height);
    const c = stock.getContext('2d', { alpha: false, willReadFrequently: true })!;
    c.drawImage(image, 0, 0);
    image.close();
    let contact = '';
    if (evidence) {
      const strip = new OffscreenCanvas(contactWidth, contactHeight);
      const thumb = strip.getContext('2d', { alpha: false, willReadFrequently: true })!;
      thumb.imageSmoothingQuality = 'high';
      thumb.drawImage(stock, 60, 60, 880, 704, 0, 0, contactWidth, contactHeight);
      contact = packContact(thumb.getImageData(0, 0, contactWidth, contactHeight).data);
    }
    const jpeg = await stock.convertToBlob({ type: 'image/jpeg', quality: .952 });
    self.postMessage({ jpeg, contact });
  } catch {
    // Older implementations may expose ImageBitmap but reject the
    // drawing context or serialization. Let the shelf handle the retry.
    self.postMessage(null);
  }
};
