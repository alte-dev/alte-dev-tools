import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Loader2,
  Trash2,
} from 'lucide-react';
import { DropZone } from '../DropZone';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  baseNameWithoutExt,
  downloadBlob,
} from '../../engines/pdfToolkit/pdfHelpers';
import {
  extractPdfText,
  imagesToPdf,
  inspectPageDimensions,
  PageDimensionInfo,
  pdfToImages,
  textToPdf,
} from '../../engines/pdfToolkit/convertSecurity';

interface ConvertToolsProps {
  toolId: string;
}

export function ConvertTools({ toolId }: ConvertToolsProps) {
  const { lang } = useLanguage();
  const isTr = lang === 'tr';

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Images -> PDF
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imgPageSize, setImgPageSize] = useState<'A4' | 'Letter' | 'fit'>('A4');
  const [imgOrient, setImgOrient] = useState<'auto' | 'portrait' | 'landscape'>('auto');

  // Text / Markdown -> PDF
  const [textContent, setTextContent] = useState('');
  const [textIsMd, setTextIsMd] = useState(true);
  const [textFontSize, setTextFontSize] = useState(11);

  // PDF -> Images / Text / Markdown / Dimensions
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);

  // PDF -> Images options & results
  const [outImgFmt, setOutImgFmt] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [outImgScale, setOutImgScale] = useState(2);
  const [renderedImages, setRenderedImages] = useState<
    { pageNumber: number; dataUrl: string; blob: Blob; filename: string }[]
  >([]);
  const [imagesZip, setImagesZip] = useState<{ blob: Blob; filename: string } | null>(null);

  // PDF -> Text / Markdown result
  const [extractedText, setExtractedText] = useState('');
  const [copied, setCopied] = useState(false);

  // Page Dimensions result
  const [dimensions, setDimensions] = useState<PageDimensionInfo[]>([]);

  const handlePdfUpload = async (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    const b = new Uint8Array(await f.arrayBuffer());
    setPdfFile(f);
    setPdfBytes(b);
    setError(null);
    setRenderedImages([]);
    setImagesZip(null);
    setExtractedText('');
    setDimensions([]);

    if (toolId === 'page-dimensions') {
      setProcessing(true);
      try {
        setDimensions(await inspectPageDimensions(b));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to inspect PDF');
      } finally {
        setProcessing(false);
      }
    } else if (toolId === 'pdf-to-text' || toolId === 'pdf-to-markdown') {
      setProcessing(true);
      try {
        const res = await extractPdfText(b, toolId === 'pdf-to-markdown' ? 'markdown' : 'plain');
        setExtractedText(res.fullText);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to extract text');
      } finally {
        setProcessing(false);
      }
    }
  };

  const handleRunImagesToPdf = async () => {
    if (imageFiles.length === 0) return;
    setProcessing(true);
    setError(null);
    try {
      const blob = await imagesToPdf(imageFiles, {
        pageSize: imgPageSize,
        orientation: imgOrient,
      });
      downloadBlob(blob, 'images.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleRunTextToPdf = async () => {
    if (!textContent.trim()) return;
    setProcessing(true);
    setError(null);
    try {
      const blob = await textToPdf(textContent, {
        fontSize: textFontSize,
        isMarkdown: textIsMd,
      });
      downloadBlob(blob, 'document.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleRunPdfToImages = async () => {
    if (!pdfBytes || !pdfFile) return;
    setProcessing(true);
    setError(null);
    try {
      const res = await pdfToImages(pdfBytes, pdfFile.name, {
        format: outImgFmt,
        scale: outImgScale,
        onProgress: (d, t) => setProgress(`${d} / ${t}`),
      });
      setRenderedImages(res.items);
      setImagesZip({ blob: res.zipBlob, filename: res.zipFilename });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Render failed');
    } finally {
      setProcessing(false);
      setProgress(null);
    }
  };

  // === IMAGES TO PDF ===
  if (toolId === 'images-to-pdf') {
    return (
      <div className="space-y-6">
        <DropZone
          accept="image/*,.heic,.heif"
          allowFolder={false}
          onFilesAdded={(fs) => setImageFiles((prev) => [...prev, ...fs])}
          hint="JPG, PNG, WebP, HEIC, BMP, SVG"
        />
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}
        {imageFiles.length > 0 && (
          <>
            <div className="space-y-2">
              {imageFiles.map((f, idx) => (
                <div
                  key={`${f.name}_${idx}`}
                  className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-2.5"
                >
                  <span className="text-sm text-zinc-200 truncate">
                    {idx + 1}. {f.name}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        setImageFiles((prev) => {
                          const n = [...prev];
                          [n[idx], n[idx - 1]] = [n[idx - 1], n[idx]];
                          return n;
                        })
                      }
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === imageFiles.length - 1}
                      onClick={() =>
                        setImageFiles((prev) => {
                          const n = [...prev];
                          [n[idx], n[idx + 1]] = [n[idx + 1], n[idx]];
                          return n;
                        })
                      }
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-zinc-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Sayfa Boyutu' : 'Page Size'}</label>
                  <select value={imgPageSize} onChange={(e) => setImgPageSize(e.target.value as typeof imgPageSize)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
                    <option value="A4">A4</option>
                    <option value="Letter">Letter</option>
                    <option value="fit">{isTr ? 'Görsele Sığdır' : 'Fit to Image'}</option>
                  </select>
                </div>
                {imgPageSize !== 'fit' && (
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Yön' : 'Orientation'}</label>
                    <select value={imgOrient} onChange={(e) => setImgOrient(e.target.value as typeof imgOrient)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
                      <option value="auto">{isTr ? 'Otomatik' : 'Auto'}</option>
                      <option value="portrait">{isTr ? 'Dikey' : 'Portrait'}</option>
                      <option value="landscape">{isTr ? 'Yatay' : 'Landscape'}</option>
                    </select>
                  </div>
                )}
              </div>
              <button
                type="button"
                disabled={processing}
                onClick={handleRunImagesToPdf}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-sm cursor-pointer"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {isTr ? 'PDF Oluştur' : 'Create PDF'}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // === TEXT / MARKDOWN TO PDF ===
  if (toolId === 'text-to-pdf') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={textIsMd} onChange={(e) => setTextIsMd(e.target.checked)} className="accent-indigo-500" />
              {isTr ? 'Markdown başlık & listeleri biçimlendir' : 'Format Markdown headings & lists'}
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-400">
              {isTr ? 'Yazı boyutu:' : 'Font size:'}
              <input type="number" min={8} max={24} value={textFontSize} onChange={(e) => setTextFontSize(Number(e.target.value) || 11)} className="w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-zinc-100" />
            </label>
          </div>
          <label className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer">
            {isTr ? '.txt / .md Dosya Yükle' : 'Load .txt / .md File'}
            <input
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setTextContent(await f.text());
              }}
            />
          </label>
        </div>

        <textarea
          rows={14}
          value={textContent}
          onChange={(e) => setTextContent(e.target.value)}
          placeholder={isTr ? '# Başlık\n\nMetninizi buraya yazın veya yapıştırın...' : '# Heading\n\nType or paste your text / Markdown here...'}
          className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-sm text-zinc-100 font-mono focus:outline-none focus:border-indigo-500"
        />

        <div className="flex justify-end">
          <button
            type="button"
            disabled={processing || !textContent.trim()}
            onClick={handleRunTextToPdf}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white font-semibold text-sm cursor-pointer"
          >
            {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {isTr ? 'PDF İndir' : 'Download PDF'}
          </button>
        </div>
      </div>
    );
  }

  // === PDF -> IMAGES / TEXT / MARKDOWN / DIMENSIONS ===
  return (
    <div className="space-y-6">
      {!pdfFile ? (
        <DropZone accept="application/pdf,.pdf" allowFolder={false} onFilesAdded={handlePdfUpload} />
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
          <span className="text-sm font-medium text-zinc-100">{pdfFile.name}</span>
          <button
            type="button"
            onClick={() => {
              setPdfFile(null);
              setPdfBytes(null);
              setRenderedImages([]);
              setImagesZip(null);
              setExtractedText('');
              setDimensions([]);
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

      {/* PDF -> Images */}
      {toolId === 'pdf-to-images' && pdfFile && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Format' : 'Format'}</label>
                <select value={outImgFmt} onChange={(e) => setOutImgFmt(e.target.value as typeof outImgFmt)} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
                  <option value="image/jpeg">JPG</option>
                  <option value="image/png">PNG</option>
                  <option value="image/webp">WebP</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Çözünürlük' : 'Resolution'}</label>
                <select value={outImgScale} onChange={(e) => setOutImgScale(Number(e.target.value))} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
                  <option value={1}>72 DPI (Hızlı)</option>
                  <option value={2}>144 DPI (Standart)</option>
                  <option value={3}>216 DPI (Yüksek)</option>
                  <option value={4}>288 DPI (Baskı)</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-3">
              {progress && <span className="text-xs font-mono text-zinc-400">{progress}</span>}
              <button
                type="button"
                disabled={processing}
                onClick={handleRunPdfToImages}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-sm cursor-pointer"
              >
                {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {isTr ? 'Görsellere Dönüştür' : 'Render Images'}
              </button>
              {imagesZip && (
                <button
                  type="button"
                  onClick={() => downloadBlob(imagesZip.blob, imagesZip.filename)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {isTr ? 'Tümünü İndir (ZIP)' : 'Download All (ZIP)'}
                </button>
              )}
            </div>
          </div>

          {renderedImages.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {renderedImages.map((img) => (
                <div key={img.pageNumber} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-2.5 flex flex-col gap-2">
                  <img src={img.dataUrl} alt={`Page ${img.pageNumber}`} className="h-40 object-contain rounded bg-white" />
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono text-zinc-400">#{img.pageNumber}</span>
                    <button
                      type="button"
                      onClick={() => downloadBlob(img.blob, img.filename)}
                      className="text-indigo-400 hover:text-indigo-300 cursor-pointer"
                    >
                      {isTr ? 'İndir' : 'Download'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PDF -> Text / Markdown */}
      {(toolId === 'pdf-to-text' || toolId === 'pdf-to-markdown') && extractedText && (
        <div className="space-y-3">
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(extractedText);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? (isTr ? 'Kopyalandı' : 'Copied') : (isTr ? 'Kopyala' : 'Copy')}
            </button>
            <button
              type="button"
              onClick={() => {
                const ext = toolId === 'pdf-to-markdown' ? 'md' : 'txt';
                downloadBlob(
                  new Blob([extractedText], { type: 'text/plain;charset=utf-8' }),
                  `${baseNameWithoutExt(pdfFile?.name || 'document')}.${ext}`
                );
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {toolId === 'pdf-to-markdown' ? '.md İndir' : '.txt İndir'}
            </button>
          </div>
          <textarea
            readOnly
            rows={16}
            value={extractedText}
            className="w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-xs font-mono text-zinc-200"
          />
        </div>
      )}

      {/* Page Dimensions Table */}
      {toolId === 'page-dimensions' && dimensions.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/50">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400 bg-zinc-900/80">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">{isTr ? 'Boyut (mm)' : 'Size (mm)'}</th>
                <th className="px-4 py-3">{isTr ? 'Boyut (inç)' : 'Size (in)'}</th>
                <th className="px-4 py-3">{isTr ? 'Standart' : 'Standard'}</th>
                <th className="px-4 py-3">{isTr ? 'Yön' : 'Orientation'}</th>
                <th className="px-4 py-3">{isTr ? 'Dönme' : 'Rotation'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70 text-zinc-200 font-mono">
              {dimensions.map((d) => (
                <tr key={d.pageNumber}>
                  <td className="px-4 py-2.5">{d.pageNumber}</td>
                  <td className="px-4 py-2.5">{d.widthMm} × {d.heightMm} mm</td>
                  <td className="px-4 py-2.5">{d.widthIn} × {d.heightIn} in</td>
                  <td className="px-4 py-2.5">{d.standardMatch}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] ${
                        d.orientation === 'Landscape'
                          ? 'bg-amber-500/15 text-amber-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {d.orientation}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">{d.rotation}°</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
