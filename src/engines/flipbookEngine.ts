import { PDFDocument } from '@cantoo/pdf-lib';

export interface FlipPage {
  n: string[];
  t?: string;
}

export interface FlipConfig {
  fliphtml5_pages: FlipPage[] | string;
  meta?: {
    title?: string;
    description?: string;
    pageWidth?: number | string;
    pageHeight?: number | string;
  };
  loadingConfig?: {
    isEncryptionBook?: boolean;
  };
}

export interface FlipBookMeta {
  id1: string;
  id2: string;
  title: string;
  pageCount: number;
  pageWidth: number | null;
  pageHeight: number | null;
  imageUrls: string[];
  isEncryptionBook: boolean;
}

export interface FlipDownloadProgress {
  stage: 'config' | 'pages' | 'building';
  currentPage: number;
  totalPages: number;
  percent: number;
}

export interface FlipDownloadResult {
  blob: Blob;
  filename: string;
  title: string;
  pageCount: number;
  skippedPages: number;
}

declare global {
  interface Window {
    allocateUTF8?: (str: string) => number;
    Module?: { _DeString: (ptr: number) => number };
    UTF8ToString?: (ptr: number) => string;
  }
}

export function extractIdsFromUrl(
  urlStr: string
): { id1: string; id2: string } | null {
  const trimmed = urlStr.trim();
  if (!trimmed) return null;
  try {
    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const urlObj = new URL(normalized);
    const pathParts = urlObj.pathname.split('/').filter((p) => p !== '');
    if (pathParts.length >= 2) {
      return { id1: pathParts[0], id2: pathParts[1] };
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 120) || 'flipbook';
}

function loadScript(src: string): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const basicSrc = src.split('?')[0];
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src^="${basicSrc}"]`
    );
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error(`Failed to load ${src}`)),
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(script);
  });
}

async function decryptPages(encrypted: string): Promise<FlipPage[]> {
  await loadScript(
    'https://static.fliphtml5.com/resourceFiles/html5_templates/js/jquery-4.0.0.min.js'
  );
  await loadScript(
    'https://static.fliphtml5.com/resourceFiles/html5_templates/js/deString.js'
  );

  return new Promise((resolve, reject) => {
    const start = Date.now();
    const poll = window.setInterval(() => {
      if (
        window.allocateUTF8 &&
        window.Module?._DeString &&
        window.UTF8ToString
      ) {
        window.clearInterval(poll);
        try {
          const ptr = window.allocateUTF8(encrypted);
          const outPtr = window.Module._DeString(ptr);
          let decoded = window.UTF8ToString(outPtr);
          const endIdx = decoded.lastIndexOf(']');
          if (endIdx > 0) {
            decoded = decoded.substring(0, endIdx + 1);
          }
          resolve(JSON.parse(decoded) as FlipPage[]);
        } catch {
          reject(new Error('Decryption execution failed.'));
        }
      } else if (Date.now() - start > 15000) {
        window.clearInterval(poll);
        reject(
          new Error(
            'Decryption engine timed out. Please check your network and try again.'
          )
        );
      }
    }, 100);
  });
}

export async function loadBookConfig(
  id1: string,
  id2: string,
  signal?: AbortSignal
): Promise<FlipBookMeta> {
  const configUrl = `https://online.fliphtml5.com/${id1}/${id2}/javascript/config.js`;
  const res = await fetch(configUrl, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch book config (HTTP ${res.status}).`);
  }
  const text = await res.text();

  const jsonMatch = text.match(/htmlConfig\s*=\s*({[\s\S]*?});/);
  if (!jsonMatch) {
    throw new Error('Could not parse FlipHTML5 book configuration.');
  }

  const config = JSON.parse(jsonMatch[1]) as FlipConfig;
  const isEncryptionBook = config.loadingConfig?.isEncryptionBook === true;

  let pageData: FlipPage[] = [];
  if (!isEncryptionBook) {
    if (typeof config.fliphtml5_pages === 'string') {
      pageData = await decryptPages(config.fliphtml5_pages);
    } else if (Array.isArray(config.fliphtml5_pages)) {
      pageData = config.fliphtml5_pages;
    }
  }

  const baseUrl = `https://online.fliphtml5.com/${id1}/${id2}/`;
  const imageUrls = pageData.map((p) => {
    const relativePath = p.n[0]
      .replace(/\\/g, '/')
      .replace('files/large/', '')
      .replace('./', '');
    if (relativePath.includes('files/content-page')) {
      return baseUrl + relativePath;
    }
    if (relativePath.startsWith('files/page/')) {
      return baseUrl + relativePath;
    }
    if (relativePath.endsWith('.zip')) {
      return baseUrl + 'files/content-page/' + relativePath;
    }
    return baseUrl + 'files/large/' + relativePath;
  });

  const pageWidth = config.meta?.pageWidth
    ? Number(config.meta.pageWidth)
    : null;
  const pageHeight = config.meta?.pageHeight
    ? Number(config.meta.pageHeight)
    : null;

  return {
    id1,
    id2,
    title: config.meta?.title || id2,
    pageCount: pageData.length,
    pageWidth: pageWidth && Number.isFinite(pageWidth) ? pageWidth : null,
    pageHeight: pageHeight && Number.isFinite(pageHeight) ? pageHeight : null,
    imageUrls,
    isEncryptionBook,
  };
}

function isZipUrl(url: string): boolean {
  return url.toLowerCase().endsWith('.zip');
}

