import { useEffect, useRef, useState } from 'react';
import { Download, Eraser, Loader2, Sparkles } from 'lucide-react';
import { DropZone } from '../DropZone';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  baseNameWithoutExt,
  downloadBlob,
  renderPdfPageToCanvas,
} from '../../engines/pdfToolkit/pdfHelpers';
import {
  addHeaderFooterPdf,
  addPageNumbersPdf,
  addWatermarkPdf,
  applyVisualFilterPdf,
  cropPdfPages,
  detectBlankPages,
  fixPageSizePdf,
  signPdfDocument,
} from '../../engines/pdfToolkit/editAnnotate';
import { splitPdfByGroups } from '../../engines/pdfToolkit/mergeOrganize';

interface EditToolsProps {
  toolId: string;
}

export function EditTools({ toolId }: EditToolsProps) {
  const { lang } = useLanguage();
  const isTr = lang === 'tr';

  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Watermark state
  const [wmType, setWmType] = useState<'text' | 'image'>('text');
  const [wmText, setWmText] = useState('GİZLİ / CONFIDENTIAL');
  const [wmSize, setWmSize] = useState(46);
  const [wmColor, setWmColor] = useState('#ef4444');
  const [wmOpacity, setWmOpacity] = useState(0.25);
  const [wmAngle, setWmAngle] = useState(-45);
  const [wmPos, setWmPos] = useState<'center' | 'tiled' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'>('center');
  const [wmImgBytes, setWmImgBytes] = useState<Uint8Array | null>(null);
  const [wmImgMime, setWmImgMime] = useState<string>('image/png');

  // Page Numbers state
  const [pnPos, setPnPos] = useState<'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right' | 'top-left'>('bottom-center');
  const [pnFormat, setPnFormat] = useState<'number' | 'of-total' | 'page-n' | 'roman'>('of-total');
  const [pnStart, setPnStart] = useState(1);
  const [pnSize, setPnSize] = useState(11);
  const [pnSkipFirst, setPnSkipFirst] = useState(false);

  // Header & Footer state
  const [hLeft, setHLeft] = useState('');
  const [hCenter, setHCenter] = useState('');
  const [hRight, setHRight] = useState('');
  const [fLeft, setFLeft] = useState('');
  const [fCenter, setFCenter] = useState('{page} / {total}');
  const [fRight, setFRight] = useState('');

  // Crop state (%)
  const [cropTop, setCropTop] = useState(5);
  const [cropRight, setCropRight] = useState(5);
  const [cropBottom, setCropBottom] = useState(5);
  const [cropLeft, setCropLeft] = useState(5);

  // Sign state
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [sigMode, setSigMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [sigTyped, setSigTyped] = useState('Umut Demir');
  const [sigUploadedBytes, setSigUploadedBytes] = useState<Uint8Array | null>(null);
  const [sigPageIdx, setSigPageIdx] = useState(0); // -1 = all
  const [sigX, setSigX] = useState(0.75);
  const [sigY, setSigY] = useState(0.85);
  const [sigWidth, setSigWidth] = useState(0.25);

  // Fix Page Size state
  const [targetSize, setTargetSize] = useState<'A4' | 'A3' | 'A5' | 'Letter' | 'Legal'>('A4');
  const [targetOrient, setTargetOrient] = useState<'portrait' | 'landscape' | 'auto-rotate-portrait'>('auto-rotate-portrait');

  // Remove Blank Pages state
  const [blankThreshold, setBlankThreshold] = useState(0.5);
  const [detectedBlanks, setDetectedBlanks] = useState<number[] | null>(null);

  const handleFile = async (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    const b = new Uint8Array(await f.arrayBuffer());
    setFile(f);
    setBytes(b);
    setError(null);
    setDetectedBlanks(null);

    try {
      const { loadPdfDocument } = await import('../../engines/pdfToolkit/pdfHelpers');
      const doc = await loadPdfDocument(b);
      setPageCount(doc.getPageCount());
      if (toolId === 'crop-pdf' || toolId === 'sign-pdf') {
        const { canvas } = await renderPdfPageToCanvas(b, 0, 1.2);
        setPreviewUrl(canvas.toDataURL('image/jpeg', 0.85));
      }
    } catch {
      // ignore preview error
    }
  };

  useEffect(() => {
    if (toolId === 'sign-pdf' && bytes && sigPageIdx >= 0) {
      renderPdfPageToCanvas(bytes, sigPageIdx, 1.2)
        .then(({ canvas }) => setPreviewUrl(canvas.toDataURL('image/jpeg', 0.85)))
        .catch(() => {});
    }
  }, [sigPageIdx, bytes, toolId]);

  const clearSignature = () => {
    const c = sigCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
  };

  const getSignaturePngBytes = async (): Promise<Uint8Array> => {
    if (sigMode === 'upload' && sigUploadedBytes) return sigUploadedBytes;
    if (sigMode === 'type') {
      const c = document.createElement('canvas');
      c.width = 500;
      c.height = 160;
      const ctx = c.getContext('2d')!;
      ctx.font = 'italic 64px Georgia, "Times New Roman", serif';
      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(sigTyped || 'Signature', 250, 80);
      const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), 'image/png'));
      return new Uint8Array(await blob.arrayBuffer());
    }
    const c = sigCanvasRef.current!;
    const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  };

  const handleScanBlanks = async () => {
    if (!bytes) return;
    setProcessing(true);
    try {
      const res = await detectBlankPages(bytes, blankThreshold);
      setDetectedBlanks(res.blankIndices);
      setPageCount(res.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleExecute = async () => {
    if (!bytes || !file) return;
    setProcessing(true);
    setProgress(null);
    setError(null);
    const base = baseNameWithoutExt(file.name);

    try {
      if (toolId === 'add-watermark') {
        const blob = await addWatermarkPdf(bytes, {
          type: wmType,
          text: wmText,
          fontSize: wmSize,
          color: wmColor,
          opacity: wmOpacity,
          rotation: wmAngle,
          position: wmPos,
          imageBytes: wmImgBytes || undefined,
          imageMime: wmImgMime,
        });
        downloadBlob(blob, `${base}_watermarked.pdf`);
      } else if (toolId === 'page-numbers') {
        const blob = await addPageNumbersPdf(bytes, {
          position: pnPos,
          format: pnFormat,
          startNumber: pnStart,
          fontSize: pnSize,
          margin: 24,
          color: '#333333',
          skipFirst: pnSkipFirst,
        });
        downloadBlob(blob, `${base}_numbered.pdf`);
      } else if (toolId === 'header-footer') {
        const blob = await addHeaderFooterPdf(bytes, {
          headerLeft: hLeft,
          headerCenter: hCenter,
          headerRight: hRight,
          footerLeft: fLeft,
          footerCenter: fCenter,
          footerRight: fRight,
          fontSize: 10,
          margin: 24,
          color: '#333333',
        });
        downloadBlob(blob, `${base}_header_footer.pdf`);
      } else if (toolId === 'crop-pdf') {
        const blob = await cropPdfPages(bytes, {
          top: cropTop,
          right: cropRight,
          bottom: cropBottom,
          left: cropLeft,
        });
        downloadBlob(blob, `${base}_cropped.pdf`);
      } else if (toolId === 'sign-pdf') {
        const sigPng = await getSignaturePngBytes();
        const blob = await signPdfDocument(bytes, sigPng, {
          pageIndex: sigPageIdx,
          xPct: sigX,
          yPct: sigY,
          widthPct: sigWidth,
        });
        downloadBlob(blob, `${base}_signed.pdf`);
      } else if (toolId === 'fix-page-size') {
        const blob = await fixPageSizePdf(bytes, targetSize, targetOrient);
        downloadBlob(blob, `${base}_${targetSize}.pdf`);
      } else if (toolId === 'invert-colors' || toolId === 'pdf-greyscale' || toolId === 'scanner-effect') {
        const filter =
          toolId === 'invert-colors'
            ? 'invert'
            : toolId === 'pdf-greyscale'
              ? 'greyscale'
              : 'scanner';
        const blob = await applyVisualFilterPdf(bytes, filter, {
          dpiScale: 2,
          onProgress: (d, t) => setProgress(`${d} / ${t}`),
        });
        downloadBlob(blob, `${base}_${filter}.pdf`);
      } else if (toolId === 'remove-blank-pages') {
        const blanks = detectedBlanks ?? (await detectBlankPages(bytes, blankThreshold)).blankIndices;
        const blankSet = new Set(blanks);
        const keep = Array.from({ length: pageCount }, (_, i) => i).filter((i) => !blankSet.has(i));
        if (keep.length === 0) throw new Error(isTr ? 'Tüm sayfalar boş olarak tespit edildi.' : 'All pages detected as blank.');
        const res = await splitPdfByGroups(bytes, `${base}_no_blanks.pdf`, [keep]);
        downloadBlob(res.blob, `${base}_no_blanks.pdf`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setProcessing(false);
      setProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      {!file ? (
        <DropZone accept="application/pdf,.pdf" allowFolder={false} onFilesAdded={handleFile} />
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
          <span className="text-sm font-medium text-zinc-100">
            {file.name} <span className="text-xs text-zinc-400">({pageCount} {isTr ? 'sayfa' : 'pages'})</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setFile(null);
              setBytes(null);
              setPreviewUrl(null);
            }}
            className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
          >
            {isTr ? 'Değiştir' : 'Change'}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* === WATERMARK === */}
      {toolId === 'add-watermark' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setWmType('text')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${wmType === 'text' ? 'bg-indigo-500 text-white' : 'bg-zinc-800 text-zinc-300'}`}
            >
              {isTr ? 'Metin Filigranı' : 'Text Watermark'}
            </button>
            <button
              type="button"
              onClick={() => setWmType('image')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${wmType === 'image' ? 'bg-indigo-500 text-white' : 'bg-zinc-800 text-zinc-300'}`}
            >
              {isTr ? 'Görsel / Logo' : 'Image / Logo'}
            </button>
          </div>

          {wmType === 'text' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Filigran Metni' : 'Watermark Text'}</label>
                <input
                  type="text"
                  value={wmText}
                  onChange={(e) => setWmText(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Renk & Boyut' : 'Color & Size'}</label>
                <div className="flex gap-2">
                  <input type="color" value={wmColor} onChange={(e) => setWmColor(e.target.value)} className="h-9 w-12 rounded bg-zinc-950 border border-zinc-700" />
                  <input type="number" min={12} max={140} value={wmSize} onChange={(e) => setWmSize(Number(e.target.value) || 40)} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100" />
                </div>
              </div>
            </div>
          ) : (
            <div>
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setWmImgBytes(new Uint8Array(await f.arrayBuffer()));
                  setWmImgMime(f.type);
                }}
                className="text-xs text-zinc-300"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">{isTr ? `Opaklık (${Math.round(wmOpacity * 100)}%)` : `Opacity (${Math.round(wmOpacity * 100)}%)`}</label>
              <input type="range" min={0.05} max={1} step={0.05} value={wmOpacity} onChange={(e) => setWmOpacity(Number(e.target.value))} className="w-full accent-indigo-500" />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">{isTr ? `Açı (${wmAngle}°)` : `Angle (${wmAngle}°)`}</label>
              <input type="range" min={-90} max={90} step={5} value={wmAngle} onChange={(e) => setWmAngle(Number(e.target.value))} className="w-full accent-indigo-500" />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Konum' : 'Position'}</label>
              <select value={wmPos} onChange={(e) => setWmPos(e.target.value as typeof wmPos)} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
                <option value="center">{isTr ? 'Orta' : 'Center'}</option>
                <option value="tiled">{isTr ? 'Döşeli (Tiled)' : 'Tiled'}</option>
                <option value="top-left">Top Left</option>
                <option value="top-right">Top Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* === PAGE NUMBERS === */}
      {toolId === 'page-numbers' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Konum' : 'Position'}</label>
            <select value={pnPos} onChange={(e) => setPnPos(e.target.value as typeof pnPos)} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
              <option value="bottom-center">{isTr ? 'Alt Orta' : 'Bottom Center'}</option>
              <option value="bottom-right">{isTr ? 'Alt Sağ' : 'Bottom Right'}</option>
              <option value="bottom-left">{isTr ? 'Alt Sol' : 'Bottom Left'}</option>
              <option value="top-center">{isTr ? 'Üst Orta' : 'Top Center'}</option>
              <option value="top-right">{isTr ? 'Üst Sağ' : 'Top Right'}</option>
              <option value="top-left">{isTr ? 'Üst Sol' : 'Top Left'}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Format' : 'Format'}</label>
            <select value={pnFormat} onChange={(e) => setPnFormat(e.target.value as typeof pnFormat)} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
              <option value="of-total">1 / {pageCount || 10}</option>
              <option value="number">1, 2, 3...</option>
              <option value="page-n">Page 1</option>
              <option value="roman">I, II, III...</option>
            </select>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Başlangıç' : 'Start #'}</label>
              <input type="number" min={1} value={pnStart} onChange={(e) => setPnStart(Math.max(1, Number(e.target.value) || 1))} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100" />
            </div>
            <div className="flex-1">
              <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Boyut' : 'Size'}</label>
              <input type="number" min={8} max={36} value={pnSize} onChange={(e) => setPnSize(Number(e.target.value) || 11)} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100" />
            </div>
          </div>
          <label className="sm:col-span-3 inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input type="checkbox" checked={pnSkipFirst} onChange={(e) => setPnSkipFirst(e.target.checked)} className="accent-indigo-500" />
            {isTr ? 'İlk sayfayı (kapak) atla' : 'Skip first page (cover)'}
          </label>
        </div>
      )}

      {/* === HEADER & FOOTER === */}
      {toolId === 'header-footer' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <p className="text-xs text-zinc-400">
            {isTr ? 'Değişkenler: {page} (sayfa no), {total} (toplam sayfa)' : 'Variables: {page} (current page), {total} (total pages)'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input placeholder={isTr ? 'Üst Sol' : 'Header Left'} value={hLeft} onChange={(e) => setHLeft(e.target.value)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100" />
            <input placeholder={isTr ? 'Üst Orta' : 'Header Center'} value={hCenter} onChange={(e) => setHCenter(e.target.value)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100" />
            <input placeholder={isTr ? 'Üst Sağ' : 'Header Right'} value={hRight} onChange={(e) => setHRight(e.target.value)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100" />
            <input placeholder={isTr ? 'Alt Sol' : 'Footer Left'} value={fLeft} onChange={(e) => setFLeft(e.target.value)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100" />
            <input placeholder={isTr ? 'Alt Orta' : 'Footer Center'} value={fCenter} onChange={(e) => setFCenter(e.target.value)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100" />
            <input placeholder={isTr ? 'Alt Sağ' : 'Footer Right'} value={fRight} onChange={(e) => setFRight(e.target.value)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100" />
          </div>
        </div>
      )}

      {/* === CROP PDF === */}
      {toolId === 'crop-pdf' && file && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
            {([
              [isTr ? 'Üst Kırpma' : 'Top Margin', cropTop, setCropTop],
              [isTr ? 'Alt Kırpma' : 'Bottom Margin', cropBottom, setCropBottom],
              [isTr ? 'Sol Kırpma' : 'Left Margin', cropLeft, setCropLeft],
              [isTr ? 'Sağ Kırpma' : 'Right Margin', cropRight, setCropRight],
            ] as const).map(([label, val, setter]) => (
              <div key={label}>
                <div className="flex justify-between text-xs text-zinc-300 mb-1">
                  <span>{label}</span>
                  <span className="font-mono">{val}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={val}
                  onChange={(e) => setter(Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>
            ))}
          </div>
          {previewUrl && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 flex justify-center">
              <div className="relative inline-block">
                <img src={previewUrl} alt="Crop preview" className="max-h-96 rounded" />
                <div
                  className="absolute border-2 border-indigo-400 bg-indigo-500/10 pointer-events-none"
                  style={{
                    top: `${cropTop}%`,
                    bottom: `${cropBottom}%`,
                    left: `${cropLeft}%`,
                    right: `${cropRight}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* === SIGN PDF === */}
      {toolId === 'sign-pdf' && file && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
            <div className="flex gap-2">
              {(['draw', 'type', 'upload'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSigMode(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${sigMode === m ? 'bg-indigo-500 text-white' : 'bg-zinc-800 text-zinc-300'}`}
                >
                  {m === 'draw' ? (isTr ? 'Çiz' : 'Draw') : m === 'type' ? (isTr ? 'Yaz' : 'Type') : (isTr ? 'Yükle (PNG)' : 'Upload PNG')}
                </button>
              ))}
            </div>

            {sigMode === 'draw' && (
              <div className="space-y-2">
                <canvas
                  ref={sigCanvasRef}
                  width={420}
                  height={150}
                  onMouseDown={(e) => {
                    setIsDrawing(true);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ctx = e.currentTarget.getContext('2d')!;
                    ctx.beginPath();
                    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                  }}
                  onMouseMove={(e) => {
                    if (!isDrawing) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ctx = e.currentTarget.getContext('2d')!;
                    ctx.lineWidth = 2.5;
                    ctx.lineCap = 'round';
                    ctx.strokeStyle = '#0f172a';
                    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                    ctx.stroke();
                  }}
                  onMouseUp={() => setIsDrawing(false)}
                  onMouseLeave={() => setIsDrawing(false)}
                  className="w-full h-36 rounded-xl bg-white border border-zinc-700 cursor-crosshair"
                />
                <button
                  type="button"
                  onClick={clearSignature}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  {isTr ? 'Temizle' : 'Clear Pad'}
                </button>
              </div>
            )}

            {sigMode === 'type' && (
              <input
                type="text"
                value={sigTyped}
                onChange={(e) => setSigTyped(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-lg italic font-serif text-zinc-100"
              />
            )}

            {sigMode === 'upload' && (
              <input
                type="file"
                accept="image/png"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setSigUploadedBytes(new Uint8Array(await f.arrayBuffer()));
                }}
                className="text-xs text-zinc-300"
              />
            )}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Sayfa' : 'Page'}</label>
                <select
                  value={sigPageIdx}
                  onChange={(e) => setSigPageIdx(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100"
                >
                  <option value={-1}>{isTr ? 'Tüm Sayfalar' : 'All Pages'}</option>
                  {Array.from({ length: pageCount }, (_, i) => (
                    <option key={i} value={i}>
                      {isTr ? `Sayfa ${i + 1}` : `Page ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {isTr ? `İmza Genişliği (${Math.round(sigWidth * 100)}%)` : `Width (${Math.round(sigWidth * 100)}%)`}
                </label>
                <input type="range" min={0.1} max={0.6} step={0.02} value={sigWidth} onChange={(e) => setSigWidth(Number(e.target.value))} className="w-full accent-indigo-500" />
              </div>
            </div>
          </div>

          {previewUrl && (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 flex flex-col items-center gap-2">
              <p className="text-xs text-zinc-400">
                {isTr ? 'İmzanın konulacağı noktaya tıkla' : 'Click anywhere on the page to position your signature'}
              </p>
              <div
                className="relative inline-block cursor-crosshair"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setSigX((e.clientX - rect.left) / rect.width);
                  setSigY((e.clientY - rect.top) / rect.height);
                }}
              >
                <img src={previewUrl} alt="Page" className="max-h-96 rounded" />
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 border-2 border-indigo-500 bg-indigo-500/20 rounded px-2 py-1 text-[10px] font-semibold text-indigo-900 pointer-events-none"
                  style={{ left: `${sigX * 100}%`, top: `${sigY * 100}%`, width: `${sigWidth * 100}%` }}
                >
                  {isTr ? 'İMZA' : 'SIGNATURE'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* === FIX PAGE SIZE === */}
      {toolId === 'fix-page-size' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Hedef Kağıt Boyutu' : 'Target Paper Size'}</label>
            <select value={targetSize} onChange={(e) => setTargetSize(e.target.value as typeof targetSize)} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="Letter">US Letter (8.5 × 11 in)</option>
              <option value="A3">A3</option>
              <option value="A5">A5</option>
              <option value="Legal">Legal</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Yönlendirme' : 'Orientation'}</label>
            <select value={targetOrient} onChange={(e) => setTargetOrient(e.target.value as typeof targetOrient)} className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
              <option value="auto-rotate-portrait">
                {isTr ? 'Dikey — Yatay sayfaları otomatik +90° döndür (Baskı için ideal)' : 'Portrait — Auto-rotate landscape pages +90° (Best for printing)'}
              </option>
              <option value="portrait">{isTr ? 'Dikey (Portrait) — Döndürmeden sığdır' : 'Portrait — Fit without rotating'}</option>
              <option value="landscape">{isTr ? 'Yatay (Landscape)' : 'Landscape'}</option>
            </select>
          </div>
        </div>
      )}

      {/* === REMOVE BLANK PAGES === */}
      {toolId === 'remove-blank-pages' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex-1 min-w-48">
              <label className="block text-xs text-zinc-400 mb-1">
                {isTr ? `Boş sayfa eşiği (${blankThreshold}% doluluk altı)` : `Blank threshold (below ${blankThreshold}% content)`}
              </label>
              <input type="range" min={0.1} max={3} step={0.1} value={blankThreshold} onChange={(e) => setBlankThreshold(Number(e.target.value))} className="w-full accent-indigo-500" />
            </div>
            <button
              type="button"
              onClick={handleScanBlanks}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              {isTr ? 'Boş Sayfaları Tara' : 'Scan Blank Pages'}
            </button>
          </div>
          {detectedBlanks && (
            <p className="text-xs text-zinc-300">
              {detectedBlanks.length === 0
                ? isTr
                  ? 'Boş sayfa tespit edilmedi.'
                  : 'No blank pages detected.'
                : isTr
                  ? `${detectedBlanks.length} boş sayfa bulundu: ${detectedBlanks.map((i) => `#${i + 1}`).join(', ')}`
                  : `Found ${detectedBlanks.length} blank page(s): ${detectedBlanks.map((i) => `#${i + 1}`).join(', ')}`}
            </p>
          )}
        </div>
      )}

      {file && (
        <div className="flex items-center justify-end gap-3">
          {progress && <span className="text-xs text-zinc-400 font-mono">{progress}</span>}
          <button
            type="button"
            disabled={processing}
            onClick={handleExecute}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white font-semibold text-sm cursor-pointer"
          >
            {processing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {isTr ? 'İşleniyor...' : 'Processing...'}
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                {isTr ? 'Uygula & İndir' : 'Apply & Download'}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
