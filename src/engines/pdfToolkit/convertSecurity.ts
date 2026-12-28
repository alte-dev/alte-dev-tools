import { PDFDocument } from '@cantoo/pdf-lib';
import JSZip from 'jszip';
import {
  baseNameWithoutExt,
  getPdfjs,
  loadPdfDocument,
  matchStandardPaperSize,
  pdfBytesToBlob,
  ptToIn,
  ptToMm,
  STANDARD_PAGE_SIZES,
} from './pdfHelpers';

/**
 * Convert multiple image files (JPG, PNG, WebP, HEIC, BMP, SVG) into a single PDF.
 */
export async function imagesToPdf(
  files: File[],
  options?: {
    pageSize?: 'fit' | 'A4' | 'Letter';
    orientation?: 'auto' | 'portrait' | 'landscape';
    marginPt?: number;
  }
): Promise<Blob> {
  const out = await PDFDocument.create();
  const pageSize = options?.pageSize ?? 'A4';
  const orientation = options?.orientation ?? 'auto';
  const margin = options?.marginPt ?? 24;

  for (const rawFile of files) {
    let imgBlob: Blob = rawFile;
    const lower = rawFile.name.toLowerCase();
    if (lower.endsWith('.heic') || lower.endsWith('.heif')) {
      const { heicTo } = await import('heic-to');
      imgBlob = await heicTo({ blob: rawFile, type: 'image/jpeg', quality: 0.92 });
    }

    // Decode via Image element & canvas so WebP/SVG/BMP/PNG/JPEG all work uniformly
    const bitmap = await createImageBitmap(imgBlob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d')!;
    const isPng = imgBlob.type === 'image/png' || lower.endsWith('.png') || lower.endsWith('.svg');
    if (!isPng) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();

    const encodedBlob: Blob = await new Promise((resolve) =>
      canvas.toBlob(
        (b) => resolve(b!),
        isPng ? 'image/png' : 'image/jpeg',
        0.92
      )
    );
    const encodedBytes = new Uint8Array(await encodedBlob.arrayBuffer());
    const embedded = isPng
      ? await out.embedPng(encodedBytes)
      : await out.embedJpg(encodedBytes);

    if (pageSize === 'fit') {
      const page = out.addPage([embedded.width, embedded.height]);
      page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
    } else {
      const [stdW, stdH] = STANDARD_PAGE_SIZES[pageSize];
      const imgIsLand = embedded.width > embedded.height;
      const useLand =
        orientation === 'landscape' || (orientation === 'auto' && imgIsLand);
      const pw = useLand ? stdH : stdW;
      const ph = useLand ? stdW : stdH;

      const availW = pw - margin * 2;
      const availH = ph - margin * 2;
      const scale = Math.min(availW / embedded.width, availH / embedded.height);
      const dw = embedded.width * scale;
      const dh = embedded.height * scale;

      const page = out.addPage([pw, ph]);
      page.drawImage(embedded, {
        x: (pw - dw) / 2,
        y: (ph - dh) / 2,
        width: dw,
        height: dh,
      });
    }
  }

  return pdfBytesToBlob(await out.save());
}

/**
 * Convert plain text or Markdown into a cleanly typeset multi-page PDF
 * using high-DPI canvas rendering (full Unicode / Turkish character support!).
 */
export async function textToPdf(
  text: string,
  options?: {
    title?: string;
    fontSize?: number;
    pageSize?: 'A4' | 'Letter';
    isMarkdown?: boolean;
  }
): Promise<Blob> {
  const [pw, ph] = STANDARD_PAGE_SIZES[options?.pageSize ?? 'A4'];
  const fontSize = options?.fontSize ?? 11;
  const scale = 2; // 144 DPI crisp text
  const marginPt = 48;
  const contentW = (pw - marginPt * 2) * scale;
  const contentH = (ph - marginPt * 2) * scale;
  const lineH = fontSize * 1.55 * scale;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;

  interface StyledLine {
    text: string;
    size: number;
    bold: boolean;
    color: string;
    spacingAfter: number;
  }

  const styledLines: StyledLine[] = [];
  const rawLines = text.replace(/\r\n/g, '\n').split('\n');

  for (const raw of rawLines) {
    let lineText = raw;
    let size = fontSize;
    let bold = false;
    let color = '#18181b';
    let spacingAfter = 0;

    if (options?.isMarkdown) {
      if (raw.startsWith('# ')) {
        lineText = raw.slice(2);
        size = fontSize * 1.7;
        bold = true;
        spacingAfter = fontSize * 0.4;
      } else if (raw.startsWith('## ')) {
        lineText = raw.slice(3);
        size = fontSize * 1.35;
        bold = true;
        spacingAfter = fontSize * 0.3;
      } else if (raw.startsWith('### ')) {
        lineText = raw.slice(4);
        size = fontSize * 1.15;
        bold = true;
        spacingAfter = fontSize * 0.2;
      } else if (raw.startsWith('- ') || raw.startsWith('* ')) {
        lineText = `• ${raw.slice(2)}`;
      }
      lineText = lineText.replace(/\*\*(.*?)\*\*/g, '$1').replace(/`(.*?)`/g, '$1');
    }

    if (!lineText.trim()) {
      styledLines.push({ text: '', size, bold: false, color, spacingAfter: 0 });
      continue;
    }

    mctx.font = `${bold ? '700 ' : ''}${size * scale}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
    const words = lineText.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (mctx.measureText(test).width > contentW && current) {
        styledLines.push({ text: current, size, bold, color, spacingAfter: 0 });
        current = word;
      } else {
        current = test;
      }
    }
    if (current) {
      styledLines.push({ text: current, size, bold, color, spacingAfter });
    }
  }

  const out = await PDFDocument.create();
  if (options?.title) out.setTitle(options.title);

  let lineIdx = 0;
  while (lineIdx < styledLines.length || out.getPageCount() === 0) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(pw * scale);
    canvas.height = Math.round(ph * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let y = marginPt * scale;
    const maxY = marginPt * scale + contentH;

    while (lineIdx < styledLines.length) {
      const item = styledLines[lineIdx];
      const itemH = Math.max(lineH, item.size * 1.5 * scale);
      if (y + itemH > maxY && y > marginPt * scale) break;

      if (item.text) {
        ctx.font = `${item.bold ? '700 ' : ''}${item.size * scale}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.fillStyle = item.color;
        ctx.textBaseline = 'top';
        ctx.fillText(item.text, marginPt * scale, y);
      }
      y += itemH + item.spacingAfter * scale;
      lineIdx++;
    }

    const jpgBlob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.94)
    );
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const img = await out.embedJpg(jpgBytes);
    const page = out.addPage([pw, ph]);
    page.drawImage(img, { x: 0, y: 0, width: pw, height: ph });

    if (lineIdx >= styledLines.length) break;
  }

  return pdfBytesToBlob(await out.save());
}