function canvasToJpegBytes(
  canvas: HTMLCanvasElement,
  quality = 0.92
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Canvas JPEG export failed.'));
          return;
        }
        try {
          const buf = await blob.arrayBuffer();
          resolve(new Uint8Array(buf));
        } catch (err) {
          reject(err);
        }
      },
      'image/jpeg',
      quality
    );
  });
}

function fetchImagePage(
  imgUrl: string
): Promise<{ jpegBytes: Uint8Array; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context failed.'));
          return;
        }
        ctx.drawImage(img, 0, 0);
        const jpegBytes = await canvasToJpegBytes(canvas, 0.92);
        resolve({ jpegBytes, w: canvas.width, h: canvas.height });
      } catch {
        reject(new Error(`CORS error loading image: ${imgUrl}`));
      }
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${imgUrl}`));
    img.src = imgUrl;
  });
}

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function getPdfjs() {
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

async function fetchDecryptedZipPdf(
  url: string,
  signal?: AbortSignal
): Promise<{ data: Uint8Array; password: string }> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Failed to load ZIP page (HTTP ${res.status}).`);
  }
  const blob = await res.blob();
  const pdfSlice = blob.slice(1083, blob.size - 1003, 'application/pdf');
  const part1 = await blob.slice(1080, 1083).text();
  const part2 = await blob.slice(blob.size - 1003, blob.size - 1000).text();
  const password = part1 + part2;

  const fullPdfBytes = new Uint8Array(await pdfSlice.arrayBuffer());
  const invertLen = Math.min(4000, fullPdfBytes.byteLength);
  for (let i = 0; i < invertLen; i++) {
    fullPdfBytes[i] = 255 - fullPdfBytes[i];
  }

  return { data: fullPdfBytes, password };
}

async function extractZipPdfPages(
  url: string,
  signal?: AbortSignal
): Promise<Array<{ jpegBytes: Uint8Array; w: number; h: number }>> {
  const { data, password } = await fetchDecryptedZipPdf(url, signal);
  const pdfjs = await getPdfjs();

  const loadingTask = pdfjs.getDocument({ data, password });
  const pdf = await loadingTask.promise;
  const results: Array<{ jpegBytes: Uint8Array; w: number; h: number }> = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2.0 });

    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context failed.');

    await page.render({ canvasContext: ctx, viewport }).promise;
    const jpegBytes = await canvasToJpegBytes(canvas, 0.92);
    results.push({ jpegBytes, w: viewport.width, h: viewport.height });
  }

  await pdf.destroy();
  return results;
}

export async function downloadFlipbookAsPdf(
  url: string,
  callbacks?: {
    onMeta?: (meta: FlipBookMeta) => void;
    onProgress?: (progress: FlipDownloadProgress) => void;
    signal?: AbortSignal;
  }
): Promise<FlipDownloadResult> {
  const signal = callbacks?.signal;
  const ids = extractIdsFromUrl(url);
  if (!ids) {
    throw new Error('Invalid FlipHTML5 URL format.');
  }

  callbacks?.onProgress?.({
    stage: 'config',
    currentPage: 0,
    totalPages: 0,
    percent: 0,
  });

  const meta = await loadBookConfig(ids.id1, ids.id2, signal);
  if (meta.isEncryptionBook) {
    throw new Error(
      'This is a private/encrypted book and cannot be downloaded.'
    );
  }
  if (meta.imageUrls.length === 0) {
    throw new Error('No pages found in this book.');
  }

  callbacks?.onMeta?.(meta);

  const extractedPages: Array<{ jpegBytes: Uint8Array; w: number; h: number }> =
    [];
  let skippedPages = 0;
  const total = meta.imageUrls.length;

  for (let i = 0; i < total; i++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const pageUrl = meta.imageUrls[i];
    try {
      if (isZipUrl(pageUrl)) {
        const zipPages = await extractZipPdfPages(pageUrl, signal);
        extractedPages.push(...zipPages);
      } else {
        const imgPage = await fetchImagePage(pageUrl);
        extractedPages.push(imgPage);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      console.warn(`Skipped page ${i + 1}:`, err);
      skippedPages++;
    }

    const doneCount = i + 1;
    callbacks?.onProgress?.({
      stage: 'pages',
      currentPage: doneCount,
      totalPages: total,
      percent: Math.round((doneCount / total) * 90),
    });
  }

  if (extractedPages.length === 0) {
    throw new Error('No pages could be downloaded.');
  }

  callbacks?.onProgress?.({
    stage: 'building',
    currentPage: total,
    totalPages: total,
    percent: 95,
  });

  const pdfDoc = await PDFDocument.create();
  for (const page of extractedPages) {
    const img = await pdfDoc.embedJpg(page.jpegBytes);
    const pWidth = meta.pageWidth || page.w;
    const pHeight = meta.pageHeight || page.h;
    const pdfPage = pdfDoc.addPage([pWidth, pHeight]);
    pdfPage.drawImage(img, {
      x: 0,
      y: 0,
      width: pWidth,
      height: pHeight,
    });
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], {
    type: 'application/pdf',
  });
  const filename = `${sanitizeFilename(meta.title)}.pdf`;

  callbacks?.onProgress?.({
    stage: 'building',
    currentPage: total,
    totalPages: total,
    percent: 100,
  });

  return {
    blob,
    filename,
    title: meta.title,
    pageCount: extractedPages.length,
    skippedPages,
  };
}
