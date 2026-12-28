import { PDFDocument, degrees } from '@cantoo/pdf-lib';
import JSZip from 'jszip';
import {
  baseNameWithoutExt,
  loadPdfDocument,
  pdfBytesToBlob,
  STANDARD_PAGE_SIZES,
} from './pdfHelpers';

export interface MergePageSpec {
  id: string;
  sourceFileId: string; // '__blank__' for blank page
  sourceFileName: string;
  pageIndex: number; // 0-based index in source PDF (-1 for blank)
  rotationDelta: number; // 0, 90, 180, 270 (added on top of native rotation)
  /**
   * Optional per-page target frame override:
   * - 'keep': keep original page dimensions + apply rotationDelta
   * - 'portrait-a4': embed rotated page into a standard portrait A4 sheet (595.28 x 841.89)
   * - 'landscape-a4': embed rotated page into a standard landscape A4 sheet (841.89 x 595.28)
   */
  fitMode?: 'keep' | 'portrait-a4' | 'landscape-a4';
  width: number;
  height: number;
  isLandscape: boolean;
  dataUrl: string;
}

export type GlobalMergeSizeMode = 'original' | 'portrait-a4' | 'landscape-a4';

/**
 * Merges pages according to exact MergePageSpec list, supporting:
 * - arbitrary page ordering across multiple PDFs
 * - per-page rotation (-90/+90/180/270)
 * - blank page insertion
 * - optional uniform print-ready A4 portrait/landscape framing
 */
export async function mergePdfPages(
  sourceFiles: Map<string, Uint8Array>,
  pages: MergePageSpec[],
  options?: {
    globalSizeMode?: GlobalMergeSizeMode;
  }
): Promise<Blob> {
  const outDoc = await PDFDocument.create();
  const loadedDocs = new Map<string, PDFDocument>();
  const globalMode = options?.globalSizeMode ?? 'original';

  for (const [id, bytes] of sourceFiles.entries()) {
    loadedDocs.set(id, await loadPdfDocument(bytes));
  }

  for (const spec of pages) {
    const effectiveFit =
      spec.fitMode && spec.fitMode !== 'keep'
        ? spec.fitMode
        : globalMode === 'original'
          ? 'keep'
          : globalMode;

    if (spec.sourceFileId === '__blank__') {
      const [a4W, a4H] = STANDARD_PAGE_SIZES.A4;
      const isLand = effectiveFit === 'landscape-a4';
      outDoc.addPage(isLand ? [a4H, a4W] : [a4W, a4H]);
      continue;
    }

    const srcDoc = loadedDocs.get(spec.sourceFileId);
    if (!srcDoc) continue;

    if (effectiveFit === 'keep') {
      const [copied] = await outDoc.copyPages(srcDoc, [spec.pageIndex]);
      const currentRot = copied.getRotation().angle;
      const nextRot = ((currentRot + spec.rotationDelta) % 360 + 360) % 360;
      copied.setRotation(degrees(nextRot));
      outDoc.addPage(copied);
    } else {
      // Embed the source page onto a crisp A4 portrait or landscape sheet
      // with the requested rotation applied cleanly so every printer prints identically.
      const [a4W, a4H] = STANDARD_PAGE_SIZES.A4;
      const targetW = effectiveFit === 'portrait-a4' ? a4W : a4H;
      const targetH = effectiveFit === 'portrait-a4' ? a4H : a4W;

      const srcPage = srcDoc.getPage(spec.pageIndex);
      const srcRot = ((srcPage.getRotation().angle || 0) % 360 + 360) % 360;
      const totalRot = ((srcRot + spec.rotationDelta) % 360 + 360) % 360;

      // Embed the raw source page (unrotated mediaBox)
      const [embedded] = await outDoc.embedPdf(srcDoc, [spec.pageIndex]);
      const embW = embedded.width;
      const embH = embedded.height;

      const isQuarterTurn = totalRot === 90 || totalRot === 270;
      const rotatedW = isQuarterTurn ? embH : embW;
      const rotatedH = isQuarterTurn ? embW : embH;

      const scale = Math.min(targetW / rotatedW, targetH / rotatedH);
      const drawW = embW * scale;
      const drawH = embH * scale;

      const newPage = outDoc.addPage([targetW, targetH]);

      // Compute anchor point (x, y) in PDF coordinates (bottom-left origin) so
      // the rotated rectangle is centered on [targetW, targetH].
      // Note: pdf-lib rotates counter-clockwise for positive degrees, whereas
      // PDF /Rotate is clockwise. So clockwise totalRot = -totalRot in drawPage.
      const ccwAngle = (360 - totalRot) % 360;
      let x = (targetW - drawW) / 2;
      let y = (targetH - drawH) / 2;

      if (ccwAngle === 90) {
        // After +90° CCW, width extends left (-drawH) and height extends up (+drawW)
        x = (targetW + drawH) / 2;
        y = (targetH - drawW) / 2;
      } else if (ccwAngle === 180) {
        x = (targetW + drawW) / 2;
        y = (targetH + drawH) / 2;
      } else if (ccwAngle === 270) {
        x = (targetW - drawH) / 2;
        y = (targetH + drawW) / 2;
      }

      newPage.drawPage(embedded, {
        x,
        y,
        xScale: scale,
        yScale: scale,
        rotate: degrees(ccwAngle),
      });
    }
  }

  const outBytes = await outDoc.save();
  return pdfBytesToBlob(outBytes);
}