/**
 * Render all (or selected) pages of a PDF to JPG / PNG / WebP images.
 */
export async function pdfToImages(
  bytes: Uint8Array,
  originalName: string,
  options?: {
    format?: 'image/jpeg' | 'image/png' | 'image/webp';
    scale?: number; // 1 = 72dpi, 2 = 144dpi, 3 = 216dpi, 4 = 288dpi
    quality?: number;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<{
  items: { pageNumber: number; dataUrl: string; blob: Blob; filename: string }[];
  zipBlob: Blob;
  zipFilename: string;
}> {
  const format = options?.format ?? 'image/jpeg';
  const scale = options?.scale ?? 2;
  const quality = options?.quality ?? 0.9;
  const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
  const base = baseNameWithoutExt(originalName);

  const pdfjs = await getPdfjs();
  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const zip = new JSZip();
  const items: { pageNumber: number; dataUrl: string; blob: Blob; filename: string }[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const blob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b!), format, quality)
    );
    const filename = `${base}_page_${String(i).padStart(3, '0')}.${ext}`;
    zip.file(filename, blob);
    items.push({
      pageNumber: i,
      dataUrl: canvas.toDataURL('image/jpeg', 0.72),
      blob,
      filename,
    });
    options?.onProgress?.(i, pdf.numPages);
  }

  await pdf.destroy();
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return { items, zipBlob, zipFilename: `${base}_images.zip` };
}

/**
 * Extract text (plain or Markdown) from a PDF page by page.
 */
