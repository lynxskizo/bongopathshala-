/**
 * Client-side avatar image compression utility.
 * Resizes and compresses JPEG/PNG/WebP images to a lightweight <=16KB data URL
 * so profile photos save reliably without external Storage bucket failures.
 */

const MAX_DIMENSION = 160;
const MAX_DATA_URL_LENGTH = 20000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
    img.src = src;
  });
}

export async function compressAvatarToDataUrl(file: File): Promise<string> {
  const sourceUrl = await readFileAsDataUrl(file);
  const img = await loadImage(sourceUrl);

  const srcWidth = img.naturalWidth || img.width || MAX_DIMENSION;
  const srcHeight = img.naturalHeight || img.height || MAX_DIMENSION;
  const side = Math.min(srcWidth, srcHeight);
  const sx = Math.max(0, Math.floor((srcWidth - side) / 2));
  const sy = Math.max(0, Math.floor((srcHeight - side) / 2));

  let targetSize = Math.min(MAX_DIMENSION, Math.max(96, side));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }

  for (const sizeCandidate of [targetSize, 128, 96]) {
    canvas.width = sizeCandidate;
    canvas.height = sizeCandidate;
    ctx.clearRect(0, 0, sizeCandidate, sizeCandidate);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, sizeCandidate, sizeCandidate);

    for (const mime of ['image/webp', 'image/jpeg'] as const) {
      for (const quality of [0.8, 0.65, 0.5]) {
        const dataUrl = canvas.toDataURL(mime, quality);
        if (dataUrl.startsWith('data:image/') && dataUrl.length <= MAX_DATA_URL_LENGTH) {
          return dataUrl;
        }
      }
    }
  }

  throw new Error('Image could not be compressed small enough. Please choose another image.');
}
