import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Copy,
  Download,
  FilePlus2,
  Files,
  GripVertical,
  LayoutGrid,
  Loader2,
  RotateCcw,
  RotateCw,
  Smartphone,
  Trash2,
  Wand2,
} from 'lucide-react';
import { DropZone } from '../DropZone';
import { useLanguage } from '../../i18n/LanguageContext';
import { formatBytes } from '../../engines/format';
import {
  downloadBlob,
  renderPdfThumbnails,
} from '../../engines/pdfToolkit/pdfHelpers';
import {
  GlobalMergeSizeMode,
  mergePdfFiles,
  mergePdfPages,
  MergePageSpec,
} from '../../engines/pdfToolkit/mergeOrganize';

interface LoadedPdfFile {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount: number;
  colorClass: string;
}

const FILE_BADGE_COLORS = [
  'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
  'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  'bg-amber-500/20 text-amber-300 border-amber-500/30',
  'bg-rose-500/20 text-rose-300 border-rose-500/30',
  'bg-sky-500/20 text-sky-300 border-sky-500/30',
  'bg-purple-500/20 text-purple-300 border-purple-500/30',
];

function getEffectiveLandscape(page: MergePageSpec): boolean {
  const rot = ((page.rotationDelta % 360) + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  return swapped ? !page.isLandscape : page.isLandscape;
}

export function MergePdfTool() {
  const { lang } = useLanguage();
  const isTr = lang === 'tr';

  const [mode, setMode] = useState<'file' | 'page'>('page');
  const [files, setFiles] = useState<LoadedPdfFile[]>([]);
  const [pages, setPages] = useState<MergePageSpec[]>([]);
  const [globalSizeMode, setGlobalSizeMode] = useState<GlobalMergeSizeMode>('original');
  const [outputName, setOutputName] = useState('merged.pdf');
  const [loading, setLoading] = useState(false);
  const [merging, setMerging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const fileColorMap = useMemo(() => {
    const m = new Map<string, string>();
    files.forEach((f) => m.set(f.id, f.colorClass));
    return m;
  }, [files]);

  const orientationStats = useMemo(() => {
    let landscape = 0;
    let portrait = 0;
    for (const p of pages) {
      if (p.sourceFileId === '__blank__') continue;
      if (getEffectiveLandscape(p)) landscape++;
      else portrait++;
    }
    return { landscape, portrait, isMixed: landscape > 0 && portrait > 0 };
  }, [pages]);

  const handleFilesAdded = async (incoming: File[]) => {
    const pdfs = incoming.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) return;

    setLoading(true);
    setError(null);

    try {
      const startColorIdx = files.length;
      const newLoaded: LoadedPdfFile[] = [];
      const newPages: MergePageSpec[] = [];

      for (let i = 0; i < pdfs.length; i++) {
        const file = pdfs[i];
        const bytes = new Uint8Array(await file.arrayBuffer());
        const fileId = `pdf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const colorClass = FILE_BADGE_COLORS[(startColorIdx + i) % FILE_BADGE_COLORS.length];

        const thumbs = await renderPdfThumbnails(bytes, { maxWidth: 280 });
        newLoaded.push({
          id: fileId,
          file,
          bytes,
          pageCount: thumbs.length,
          colorClass,
        });

        for (const t of thumbs) {
          newPages.push({
            id: `${fileId}_p${t.pageIndex}_${Math.random().toString(36).slice(2, 6)}`,
            sourceFileId: fileId,
            sourceFileName: file.name,
            pageIndex: t.pageIndex,
            rotationDelta: 0,
            fitMode: 'keep',
            width: t.width,
            height: t.height,
            isLandscape: t.isLandscape,
            dataUrl: t.dataUrl,
          });
        }
      }

      setFiles((prev) => [...prev, ...newLoaded]);
      setPages((prev) => [...prev, ...newPages]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTr
            ? 'PDF okunurken hata oluştu.'
            : 'Failed to read PDF file.'
      );
    } finally {
      setLoading(false);
    }
  };

  // === File Mode Actions ===
  const moveFile = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= files.length) return;
    const nextFiles = [...files];
    [nextFiles[index], nextFiles[target]] = [nextFiles[target], nextFiles[index]];
    setFiles(nextFiles);

    // Also reorder pages to stay in sync if user switches to Page Mode
    const orderMap = new Map(nextFiles.map((f, idx) => [f.id, idx]));
    setPages((prev) =>
      [...prev].sort(
        (a, b) => (orderMap.get(a.sourceFileId) ?? 999) - (orderMap.get(b.sourceFileId) ?? 999)
      )
    );
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    setPages((prev) => prev.filter((p) => p.sourceFileId !== id));
  };

  // === Page Mode Actions ===
  const rotatePage = (pageId: string, delta: 90 | -90) => {
    setPages((prev) =>
      prev.map((p) =>
        p.id === pageId
          ? { ...p, rotationDelta: ((p.rotationDelta + delta) % 360 + 360) % 360 }
          : p
      )
    );
  };

  const rotateAllPages = (delta: 90 | -90) => {
    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        rotationDelta: ((p.rotationDelta + delta) % 360 + 360) % 360,
      }))
    );
  };

  const normalizeLandscapeToPortrait = (direction: 90 | -90) => {
    setPages((prev) =>
      prev.map((p) => {
        if (p.sourceFileId === '__blank__') return p;
        if (getEffectiveLandscape(p)) {
          return {
            ...p,
            rotationDelta: ((p.rotationDelta + direction) % 360 + 360) % 360,
          };
        }
        return p;
      })
    );
    setGlobalSizeMode('portrait-a4');
  };

  const resetAllRotations = () => {
    setPages((prev) => prev.map((p) => ({ ...p, rotationDelta: 0 })));
  };

  const duplicatePage = (index: number) => {
    setPages((prev) => {
      const target = prev[index];
      const copy: MergePageSpec = {
        ...target,
        id: `${target.id}_dup_${Math.random().toString(36).slice(2, 6)}`,
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const deletePage = (index: number) => {
    setPages((prev) => prev.filter((_, i) => i !== index));
  };

  const movePage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const insertBlankPage = () => {
    setPages((prev) => [
      ...prev,
      {
        id: `blank_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sourceFileId: '__blank__',
        sourceFileName: isTr ? 'Boş Sayfa' : 'Blank Page',
        pageIndex: -1,
        rotationDelta: 0,
        fitMode: 'keep',
        width: 595.28,
        height: 841.89,
        isLandscape: false,
        dataUrl: '',
      },
    ]);
  };

  const handleDropReorder = (toIndex: number) => {
    if (dragIndex === null || dragIndex === toIndex) {
      setDragIndex(null);
      setDragOverIndex(null);
      return;
    }
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleMerge = async () => {
    if (files.length === 0) return;
    setMerging(true);
    setError(null);
    try {
      const safeName = outputName.trim().endsWith('.pdf')
        ? outputName.trim()
        : `${outputName.trim() || 'merged'}.pdf`;

      let blob: Blob;
      if (mode === 'file' && globalSizeMode === 'original' && pages.every((p) => p.rotationDelta === 0)) {
        blob = await mergePdfFiles(files.map((f) => f.file));
      } else {
        const sourceMap = new Map<string, Uint8Array>();
        files.forEach((f) => sourceMap.set(f.id, f.bytes));
        blob = await mergePdfPages(sourceMap, pages, { globalSizeMode });
      }
      downloadBlob(blob, safeName);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isTr
            ? 'Birleştirme sırasında hata oluştu.'
            : 'Merge failed.'
      );
    } finally {
      setMerging(false);
    }
  };

  const handleClear = () => {
    setFiles([]);
    setPages([]);
    setError(null);
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-zinc-800 bg-zinc-900/80 p-1">
          <button
            type="button"
            onClick={() => setMode('page')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              mode === 'page'
                ? 'bg-indigo-500 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            {isTr ? 'Sayfa Modu (Döndür & Sırala)' : 'Page Mode (Rotate & Reorder)'}
          </button>
          <button
            type="button"
            onClick={() => setMode('file')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              mode === 'file'
                ? 'bg-indigo-500 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Files className="w-3.5 h-3.5" />
            {isTr ? 'Dosya Modu' : 'File Mode'}
          </button>
        </div>

        {files.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span>
              {files.length} {isTr ? 'dosya' : 'files'} · {pages.length}{' '}
              {isTr ? 'sayfa' : 'pages'}
            </span>
            <button
              type="button"
              onClick={handleClear}
              className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 cursor-pointer"
            >
              {isTr ? 'Temizle' : 'Clear'}
            </button>
          </div>
        )}
      </div>

      {/* DropZone */}
      <DropZone
        accept="application/pdf,.pdf"
        allowFolder={false}
        onFilesAdded={handleFilesAdded}
        hint={
          isTr
            ? 'Birden fazla PDF ekleyebilir, sayfa modunda her sayfayı ayrı ayrı sağa/sola döndürüp sürükleyerek sıralayabilirsin.'
            : 'Add multiple PDFs. In Page Mode, rotate any page left/right, drag to reorder, or normalize orientation for printing.'
        }
      />

      {loading && (
        <div className="flex items-center justify-center gap-2 py-4 text-sm text-indigo-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{isTr ? 'Sayfa önizlemeleri oluşturuluyor...' : 'Rendering page thumbnails...'}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Smart Mixed Orientation Warning & One-Click Print Fix */}
      {pages.length > 0 && orientationStats.isMixed && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold text-amber-200">
                {isTr
                  ? `Karışık sayfa yönü tespit edildi (${orientationStats.landscape} yatay, ${orientationStats.portrait} dikey)`
                  : `Mixed page orientations detected (${orientationStats.landscape} landscape, ${orientationStats.portrait} portrait)`}
              </p>
              <p className="text-amber-300/80 mt-0.5">
                {isTr
                  ? 'Yazıcıda veya fotokopide küçülme/kırpılma olmaması için yatay sayfaları 90° döndürerek dikey A4 formatına eşitleyebilirsin (içerik yan durur, tüm sayfalar aynı dikey A4 çıkar).'
                  : 'To prevent shrinking or cropping when printing, rotate landscape pages by 90° into uniform Portrait A4 sheets.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => normalizeLandscapeToPortrait(90)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {isTr ? 'Yatayları +90° Sağa Döndür (Dikey A4)' : 'Rotate Landscape +90° (Portrait A4)'}
            </button>
            <button
              type="button"
              onClick={() => normalizeLandscapeToPortrait(-90)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-amber-500/40 text-amber-200 font-medium text-xs transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isTr ? '-90° Sola Döndür' : 'Rotate -90° CCW'}
            </button>
          </div>
        </div>
      )}

      {/* === FILE MODE === */}
      {mode === 'file' && files.length > 0 && (
        <div className="space-y-2">
          {files.map((item, idx) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-6 h-6 rounded-md bg-zinc-800 text-zinc-300 text-xs font-mono flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-100 truncate">{item.file.name}</p>
                  <p className="text-xs text-zinc-400">
                    {item.pageCount} {isTr ? 'sayfa' : 'pages'} · {formatBytes(item.file.size)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveFile(idx, -1)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                  title={isTr ? 'Yukarı taşı' : 'Move up'}
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === files.length - 1}
                  onClick={() => moveFile(idx, 1)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                  title={isTr ? 'Aşağı taşı' : 'Move down'}
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => removeFile(item.id)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  title={isTr ? 'Kaldır' : 'Remove'}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* === PAGE MODE === */}
      {mode === 'page' && pages.length > 0 && (
        <div className="space-y-4">
          {/* Page Mode Toolbar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
            <button
              type="button"
              onClick={() => rotateAllPages(-90)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isTr ? 'Tümünü Sola' : 'Rotate All Left'}
            </button>
            <button
              type="button"
              onClick={() => rotateAllPages(90)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 text-xs font-medium cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {isTr ? 'Tümünü Sağa' : 'Rotate All Right'}
            </button>
            <button
              type="button"
              onClick={() => setPages((prev) => [...prev].reverse())}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 text-xs font-medium cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {isTr ? 'Sırayı Ters Çevir' : 'Reverse Order'}
            </button>
            <button
              type="button"
              onClick={insertBlankPage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 text-xs font-medium cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              {isTr ? 'Boş Sayfa Ekle' : 'Add Blank Page'}
            </button>
            <button
              type="button"
              onClick={resetAllRotations}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 text-xs cursor-pointer"
            >
              {isTr ? 'Döndürmeleri Sıfırla' : 'Reset Rotations'}
            </button>
          </div>

          {/* Draggable Thumbnail Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {pages.map((page, idx) => {
              const effLandscape = getEffectiveLandscape(page);
              const badgeColor =
                fileColorMap.get(page.sourceFileId) ||
                'bg-zinc-800 text-zinc-300 border-zinc-700';

              return (
                <div
                  key={page.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDragLeave={() => setDragOverIndex(null)}
                  onDrop={() => handleDropReorder(idx)}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`group rounded-2xl border bg-zinc-900/70 p-3 flex flex-col gap-2.5 transition-all ${
                    dragOverIndex === idx
                      ? 'border-indigo-400 ring-2 ring-indigo-500/30 scale-[1.01]'
                      : 'border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  {/* Card Top Bar */}
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-zinc-500 cursor-grab shrink-0" />
                      <span className="text-xs font-mono font-semibold text-zinc-200">
                        #{idx + 1}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                          effLandscape
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {effLandscape
                          ? isTr
                            ? 'Yatay'
                            : 'Landscape'
                          : isTr
                            ? 'Dikey'
                            : 'Portrait'}
                      </span>
                    </div>
                    {page.rotationDelta !== 0 && (
                      <span className="text-[10px] font-mono text-indigo-400">
                        {page.rotationDelta}°
                      </span>
                    )}
                  </div>

                  {/* Preview Box */}
                  <div className="relative h-44 rounded-xl bg-zinc-950/80 border border-zinc-800/80 flex items-center justify-center overflow-hidden p-2">
                    {page.sourceFileId === '__blank__' ? (
                      <div className="w-24 h-32 bg-white/95 rounded shadow flex items-center justify-center text-[11px] text-zinc-500 font-medium">
                        {isTr ? 'Boş A4' : 'Blank A4'}
                      </div>
                    ) : (
                      <img
                        src={page.dataUrl}
                        alt={`Page ${idx + 1}`}
                        draggable={false}
                        style={{
                          transform: `rotate(${page.rotationDelta}deg)`,
                          maxWidth:
                            page.rotationDelta % 180 === 90 ? '140px' : '100%',
                          maxHeight:
                            page.rotationDelta % 180 === 90 ? '140px' : '100%',
                        }}
                        className="object-contain rounded shadow-sm transition-transform duration-200"
                      />
                    )}
                  </div>

                  {/* Source File Badge */}
                  <div
                    className={`px-2 py-0.5 rounded-md border text-[10px] truncate ${badgeColor}`}
                    title={page.sourceFileName}
                  >
                    {page.sourceFileName}
                    {page.pageIndex >= 0 ? ` · s.${page.pageIndex + 1}` : ''}
                  </div>

                  {/* Per-Page Controls: Rotate Left, Rotate Right, Reorder, Duplicate, Delete */}
                  <div className="flex items-center justify-between gap-1 pt-0.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => rotatePage(page.id, -90)}
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-indigo-500/20 hover:text-indigo-300 text-zinc-300 transition-colors cursor-pointer"
                        title={isTr ? 'Sola döndür (-90°)' : 'Rotate Left (-90°)'}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotatePage(page.id, 90)}
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-indigo-500/20 hover:text-indigo-300 text-zinc-300 transition-colors cursor-pointer"
                        title={isTr ? 'Sağa döndür (+90°)' : 'Rotate Right (+90°)'}
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePage(idx, -1)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 disabled:opacity-25 cursor-pointer"
                        title={isTr ? 'Sola taşı' : 'Move left'}
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pages.length - 1}
                        onClick={() => movePage(idx, 1)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 disabled:opacity-25 cursor-pointer"
                        title={isTr ? 'Sağa taşı' : 'Move right'}
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicatePage(idx)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
                        title={isTr ? 'Sayfayı çoğalt' : 'Duplicate page'}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePage(idx)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title={isTr ? 'Sayfayı sil' : 'Delete page'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Output Settings & Merge Action Bar */}
      {pages.length > 0 && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-indigo-400" />
                  {isTr ? 'Çıktı Sayfa Boyutu & Yönü' : 'Output Page Framing'}
                </span>
              </label>
              <select
                value={globalSizeMode}
                onChange={(e) => setGlobalSizeMode(e.target.value as GlobalMergeSizeMode)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
              >
                <option value="original">
                  {isTr
                    ? 'Orijinal boyutları koru (döndürmeleri uygula)'
                    : 'Keep original sizes (apply rotations)'}
                </option>
                <option value="portrait-a4">
                  {isTr
                    ? 'Tüm sayfaları Dikey A4 kağıda sığdır (Baskı için ideal)'
                    : 'Standardize all pages to Portrait A4 (Best for printing)'}
                </option>
                <option value="landscape-a4">
                  {isTr
                    ? 'Tüm sayfaları Yatay A4 kağıda sığdır'
                    : 'Standardize all pages to Landscape A4'}
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                {isTr ? 'Çıktı Dosya Adı' : 'Output Filename'}
              </label>
              <input
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={merging || pages.length === 0}
            onClick={handleMerge}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white font-semibold text-sm shadow-lg shadow-indigo-500/20 transition-colors cursor-pointer shrink-0"
          >
            {merging ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {isTr ? 'Birleştiriliyor...' : 'Merging...'}
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                {isTr ? `PDF Birleştir (${pages.length} sayfa)` : `Merge PDF (${pages.length} pages)`}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
