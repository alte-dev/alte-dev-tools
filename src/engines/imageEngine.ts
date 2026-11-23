import { heicTo, isHeic } from 'heic-to';
import { PDFDocument } from '@cantoo/pdf-lib';
import { getExtension, replaceExtension } from './format';

function optimizeSvgString(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/\s+(?:xmlns:(?:inkscape|sodipodi|sketch|illustrator|xlink)|sketch:type|inkscape:[^\s=]+|sodipodi:[^\s=]+)="[^"]*"/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export type ImageOutputFormat = 'webp' | 'jpeg' | 'png' | 'avif' | 'pdf';

export interface ImageProcessOptions {
  outputFormat: ImageOutputFormat | 'auto';
  quality: number; // 1..100
  lossless?: boolean;
  maxDimension?: number; // 0 = no resize
}

async function decodeToImageData(
  file: File,
  maxDimension = 0
): Promise<{ imageData: ImageData; width: number; height: number; sourceBlob: Blob }> {
  let blob: Blob = file;
  const ext = getExtension(file.name);

  if (ext === 'heic' || ext === 'heif' || (await isHeic(file).catch(() => false))) {
    const converted = await heicTo({
      blob: file,
      type: 'image/png',
      quality: 1,
    });
    blob = converted;
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    // Fallback for SVG or formats createImageBitmap doesn't decode directly
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Unable to decode image: ${file.name}`));
        el.src = url;
      });
      const w = img.naturalWidth || img.width || 1024;
      const h = img.naturalHeight || img.height || 1024;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      ctx.drawImage(img, 0, 0, w, h);
      bitmap = await createImageBitmap(canvas);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  let targetW = bitmap.width;
  let targetH = bitmap.height;

  if (maxDimension > 0 && (targetW > maxDimension || targetH > maxDimension)) {
    const ratio = Math.min(maxDimension / targetW, maxDimension / targetH);
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();
  const imageData = ctx.getImageData(0, 0, targetW, targetH);

  return { imageData, width: targetW, height: targetH, sourceBlob: blob };
}

async function encodeWithCanvas(
  imageData: ImageData,
  mimeType: string,
  quality: number
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.putImageData(imageData, 0, 0);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Canvas failed to encode ${mimeType}`))),
      mimeType,
      quality / 100
    );
  });
}

async function encodeWithIcodec(
  imageData: ImageData,
  format: 'webp' | 'jpeg' | 'png' | 'avif',
  quality: number,
  lossless: boolean
): Promise<Blob> {
  const icodec = await import('icodec');
  const mod = icodec[format];
  await mod.loadEncoder();

  const imgLike = {
    data: imageData.data,
    width: imageData.width,
    height: imageData.height,
    depth: 8,
    colorSpace: imageData.colorSpace,
  };

  let bytes: Uint8Array;
  if (format === 'jpeg') {
    bytes = mod.encode(imgLike, { quality });
  } else if (format === 'webp') {
    bytes = mod.encode(imgLike, {
      quality: lossless ? 100 : quality,
      lossless,
    });
  } else if (format === 'avif') {
    bytes = mod.encode(imgLike, {
      quality: lossless ? 100 : quality,
      lossless,
      speed: 6,
    });
  } else {
    // png
    bytes = mod.encode(imgLike, { level: 3 });
  }

  return new Blob([bytes.buffer as ArrayBuffer], { type: mod.mimeType });
}

export async function processImageFile(
  file: File,
  options: ImageProcessOptions
): Promise<{ blob: Blob; filename: string }> {
  const ext = getExtension(file.name);

  // Special case: SVG compression when keeping SVG
  if (ext === 'svg' && options.outputFormat === 'auto') {
    const svgText = await file.text();
    const optimized = optimizeSvgString(svgText);
    const blob = new Blob([optimized], { type: 'image/svg+xml' });
    return { blob, filename: file.name };
  }

  let targetFormat: ImageOutputFormat;
  if (options.outputFormat === 'auto') {
    if (ext === 'png') targetFormat = 'png';
    else if (ext === 'webp') targetFormat = 'webp';
    else if (ext === 'avif') targetFormat = 'avif';
    else targetFormat = 'jpeg';
  } else {
    targetFormat = options.outputFormat;
  }

  const { imageData } = await decodeToImageData(file, options.maxDimension ?? 0);

  if (targetFormat === 'pdf') {
    const jpegBlob = await encodeWithCanvas(imageData, 'image/jpeg', options.quality);
    const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    const pdfDoc = await PDFDocument.create();
    const jpgImage = await pdfDoc.embedJpg(jpegBytes);
    const page = pdfDoc.addPage([jpgImage.width, jpgImage.height]);
    page.drawImage(jpgImage, {
      x: 0,
      y: 0,
      width: jpgImage.width,
      height: jpgImage.height,
    });
    const pdfBytes = await pdfDoc.save();
    return {
      blob: new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
      filename: replaceExtension(file.name, 'pdf'),
    };
  }

  let blob: Blob;
  try {
    blob = await encodeWithIcodec(
      imageData,
      targetFormat,
      options.quality,
      Boolean(options.lossless)
    );
  } catch {
    // Graceful fallback to browser Canvas encoder
    const mimeMap: Record<Exclude<ImageOutputFormat, 'pdf'>, string> = {
      webp: 'image/webp',
      jpeg: 'image/jpeg',
      png: 'image/png',
      avif: 'image/avif',
    };
    blob = await encodeWithCanvas(imageData, mimeMap[targetFormat], options.quality);
  }

  return {
    blob,
    filename: replaceExtension(file.name, targetFormat === 'jpeg' ? 'jpg' : targetFormat),
  };
}
