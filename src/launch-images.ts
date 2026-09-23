// Uploaded launch images are stored inline in the launch document — this
// deployment has no object storage, so Firestore *is* the store. Two
// consequences drive everything here:
//
//   1. Firestore caps a document at 1 MiB, and a base64 data URL costs ~4/3 of
//      the file's bytes, so every image has to be decoded, downscaled and
//      re-encoded in the browser before it is ever sent.
//   2. Uploaded files used to be written to disk and referenced as
//      `/uploads/<file>`, a path that only exists on the dev server — which is
//      why submitted logos rendered as broken images.
//
// The budgets below are per image and are the same numbers the API enforces in
// api/lib/launch.ts (MAX_INLINE_IMAGE_CHARS / MAX_LAUNCH_IMAGE_CHARS). Worst
// case — logo plus five gallery images — stays well under the document limit.

export const MAX_LOGO_EDGE = 320;
export const MAX_GALLERY_EDGE = 1200;
export const LOGO_BUDGET = 48_000; // base64 characters (~36 KB of image)
export const GALLERY_BUDGET = 120_000; // base64 characters (~90 KB of image)

// Successive attempts: quality first, then scale. Stopping at the first result
// under budget keeps the best-looking encoding that still fits.
const ATTEMPTS = [
  { scale: 1, quality: 0.82 },
  { scale: 1, quality: 0.7 },
  { scale: 0.78, quality: 0.62 },
  { scale: 0.58, quality: 0.5 },
];

function loadImage(file: File): Promise<{ image: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, revoke: () => URL.revokeObjectURL(url) });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file could not be read as an image. Try a PNG, JPG or WebP."));
    };
    image.src = url;
  });
}

function encode(image: HTMLImageElement, maxEdge: number, scale: number, quality: number): string {
  const natural = Math.max(image.naturalWidth, image.naturalHeight) || maxEdge;
  const fitted = Math.min(1, maxEdge / natural) * scale;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * fitted));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * fitted));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process the image. Try a different file.");
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Safari only learned WebP encoding recently; toDataURL silently keeps
  // returning PNG there, so detect that and fall back to JPEG. JPEG has no
  // alpha channel, so flatten onto white first — otherwise transparent logos
  // encode as black blocks.
  const webp = canvas.toDataURL("image/webp", quality);
  if (webp.startsWith("data:image/webp")) return webp;
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-over";
  return canvas.toDataURL("image/jpeg", quality);
}

export async function prepareLaunchImage(file: File, maxEdge: number, budget: number): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Only PNG, JPG or WebP images are supported.");
  const { image, revoke } = await loadImage(file);
  try {
    let smallest = "";
    for (const attempt of ATTEMPTS) {
      const dataUrl = encode(image, maxEdge, attempt.scale, attempt.quality);
      if (dataUrl.length <= budget) return dataUrl;
      smallest = dataUrl;
    }
    throw new Error(
      `That image is still too large after resizing (${Math.round(smallest.length / 1024)} KB). Try a simpler image or a smaller crop.`
    );
  } finally {
    revoke();
  }
}

export function prepareLogo(file: File): Promise<string> {
  return prepareLaunchImage(file, MAX_LOGO_EDGE, LOGO_BUDGET);
}

export function prepareGalleryImage(file: File): Promise<string> {
  return prepareLaunchImage(file, MAX_GALLERY_EDGE, GALLERY_BUDGET);
}