/**
 * Simple file-order merge for File Mode.
 */
export async function mergePdfFiles(files: File[]): Promise<Blob> {
  const outDoc = await PDFDocument.create();
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const src = await loadPdfDocument(bytes);
    const copied = await outDoc.copyPages(src, src.getPageIndices());
    for (const p of copied) outDoc.addPage(p);
  }
  return pdfBytesToBlob(await outDoc.save());
}

/**
 * Split a PDF by explicit page groups (each group -> separate PDF), returning
 * a single Blob if 1 group or a ZIP Blob if multiple groups.
 */
export async function splitPdfByGroups(
  bytes: Uint8Array,
  originalName: string,
  groups: number[][]
): Promise<{ blob: Blob; filename: string; count: number }> {
  const src = await loadPdfDocument(bytes);
  const base = baseNameWithoutExt(originalName);

  if (groups.length === 1) {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, groups[0]);
    copied.forEach((p) => out.addPage(p));
    return {
      blob: pdfBytesToBlob(await out.save()),
      filename: `${base}_split.pdf`,
      count: 1,
    };
  }

  const zip = new JSZip();
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    if (group.length === 0) continue;
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, group);
    copied.forEach((p) => out.addPage(p));
    const saved = await out.save();
    zip.file(`${base}_part_${String(i + 1).padStart(2, '0')}.pdf`, saved);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return {
    blob: zipBlob,
    filename: `${base}_split.zip`,
    count: groups.length,
  };
}

/**
 * Rotate specific pages (or all pages) by delta degrees.
 */
export async function rotatePdfPages(
  bytes: Uint8Array,
  rotationsByPageIndex: Map<number, number>
): Promise<Blob> {
  const doc = await loadPdfDocument(bytes);
  const pages = doc.getPages();
  pages.forEach((page, idx) => {
    const delta = rotationsByPageIndex.get(idx) ?? 0;
    if (delta !== 0) {
      const curr = page.getRotation().angle;
      page.setRotation(degrees(((curr + delta) % 360 + 360) % 360));
    }
  });
  return pdfBytesToBlob(await doc.save());
}

/**
 * Reverse page order of a PDF.
 */
export async function reversePdfPages(bytes: Uint8Array): Promise<Blob> {
  const src = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  const indices = src.getPageIndices().reverse();
  const copied = await out.copyPages(src, indices);
  copied.forEach((p) => out.addPage(p));
  return pdfBytesToBlob(await out.save());
}

/**
 * Insert blank pages into a PDF.
 */
