import { PDFDocument, StandardFonts, degrees, rgb } from '@cantoo/pdf-lib';
import {
  getPdfjs,
  loadPdfDocument,
  pdfBytesToBlob,
  STANDARD_PAGE_SIZES,
} from './pdfHelpers';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16) || 0;
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function toRoman(num: number): string {
  const map: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

/**
 * Checks if a string contains characters outside WinAnsi (e.g. Turkish ğ, ş, ı, İ).
 */
function hasNonWinAnsi(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code > 255) return true;
  }
  return false;
}

/**
 * Renders arbitrary Unicode text (including Turkish characters) to a crisp transparent PNG
 * so it can be embedded cleanly into PDFs without WinAnsi encoding errors.
 */
function renderUnicodeTextToPng(
  text: string,
  options: { fontSize: number; color: string; bold?: boolean }
): { pngBytes: Uint8Array; widthPt: number; heightPt: number } {
  const scale = 3;
  const font = `${options.bold ? '600 ' : ''}${options.fontSize * scale}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = font;
  const metrics = mctx.measureText(text);
  const w = Math.max(4, Math.ceil(metrics.width) + 8 * scale);
  const h = Math.max(4, Math.ceil(options.fontSize * 1.45 * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  ctx.fillStyle = options.color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, w / 2, h / 2);

  const dataUrl = canvas.toDataURL('image/png');
  const bin = atob(dataUrl.split(',')[1]);
  const pngBytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) pngBytes[i] = bin.charCodeAt(i);

  return { pngBytes, widthPt: w / scale, heightPt: h / scale };
}

export interface WatermarkOptions {
  type: 'text' | 'image';
  text?: string;
  imageBytes?: Uint8Array;
  imageMime?: string;
  fontSize?: number;
  color?: string;
  opacity?: number; // 0.05..1
  rotation?: number; // degrees
  position?: 'center' | 'tiled' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  imageScale?: number; // 0.1..1
}

export async function addWatermarkPdf(
  bytes: Uint8Array,
  opts: WatermarkOptions
): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  const pages = doc.getPages();
  const opacity = opts.opacity ?? 0.25;
  const rotation = opts.rotation ?? -45;
  const pos = opts.position ?? 'center';

  if (opts.type === 'image' && opts.imageBytes) {
    const isPng = opts.imageMime?.includes('png');
    const img = isPng
      ? await doc.embedPng(opts.imageBytes)
      : await doc.embedJpg(opts.imageBytes);
    const scale = opts.imageScale ?? 0.35;

    for (const page of pages) {
      const { width, height } = page.getSize();
      const targetW = width * scale;
      const ratio = img.height / img.width;
      const targetH = targetW * ratio;

      if (pos === 'tiled') {
        const stepX = Math.max(targetW * 1.6, 160);
        const stepY = Math.max(targetH * 1.8, 160);
        for (let x = 20; x < width; x += stepX) {
          for (let y = 20; y < height; y += stepY) {
            page.drawImage(img, {
              x,
              y,
              width: targetW,
              height: targetH,
              opacity,
              rotate: degrees(rotation),
            });
          }
        }
      } else {
        const coords = computeAnchor(pos, width, height, targetW, targetH, 36);
        page.drawImage(img, {
          x: coords.x,
          y: coords.y,
          width: targetW,
          height: targetH,
          opacity,
          rotate: degrees(rotation),
        });
      }
    }
  } else {
    const text = (opts.text || 'CONFIDENTIAL').trim();
    const fontSize = opts.fontSize ?? 48;
    const colorHex = opts.color ?? '#ef4444';
    const useCanvas = hasNonWinAnsi(text);

    if (useCanvas) {
      const { pngBytes, widthPt, heightPt } = renderUnicodeTextToPng(text, {
        fontSize,
        color: colorHex,
        bold: true,
      });
      const img = await doc.embedPng(pngBytes);
      for (const page of pages) {
        const { width, height } = page.getSize();
        if (pos === 'tiled') {
          const stepX = Math.max(widthPt * 1.4, 220);
          const stepY = Math.max(heightPt * 3.0, 180);
          for (let x = 20; x < width; x += stepX) {
            for (let y = 20; y < height; y += stepY) {
              page.drawImage(img, {
                x,
                y,
                width: widthPt,
                height: heightPt,
                opacity,
                rotate: degrees(rotation),
              });
            }
          }
        } else {
          const coords = computeAnchor(pos, width, height, widthPt, heightPt, 36);
          page.drawImage(img, {
            x: coords.x,
            y: coords.y,
            width: widthPt,
            height: heightPt,
            opacity,
            rotate: degrees(rotation),
          });
        }
      }
    } else {
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const { r, g, b } = hexToRgb(colorHex);
      const textW = font.widthOfTextAtSize(text, fontSize);
      const textH = fontSize;

      for (const page of pages) {
        const { width, height } = page.getSize();
        if (pos === 'tiled') {
          const stepX = Math.max(textW * 1.4, 220);
          const stepY = Math.max(textH * 3.5, 180);
          for (let x = 20; x < width; x += stepX) {
            for (let y = 20; y < height; y += stepY) {
              page.drawText(text, {
                x,
                y,
                size: fontSize,
                font,
                color: rgb(r, g, b),
                opacity,
                rotate: degrees(rotation),
              });
            }
          }
        } else {
          const coords = computeAnchor(pos, width, height, textW, textH, 36);
          page.drawText(text, {
            x: coords.x,
            y: coords.y,
            size: fontSize,
            font,
            color: rgb(r, g, b),
            opacity,
            rotate: degrees(rotation),
          });
        }
      }
    }
  }

  return pdfBytesToBlob(await doc.save());
}

function computeAnchor(
  pos: string,
  pageW: number,
  pageH: number,
  itemW: number,
  itemH: number,
  margin: number
): { x: number; y: number } {
  switch (pos) {
    case 'top-left':
      return { x: margin, y: pageH - margin - itemH };
    case 'top-right':
      return { x: pageW - margin - itemW, y: pageH - margin - itemH };
    case 'bottom-left':
      return { x: margin, y: margin };
    case 'bottom-right':
      return { x: pageW - margin - itemW, y: margin };
    default:
      return { x: (pageW - itemW) / 2, y: (pageH - itemH) / 2 };
  }
}

export interface PageNumbersOptions {
  position: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right' | 'top-left';
  format: 'number' | 'of-total' | 'page-n' | 'roman';
  startNumber: number;
  fontSize: number;
  margin: number;
  color: string;
  skipFirst?: boolean;
}

export async function addPageNumbersPdf(
  bytes: Uint8Array,
  opts: PageNumbersOptions
): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const { r, g, b } = hexToRgb(opts.color || '#333333');

  for (let i = 0; i < total; i++) {
    if (opts.skipFirst && i === 0) continue;
    const page = pages[i];
    const { width, height } = page.getSize();
    const num = opts.startNumber + i;

    let label = String(num);
    if (opts.format === 'of-total') label = `${num} / ${total + opts.startNumber - 1}`;
    else if (opts.format === 'page-n') label = `Page ${num}`;
    else if (opts.format === 'roman') label = toRoman(num);

    const textW = font.widthOfTextAtSize(label, opts.fontSize);
    const isTop = opts.position.startsWith('top');
    const y = isTop ? height - opts.margin - opts.fontSize : opts.margin;
    let x = (width - textW) / 2;
    if (opts.position.endsWith('left')) x = opts.margin;
    else if (opts.position.endsWith('right')) x = width - opts.margin - textW;

    page.drawText(label, {
      x,
      y,
      size: opts.fontSize,
      font,
      color: rgb(r, g, b),
    });
  }

  return pdfBytesToBlob(await doc.save());
}

export interface HeaderFooterOptions {
  headerLeft?: string;
  headerCenter?: string;
  headerRight?: string;
  footerLeft?: string;
  footerCenter?: string;
  footerRight?: string;
  fontSize: number;
  margin: number;
  color: string;
  skipFirst?: boolean;
}

export async function addHeaderFooterPdf(
  bytes: Uint8Array,
  opts: HeaderFooterOptions
): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const { r, g, b } = hexToRgb(opts.color || '#333333');

  const expand = (tpl: string | undefined, idx: number) =>
    (tpl || '')
      .replace(/\{page\}/g, String(idx + 1))
      .replace(/\{total\}/g, String(total))
      .trim();

  const drawSlot = async (
    page: ReturnType<PDFDocument['getPage']>,
    text: string,
    align: 'left' | 'center' | 'right',
    isTop: boolean
  ) => {
    if (!text) return;
    const { width, height } = page.getSize();
    const y = isTop ? height - opts.margin - opts.fontSize : opts.margin;

    if (hasNonWinAnsi(text)) {
      const { pngBytes, widthPt, heightPt } = renderUnicodeTextToPng(text, {
        fontSize: opts.fontSize,
        color: opts.color || '#333333',
      });
      const img = await doc.embedPng(pngBytes);
      let x = (width - widthPt) / 2;
      if (align === 'left') x = opts.margin;
      else if (align === 'right') x = width - opts.margin - widthPt;
      page.drawImage(img, { x, y: y - heightPt * 0.15, width: widthPt, height: heightPt });
    } else {
      const textW = font.widthOfTextAtSize(text, opts.fontSize);
      let x = (width - textW) / 2;
      if (align === 'left') x = opts.margin;
      else if (align === 'right') x = width - opts.margin - textW;
      page.drawText(text, { x, y, size: opts.fontSize, font, color: rgb(r, g, b) });
    }
  };

  for (let i = 0; i < total; i++) {
    if (opts.skipFirst && i === 0) continue;
    const page = pages[i];
    await drawSlot(page, expand(opts.headerLeft, i), 'left', true);
    await drawSlot(page, expand(opts.headerCenter, i), 'center', true);
    await drawSlot(page, expand(opts.headerRight, i), 'right', true);
    await drawSlot(page, expand(opts.footerLeft, i), 'left', false);
    await drawSlot(page, expand(opts.footerCenter, i), 'center', false);
    await drawSlot(page, expand(opts.footerRight, i), 'right', false);
  }

  return pdfBytesToBlob(await doc.save());
}

/**
 * Crop margins (in percent 0..45) from every page.
 */
export async function cropPdfPages(
  bytes: Uint8Array,
  marginsPct: { top: number; right: number; bottom: number; left: number }
): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const l = (width * Math.max(0, Math.min(45, marginsPct.left))) / 100;
    const r = (width * Math.max(0, Math.min(45, marginsPct.right))) / 100;
    const t = (height * Math.max(0, Math.min(45, marginsPct.top))) / 100;
    const b = (height * Math.max(0, Math.min(45, marginsPct.bottom))) / 100;
    const newW = Math.max(20, width - l - r);
    const newH = Math.max(20, height - t - b);
    page.setCropBox(l, b, newW, newH);
    page.setMediaBox(l, b, newW, newH);
  }
  return pdfBytesToBlob(await doc.save());
}

/**
 * Place a PNG signature image on a specific page (or all pages) at normalized (0..1) coordinates.
 */
export async function signPdfDocument(
  bytes: Uint8Array,
  signaturePngBytes: Uint8Array,
  placement: {
    pageIndex: number; // -1 for all pages
    xPct: number; // 0..1 from left
    yPct: number; // 0..1 from top
    widthPct: number; // 0.05..0.8 of page width
  }
): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  const sigImg = await doc.embedPng(signaturePngBytes);
  const aspect = sigImg.height / sigImg.width;
  const pages = doc.getPages();

  const targets =
    placement.pageIndex === -1
      ? pages
      : pages[placement.pageIndex]
        ? [pages[placement.pageIndex]]
        : [];

  for (const page of targets) {
    const { width, height } = page.getSize();
    const drawW = width * placement.widthPct;
    const drawH = drawW * aspect;
    const x = width * placement.xPct - drawW / 2;
    const y = height * (1 - placement.yPct) - drawH / 2;
    page.drawImage(sigImg, {
      x: Math.max(0, Math.min(width - drawW, x)),
      y: Math.max(0, Math.min(height - drawH, y)),
      width: drawW,
      height: drawH,
    });
  }

  return pdfBytesToBlob(await doc.save());
}

/**
 * Standardize all pages to a uniform target paper size & orientation.
 */
export async function fixPageSizePdf(
  bytes: Uint8Array,
  sizeKey: 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal',
  orientation: 'portrait' | 'landscape' | 'auto-rotate-portrait'
): Promise<Blob> {
  const src = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  const [stdW, stdH] = STANDARD_PAGE_SIZES[sizeKey];
  const embedded = await out.embedPdf(src, src.getPageIndices());

  for (let i = 0; i < embedded.length; i++) {
    const emb = embedded[i];
    const srcPage = src.getPage(i);
    const srcRot = ((srcPage.getRotation().angle || 0) % 360 + 360) % 360;
    const isSrcQuarter = srcRot === 90 || srcRot === 270;
    const effW = isSrcQuarter ? emb.height : emb.width;
    const effH = isSrcQuarter ? emb.width : emb.height;
    const isLand = effW > effH + 1;

    const targetW = orientation === 'landscape' ? stdH : stdW;
    const targetH = orientation === 'landscape' ? stdW : stdH;

    // If auto-rotate-portrait and page is landscape, rotate +90 deg so it fills portrait sheet!
    const extraRot = orientation === 'auto-rotate-portrait' && isLand ? 90 : 0;
    const totalRot = ((srcRot + extraRot) % 360 + 360) % 360;
    const isQuarter = totalRot === 90 || totalRot === 270;
    const rotW = isQuarter ? emb.height : emb.width;
    const rotH = isQuarter ? emb.width : emb.height;

    const scale = Math.min(targetW / rotW, targetH / rotH);
    const drawW = emb.width * scale;
    const drawH = emb.height * scale;

    const page = out.addPage([targetW, targetH]);
    const ccw = (360 - totalRot) % 360;
    let x = (targetW - drawW) / 2;
    let y = (targetH - drawH) / 2;
    if (ccw === 90) {
      x = (targetW + drawH) / 2;
      y = (targetH - drawW) / 2;
    } else if (ccw === 180) {
      x = (targetW + drawW) / 2;
      y = (targetH + drawH) / 2;
    } else if (ccw === 270) {
      x = (targetW - drawH) / 2;
      y = (targetH + drawW) / 2;
    }

    page.drawPage(emb, { x, y, xScale: scale, yScale: scale, rotate: degrees(ccw) });
  }

  return pdfBytesToBlob(await out.save());
}

/**
 * Pixel-level visual filters (Invert Colors, Greyscale, Scanner Effect)
 * rendered via pdf.js canvas and re-packed cleanly into a PDF.
 */
export async function applyVisualFilterPdf(
  bytes: Uint8Array,
  filter: 'invert' | 'greyscale' | 'scanner',
  options?: {
    dpiScale?: number;
    scannerContrast?: number;
    scannerTilt?: boolean;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<Blob> {
  const pdfjs = await getPdfjs();
  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const out = await PDFDocument.create();
  const scale = options?.dpiScale ?? 2.0;

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;

    if (filter === 'invert') {
      for (let p = 0; p < d.length; p += 4) {
        d[p] = 255 - d[p];
        d[p + 1] = 255 - d[p + 1];
        d[p + 2] = 255 - d[p + 2];
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (filter === 'greyscale') {
      for (let p = 0; p < d.length; p += 4) {
        const lum = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
        d[p] = d[p + 1] = d[p + 2] = lum;
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (filter === 'scanner') {
      const contrast = options?.scannerContrast ?? 1.25;
      for (let p = 0; p < d.length; p += 4) {
        const lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
        // Slight paper noise + contrast boost
        const noise = (Math.random() - 0.5) * 14;
        let val = (lum - 128) * contrast + 128 + noise;
        val = Math.max(0, Math.min(252, val));
        // Subtle warm paper tint
        d[p] = val;
        d[p + 1] = Math.max(0, val - 2);
        d[p + 2] = Math.max(0, val - 6);
      }
      ctx.putImageData(imgData, 0, 0);

      if (options?.scannerTilt !== false) {
        const tilted = document.createElement('canvas');
        tilted.width = canvas.width;
        tilted.height = canvas.height;
        const tctx = tilted.getContext('2d')!;
        tctx.fillStyle = '#f8f6f0';
        tctx.fillRect(0, 0, tilted.width, tilted.height);
        const angle = ((Math.random() - 0.5) * 1.4 * Math.PI) / 180;
        tctx.translate(tilted.width / 2, tilted.height / 2);
        tctx.rotate(angle);
        tctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(tilted, 0, 0);
      }
    }

    const jpgBlob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.88)
    );
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const jpgImg = await out.embedJpg(jpgBytes);
    const outPage = out.addPage([baseVp.width, baseVp.height]);
    outPage.drawImage(jpgImg, {
      x: 0,
      y: 0,
      width: baseVp.width,
      height: baseVp.height,
    });

    options?.onProgress?.(i, pdf.numPages);
  }

  await pdf.destroy();
  return pdfBytesToBlob(await out.save());
}

/**
 * Detect blank or near-blank pages by sampling pixel variance.
 * Returns 0-based indices of pages whose non-white pixel ratio is below thresholdPct.
 */
export async function detectBlankPages(
  bytes: Uint8Array,
  thresholdPct = 0.5
): Promise<{ blankIndices: number[]; totalPages: number }> {
  const pdfjs = await getPdfjs();
  const pdf = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const blankIndices: number[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 0.4 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(vp.width));
    canvas.height = Math.max(1, Math.round(vp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const totalPixels = canvas.width * canvas.height;
    let darkPixels = 0;
    for (let p = 0; p < data.length; p += 4) {
      if (data[p] < 245 || data[p + 1] < 245 || data[p + 2] < 245) {
        darkPixels++;
      }
    }
    const nonWhitePct = (darkPixels / totalPixels) * 100;
    if (nonWhitePct <= thresholdPct) {
      blankIndices.push(i - 1);
    }
  }

  await pdf.destroy();
  return { blankIndices, totalPages: pdf.numPages };
}
