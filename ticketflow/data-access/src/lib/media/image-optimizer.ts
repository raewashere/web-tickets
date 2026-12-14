// Client-side image optimization to WebP (with graceful fallback to original file).
// Resizes oversized uploads to `maxWidth` (preserving aspect ratio) and encodes as WebP
// so Supabase Storage serves lightweight WebP assets without requiring paid Image Transformations.

export interface ImageOptimizeOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

/**
 * Converts an image `File` to WebP in the browser using `<canvas>`.
 * - Skips non-image files, SVGs, GIFs (to preserve animation), and already-small WebP/AVIF files.
 * - Keeps the original file if conversion fails or produces a larger blob.
 */
export async function optimizeImageToWebp(
  file: File,
  options: ImageOptimizeOptions = {},
): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return file;
  }

  const mime = file.type.toLowerCase();
  if (!mime.startsWith('image/') || mime === 'image/svg+xml' || mime === 'image/gif') {
    return file;
  }

  const maxWidth = options.maxWidth ?? 1600;
  const maxHeight = options.maxHeight ?? 1600;
  const quality = options.quality ?? 0.82;

  // Already WebP/AVIF and small (< 150 KB): skip unnecessary re-encoding
  if ((mime === 'image/webp' || mime === 'image/avif') && file.size <= 150 * 1024) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = objectUrl;
    });

    const ratio = Math.min(1, maxWidth / (img.naturalWidth || 1), maxHeight / (img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round(img.naturalWidth * ratio));
    const targetH = Math.max(1, Math.round(img.naturalHeight * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', quality),
    );

    if (!blob || blob.type !== 'image/webp') {
      return file;
    }

    // Only replace if WebP actually saved bytes or image was resized
    if (blob.size >= file.size && ratio === 1) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${baseName}.webp`, {
      type: 'image/webp',
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