export async function addBlankPages(
  bytes: Uint8Array,
  mode: 'start' | 'end' | 'after-every' | 'at-position',
  options?: { position?: number; count?: number; sizeKey?: string }
): Promise<Blob> {
  const src = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  const total = src.getPageCount();
  const count = Math.max(1, options?.count ?? 1);

  const firstPage = total > 0 ? src.getPage(0) : null;
  const fallbackSize: [number, number] = firstPage
    ? [firstPage.getWidth(), firstPage.getHeight()]
    : STANDARD_PAGE_SIZES.A4;
  const blankSize: [number, number] =
    options?.sizeKey && STANDARD_PAGE_SIZES[options.sizeKey]
      ? STANDARD_PAGE_SIZES[options.sizeKey]
      : fallbackSize;

  const insertBlanks = () => {
    for (let i = 0; i < count; i++) out.addPage(blankSize);
  };

  if (mode === 'start') {
    insertBlanks();
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
  } else if (mode === 'end') {
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((p) => out.addPage(p));
    insertBlanks();
  } else if (mode === 'after-every') {
    for (let i = 0; i < total; i++) {
      const [p] = await out.copyPages(src, [i]);
      out.addPage(p);
      insertBlanks();
    }
  } else {
    const pos = Math.max(0, Math.min(total, options?.position ?? total));
    for (let i = 0; i < total; i++) {
      if (i === pos) insertBlanks();
      const [p] = await out.copyPages(src, [i]);
      out.addPage(p);
    }
    if (pos >= total) insertBlanks();
  }

  return pdfBytesToBlob(await out.save());
}

/**
 * Alternate & Mix (Duplex Collate): interleave pages from PDF A and PDF B,
 * optionally reversing PDF B (classic duplex scanner workflow).
 */
export async function alternateMixPdfs(
  bytesA: Uint8Array,
  bytesB: Uint8Array,
  reverseB = false
): Promise<Blob> {
  const docA = await loadPdfDocument(bytesA);
  const docB = await loadPdfDocument(bytesB);
  const out = await PDFDocument.create();

  const indicesA = docA.getPageIndices();
  const indicesB = reverseB ? docB.getPageIndices().reverse() : docB.getPageIndices();
  const maxLen = Math.max(indicesA.length, indicesB.length);

  for (let i = 0; i < maxLen; i++) {
    if (i < indicesA.length) {
      const [p] = await out.copyPages(docA, [indicesA[i]]);
      out.addPage(p);
    }
    if (i < indicesB.length) {
      const [p] = await out.copyPages(docB, [indicesB[i]]);
      out.addPage(p);
    }
  }

  return pdfBytesToBlob(await out.save());
}

/**
 * N-Up PDF: place 2, 4, 6, or 9 pages per sheet.
 */
export async function nUpPdf(
  bytes: Uint8Array,
  perSheet: 2 | 4 | 6 | 9,
  options?: {
    orientation?: 'portrait' | 'landscape';
    margin?: number;
    drawBorder?: boolean;
  }
): Promise<Blob> {
  const src = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  const total = src.getPageCount();
  const margin = options?.margin ?? 18;

  const [a4W, a4H] = STANDARD_PAGE_SIZES.A4;
  const orientation = options?.orientation ?? (perSheet === 2 || perSheet === 6 ? 'landscape' : 'portrait');
  const sheetW = orientation === 'landscape' ? a4H : a4W;
  const sheetH = orientation === 'landscape' ? a4W : a4H;

  const gridMap: Record<2 | 4 | 6 | 9, [number, number]> = {
    2: orientation === 'landscape' ? [2, 1] : [1, 2],
    4: [2, 2],
    6: orientation === 'landscape' ? [3, 2] : [2, 3],
    9: [3, 3],
  };
  const [cols, rows] = gridMap[perSheet];
  const cellW = (sheetW - margin * (cols + 1)) / cols;
  const cellH = (sheetH - margin * (rows + 1)) / rows;

  const embeddedPages = await out.embedPdf(src, src.getPageIndices());

  for (let start = 0; start < total; start += perSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    for (let slot = 0; slot < perSheet; slot++) {
      const idx = start + slot;
      if (idx >= total) break;
      const emb = embeddedPages[idx];
      const col = slot % cols;
      const row = Math.floor(slot / cols);

      const scale = Math.min(cellW / emb.width, cellH / emb.height);
      const drawW = emb.width * scale;
      const drawH = emb.height * scale;

      const cellX = margin + col * (cellW + margin);
      const cellY = sheetH - margin - (row + 1) * cellH - row * margin;

      sheet.drawPage(emb, {
        x: cellX + (cellW - drawW) / 2,
        y: cellY + (cellH - drawH) / 2,
        xScale: scale,
        yScale: scale,
      });
    }
  }

  return pdfBytesToBlob(await out.save());
}

