import { PDFDocument } from '@cantoo/pdf-lib';

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

export async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        'pdfjs-dist/build/pdf.worker.min.mjs',
        import.meta.url
      ).toString();
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

export async function loadPdfDocument(
  bytes: Uint8Array,
  password?: string
): Promise<PDFDocument> {
  return PDFDocument.load(bytes, {
    ignoreEncryption: !password,
    ...(password ? { password } : {}),
  });
}

export interface RenderedPageThumbnail {
  pageIndex: number; // 0-based
  dataUrl: string;
  width: number; // effective display width in pt (accounting for native rotation)
  height: number; // effective display height in pt (accounting for native rotation)
  nativeRotation: number; // 0, 90, 180, 270
  isLandscape: boolean;
}

/**
 * Renders all pages (or selected pages) of a PDF to thumbnail data URLs via pdf.js.
 */
export async function renderPdfThumbnails(
  bytes: Uint8Array,
  options?: {
    maxWidth?: number;
    pageIndices?: number[];
    password?: string;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<RenderedPageThumbnail[]> {
  const maxWidth = options?.maxWidth ?? 260;
  const pdfjs = await getPdfjs();
  const loadingTask = pdfjs.getDocument({
    data: bytes.slice(),
    password: options?.password,
  });
  const pdf = await loadingTask.promise;

  const indices =
    options?.pageIndices ?? Array.from({ length: pdf.numPages }, (_, i) => i);
  const results: RenderedPageThumbnail[] = [];

  for (let idx = 0; idx < indices.length; idx++) {
    const pageIndex = indices[idx];
    const page = await pdf.getPage(pageIndex + 1);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(maxWidth / Math.max(baseViewport.width, baseViewport.height), 1.5);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;

    const nativeRotation = ((page.rotate || 0) % 360 + 360) % 360;
    results.push({
      pageIndex,
      dataUrl: canvas.toDataURL('image/jpeg', 0.82),
      width: baseViewport.width,
      height: baseViewport.height,
      nativeRotation,
      isLandscape: baseViewport.width > baseViewport.height + 1,
    });

    options?.onProgress?.(idx + 1, indices.length);
  }

  await pdf.destroy();
  return results;
}

/**
 * Renders a single PDF page to a Canvas at the requested scale.
 */
export async function renderPdfPageToCanvas(
  bytes: Uint8Array,
  pageIndex: number,
  scale = 1.5,
  password?: string
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const pdfjs = await getPdfjs();
  const pdf = await pdfjs.getDocument({ data: bytes.slice(), password }).promise;
  const page = await pdf.getPage(pageIndex + 1);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;
  await pdf.destroy();

  return { canvas, width: viewport.width, height: viewport.height };
}

/**
 * Parses human-friendly 1-based page range strings like "1, 3-5, 8-10"
 * into a sorted or ordered list of 0-based page indices.
 */
export function parsePageRanges(
  input: string,
  totalPages: number,
  options?: { deduplicate?: boolean }
): number[] {
  const result: number[] = [];
  const seen = new Set<number>();
  const parts = input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [rawStart, rawEnd] = part.split('-').map((s) => s.trim());
      const start = Math.max(1, parseInt(rawStart, 10) || 1);
      const end = Math.min(totalPages, parseInt(rawEnd, 10) || totalPages);
      if (start <= end) {
        for (let p = start; p <= end; p++) {
          const idx = p - 1;
          if (!options?.deduplicate || !seen.has(idx)) {
            seen.add(idx);
            result.push(idx);
          }
        }
      } else {
        for (let p = start; p >= end; p--) {
          const idx = p - 1;
          if (!options?.deduplicate || !seen.has(idx)) {
            seen.add(idx);
            result.push(idx);
          }
        }
      }
    } else {
      const p = parseInt(part, 10);
      if (!Number.isNaN(p) && p >= 1 && p <= totalPages) {
        const idx = p - 1;
        if (!options?.deduplicate || !seen.has(idx)) {
          seen.add(idx);
          result.push(idx);
        }
      }
    }
  }

  return result;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function pdfBytesToBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export function baseNameWithoutExt(name: string): string {
  return name.replace(/\.[^/.]+$/, '') || 'document';
}

export const STANDARD_PAGE_SIZES: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  Letter: [612, 792],
  Legal: [612, 1008],
};

export function matchStandardPaperSize(widthPt: number, heightPt: number): string {
  const minDim = Math.min(widthPt, heightPt);
  const maxDim = Math.max(widthPt, heightPt);
  const tolerance = 8;

  for (const [name, [w, h]] of Object.entries(STANDARD_PAGE_SIZES)) {
    if (Math.abs(minDim - w) <= tolerance && Math.abs(maxDim - h) <= tolerance) {
      return name;
    }
  }
  return 'Custom';
}

export function ptToMm(pt: number): number {
  return Math.round((pt * 25.4) / 72 * 10) / 10;
}

export function ptToIn(pt: number): number {
  return Math.round((pt / 72) * 100) / 100;
}