export async function extractPdfText(
  bytes: Uint8Array,
  mode: 'plain' | 'markdown' = 'plain'
): Promise<{ fullText: string; pages: { pageNumber: number; text: string }[] }> {
  const pdfjs = await getPdfjs();
  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const pages: { pageNumber: number; text: string }[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    let pageText = '';

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        pageText += '\n';
      } else if (pageText && !pageText.endsWith(' ') && !pageText.endsWith('\n')) {
        pageText += ' ';
      }
      pageText += item.str;
      if (y !== null) lastY = y;
    }

    pages.push({ pageNumber: i, text: pageText.trim() });
  }

  await pdf.destroy();

  const fullText =
    mode === 'markdown'
      ? pages.map((p) => `## Page ${p.pageNumber}\n\n${p.text}`).join('\n\n---\n\n')
      : pages.map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`).join('\n\n');

  return { fullText, pages };
}

export interface PageDimensionInfo {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  widthMm: number;
  heightMm: number;
  widthIn: number;
  heightIn: number;
  rotation: number;
  orientation: 'Portrait' | 'Landscape' | 'Square';
  standardMatch: string;
}

export async function inspectPageDimensions(bytes: Uint8Array): Promise<PageDimensionInfo[]> {
  const doc = await loadPdfDocument(bytes);
  return doc.getPages().map((page, idx) => {
    const rot = ((page.getRotation().angle || 0) % 360 + 360) % 360;
    const rawW = page.getWidth();
    const rawH = page.getHeight();
    const isQuarter = rot === 90 || rot === 270;
    const widthPt = Math.round((isQuarter ? rawH : rawW) * 10) / 10;
    const heightPt = Math.round((isQuarter ? rawW : rawH) * 10) / 10;
    const orientation =
      Math.abs(widthPt - heightPt) < 2
        ? 'Square'
        : widthPt > heightPt
          ? 'Landscape'
          : 'Portrait';

    return {
      pageNumber: idx + 1,
      widthPt,
      heightPt,
      widthMm: ptToMm(widthPt),
      heightMm: ptToMm(heightPt),
      widthIn: ptToIn(widthPt),
      heightIn: ptToIn(heightPt),
      rotation: rot,
      orientation,
      standardMatch: matchStandardPaperSize(widthPt, heightPt),
    };
  });
}

/**
 * Password-protect a PDF using @cantoo/pdf-lib's built-in encryption.
 */
export async function protectPdf(
  bytes: Uint8Array,
  options: {
    userPassword: string;
    ownerPassword?: string;
    allowPrinting?: boolean;
    allowCopying?: boolean;
    allowModifying?: boolean;
  }
): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  await doc.encrypt({
    userPassword: options.userPassword,
    ownerPassword: options.ownerPassword || options.userPassword,
    permissions: {
      printing: options.allowPrinting === false ? undefined : 'highResolution',
      copying: options.allowCopying !== false,
      modifying: options.allowModifying !== false,
      annotating: options.allowModifying !== false,
      fillingForms: true,
      contentAccessibility: true,
      documentAssembly: options.allowModifying !== false,
    },
  });
  return pdfBytesToBlob(await doc.save());
}

/**
 * Unlock a password-protected PDF (given the password) and save an unencrypted copy.
 */
export async function unlockPdf(bytes: Uint8Array, password: string): Promise<Blob> {
  const doc = await PDFDocument.load(bytes, { password });
  return pdfBytesToBlob(await doc.save());
}

export interface PdfMetadataInfo {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  pageCount: number;
}

export async function readPdfMetadata(bytes: Uint8Array): Promise<PdfMetadataInfo> {
  const doc = await loadPdfDocument(bytes);
  return {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
    pageCount: doc.getPageCount(),
  };
}

export async function writePdfMetadata(
  bytes: Uint8Array,
  meta: Omit<PdfMetadataInfo, 'pageCount'>
): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  doc.setTitle(meta.title);
  doc.setAuthor(meta.author);
  doc.setSubject(meta.subject);
  doc.setKeywords(
    meta.keywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean)
  );
  doc.setCreator(meta.creator);
  doc.setProducer(meta.producer);
  return pdfBytesToBlob(await doc.save());
}

/**
 * Flatten form fields and/or rasterize all pages to tamper-proof images.
 */
export async function flattenOrRasterizePdf(
  bytes: Uint8Array,
  mode: 'flatten-forms' | 'rasterize',
  dpiScale = 2,
  onProgress?: (done: number, total: number) => void
): Promise<Blob> {
  if (mode === 'flatten-forms') {
    const doc = await loadPdfDocument(bytes);
    try {
      doc.getForm().flatten();
    } catch {
      // No interactive AcroForm present; save cleanly anyway
    }
    return pdfBytesToBlob(await doc.save());
  }

  const pdfjs = await getPdfjs();
  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const out = await PDFDocument.create();

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: dpiScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const jpgBlob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.9)
    );
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const img = await out.embedJpg(jpgBytes);
    const outPage = out.addPage([baseVp.width, baseVp.height]);
    outPage.drawImage(img, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
    onProgress?.(i, pdf.numPages);
  }

  await pdf.destroy();
  return pdfBytesToBlob(await out.save());
}

/**
 * Visual pixel comparison between two PDFs, returning per-page side-by-side + diff images.
 */
export async function compareTwoPdfs(
  bytesA: Uint8Array,
  bytesB: Uint8Array
): Promise<
  {
    pageNumber: number;
    leftUrl: string | null;
    rightUrl: string | null;
    diffUrl: string | null;
    diffPercent: number;
  }[]
> {
  const pdfjs = await getPdfjs();
  const pdfA = await pdfjs.getDocument({ data: bytesA.slice() }).promise;
  const pdfB = await pdfjs.getDocument({ data: bytesB.slice() }).promise;
  const maxPages = Math.max(pdfA.numPages, pdfB.numPages);
  const results = [];

  const renderToCanvas = async (pdf: typeof pdfA, num: number) => {
    const page = await pdf.getPage(num);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(520 / Math.max(base.width, base.height), 1.4);
    const vp = page.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(vp.width));
    c.height = Math.max(1, Math.round(vp.height));
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return c;
  };

  for (let i = 1; i <= maxPages; i++) {
    const cA = i <= pdfA.numPages ? await renderToCanvas(pdfA, i) : null;
    const cB = i <= pdfB.numPages ? await renderToCanvas(pdfB, i) : null;

    let diffUrl: string | null = null;
    let diffPercent = 0;

    if (cA && cB) {
      const w = Math.max(cA.width, cB.width);
      const h = Math.max(cA.height, cB.height);
      const normA = document.createElement('canvas');
      const normB = document.createElement('canvas');
      const diffC = document.createElement('canvas');
      normA.width = normB.width = diffC.width = w;
      normA.height = normB.height = diffC.height = h;

      const ctxA = normA.getContext('2d')!;
      const ctxB = normB.getContext('2d')!;
      const ctxD = diffC.getContext('2d')!;
      ctxA.fillStyle = '#ffffff';
      ctxA.fillRect(0, 0, w, h);
      ctxA.drawImage(cA, 0, 0);
      ctxB.fillStyle = '#ffffff';
      ctxB.fillRect(0, 0, w, h);
      ctxB.drawImage(cB, 0, 0);

      const dA = ctxA.getImageData(0, 0, w, h).data;
      const dB = ctxB.getImageData(0, 0, w, h).data;
      const outImg = ctxD.createImageData(w, h);
      const dO = outImg.data;

      let changed = 0;
      const total = w * h;
      for (let p = 0; p < dA.length; p += 4) {
        const delta =
          Math.abs(dA[p] - dB[p]) +
          Math.abs(dA[p + 1] - dB[p + 1]) +
          Math.abs(dA[p + 2] - dB[p + 2]);
        if (delta > 30) {
          changed++;
          dO[p] = 239; // red highlight
          dO[p + 1] = 68;
          dO[p + 2] = 68;
          dO[p + 3] = 255;
        } else {
          const lum = Math.round((dA[p] + dA[p + 1] + dA[p + 2]) / 3);
          const faded = Math.round(lum * 0.4 + 255 * 0.6);
          dO[p] = dO[p + 1] = dO[p + 2] = faded;
          dO[p + 3] = 255;
        }
      }
      ctxD.putImageData(outImg, 0, 0);
      diffUrl = diffC.toDataURL('image/jpeg', 0.85);
      diffPercent = Math.round((changed / total) * 10000) / 100;
    } else {
      diffPercent = 100;
    }

    results.push({
      pageNumber: i,
      leftUrl: cA ? cA.toDataURL('image/jpeg', 0.82) : null,
      rightUrl: cB ? cB.toDataURL('image/jpeg', 0.82) : null,
      diffUrl,
      diffPercent,
    });
  }

  await pdfA.destroy();
  await pdfB.destroy();
  return results;
}