/**
 * Booklet PDF: saddle-stitch imposition (pads to multiple of 4, places 2-up on landscape A4).
 */
export async function bookletPdf(bytes: Uint8Array): Promise<Blob> {
  const src = await loadPdfDocument(bytes);
  const total = src.getPageCount();
  const paddedTotal = Math.ceil(total / 4) * 4;

  const out = await PDFDocument.create();
  const embedded = await out.embedPdf(src, src.getPageIndices());

  const [a4W, a4H] = STANDARD_PAGE_SIZES.A4;
  const sheetW = a4H; // landscape
  const sheetH = a4W;
  const halfW = sheetW / 2;

  const drawSlot = (sheet: ReturnType<PDFDocument['addPage']>, pageNum1Based: number, isRight: boolean) => {
    if (pageNum1Based > total) return; // blank padding page
    const emb = embedded[pageNum1Based - 1];
    const scale = Math.min(halfW / emb.width, sheetH / emb.height);
    const drawW = emb.width * scale;
    const drawH = emb.height * scale;
    const offsetX = isRight ? halfW : 0;
    sheet.drawPage(emb, {
      x: offsetX + (halfW - drawW) / 2,
      y: (sheetH - drawH) / 2,
      xScale: scale,
      yScale: scale,
    });
  };

  const numSheets = paddedTotal / 4;
  for (let s = 0; s < numSheets; s++) {
    // Front of sheet: [paddedTotal - 2*s, 2*s + 1]
    const front = out.addPage([sheetW, sheetH]);
    drawSlot(front, paddedTotal - 2 * s, false);
    drawSlot(front, 2 * s + 1, true);

    // Back of sheet: [2*s + 2, paddedTotal - 2*s - 1]
    const back = out.addPage([sheetW, sheetH]);
    drawSlot(back, 2 * s + 2, false);
    drawSlot(back, paddedTotal - 2 * s - 1, true);
  }

  return pdfBytesToBlob(await out.save());
}

/**
 * Combine all PDF pages vertically into a single continuous page.
 */
export async function combineToSinglePage(bytes: Uint8Array, gap = 0): Promise<Blob> {
  const src = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  const embedded = await out.embedPdf(src, src.getPageIndices());

  const maxW = Math.max(...embedded.map((e) => e.width), 595.28);
  const totalH = embedded.reduce((acc, e) => acc + e.height, 0) + gap * Math.max(0, embedded.length - 1);

  const page = out.addPage([maxW, totalH]);
  let cursorY = totalH;
  for (const emb of embedded) {
    cursorY -= emb.height;
    page.drawPage(emb, {
      x: (maxW - emb.width) / 2,
      y: cursorY,
    });
    cursorY -= gap;
  }

  return pdfBytesToBlob(await out.save());
}

/**
 * Divide / Posterize each page into cols x rows tiles (e.g., 2x1 for book spreads, 2x2 for posters).
 */
export async function dividePagesPdf(
  bytes: Uint8Array,
  cols: number,
  rows: number
): Promise<Blob> {
  const src = await loadPdfDocument(bytes);
  const out = await PDFDocument.create();
  const embedded = await out.embedPdf(src, src.getPageIndices());

  for (const emb of embedded) {
    const tileW = emb.width / cols;
    const tileH = emb.height / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const page = out.addPage([tileW, tileH]);
        // Shift the embedded page so the desired tile lands inside [0..tileW, 0..tileH]
        const x = -c * tileW;
        const y = -(rows - 1 - r) * tileH;
        page.drawPage(emb, { x, y });
      }
    }
  }

  return pdfBytesToBlob(await out.save());
}
