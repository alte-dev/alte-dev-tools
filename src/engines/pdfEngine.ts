import { PDFDocument } from '@cantoo/pdf-lib';

export type PdfPreset = 'screen' | 'ebook' | 'printer';

export async function compressPdfFile(
  file: File,
  preset: PdfPreset
): Promise<{ blob: Blob; filename: string; pageCount?: number }> {
  const inputBytes = new Uint8Array(await file.arrayBuffer());

  // Try Ghostscript WASM first for true downsampling & stream compression
  try {
    const createGs = (await import('@okathira/ghostpdl-wasm')).default;
    const gs = await createGs();
    const inPath = '/input.pdf';
    const outPath = '/output.pdf';

    gs.FS.writeFile(inPath, inputBytes);
    const exitCode = gs.callMain([
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.4',
      `-dPDFSETTINGS=/${preset}`,
      '-dNOPAUSE',
      '-dQUIET',
      '-dBATCH',
      `-sOutputFile=${outPath}`,
      inPath,
    ]);

    if (exitCode === 0) {
      const outBytes = gs.FS.readFile(outPath);
      try {
        gs.FS.unlink(inPath);
        gs.FS.unlink(outPath);
      } catch {
        // ignore cleanup errors
      }
      if (outBytes.byteLength > 0) {
        return {
          blob: new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
          filename: file.name,
        };
      }
    }
  } catch {
    // Fallback to pdf-lib structural optimization
  }

  const pdfDoc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const pageCount = pdfDoc.getPageCount();
  const savedBytes = await pdfDoc.save({ useObjectStreams: true });
  return {
    blob: new Blob([savedBytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
    filename: file.name,
    pageCount,
  };
}
