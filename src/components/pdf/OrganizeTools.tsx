import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  FilePlus2,
  Loader2,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { DropZone } from '../DropZone';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  baseNameWithoutExt,
  downloadBlob,
  parsePageRanges,
  RenderedPageThumbnail,
  renderPdfThumbnails,
} from '../../engines/pdfToolkit/pdfHelpers';
import {
  addBlankPages,
  alternateMixPdfs,
  bookletPdf,
  combineToSinglePage,
  dividePagesPdf,
  mergePdfPages,
  MergePageSpec,
  nUpPdf,
  reversePdfPages,
  rotatePdfPages,
  splitPdfByGroups,
} from '../../engines/pdfToolkit/mergeOrganize';

interface OrganizeToolProps {
  toolId: string;
}

export function OrganizeTools({ toolId }: OrganizeToolProps) {
  const { lang } = useLanguage();
  const isTr = lang === 'tr';

  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [secondFile, setSecondFile] = useState<File | null>(null);
  const [secondBytes, setSecondBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<RenderedPageThumbnail[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Split / Extract / Delete state
  const [splitMode, setSplitMode] = useState<'ranges' | 'every-n' | 'burst'>('ranges');
  const [rangeInput, setRangeInput] = useState('1-2, 3-4');
  const [everyN, setEveryN] = useState(1);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [extractAsSeparate, setExtractAsSeparate] = useState(false);

  // Rotate state
  const [rotations, setRotations] = useState<Map<number, number>>(new Map());

  // Organize single PDF pages state
  const [orgPages, setOrgPages] = useState<MergePageSpec[]>([]);

  // Add Blank Page state
  const [blankMode, setBlankMode] = useState<'start' | 'end' | 'after-every' | 'at-position'>('end');
  const [blankPos, setBlankPos] = useState(1);
  const [blankCount, setBlankCount] = useState(1);
  const [blankSize, setBlankSize] = useState<'match' | 'A4' | 'Letter'>('match');

  // Alternate mix state
  const [reverseSecond, setReverseSecond] = useState(true);

  // N-Up state
  const [nUpCount, setNUpCount] = useState<2 | 4 | 6 | 9>(4);
  const [nUpOrient, setNUpOrient] = useState<'portrait' | 'landscape'>('portrait');

  // Posterize / Divide state
  const [divCols, setDivCols] = useState(2);
  const [divRows, setDivRows] = useState(1);

  const needsThumbs = [
    'split-pdf',
    'organize-pdf',
    'extract-pages',
    'delete-pages',
    'rotate-pdf',
  ].includes(toolId);

  const handlePrimaryFile = async (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    setLoading(true);
    setError(null);
    try {
      const b = new Uint8Array(await f.arrayBuffer());
      setFile(f);
      setBytes(b);
      setSelectedIndices(new Set());
      setRotations(new Map());

      if (needsThumbs) {
        const rendered = await renderPdfThumbnails(b, { maxWidth: 240 });
        setThumbs(rendered);
        if (toolId === 'organize-pdf') {
          setOrgPages(
            rendered.map((t) => ({
              id: `org_${t.pageIndex}_${Math.random().toString(36).slice(2, 6)}`,
              sourceFileId: 'primary',
              sourceFileName: f.name,
              pageIndex: t.pageIndex,
              rotationDelta: 0,
              fitMode: 'keep',
              width: t.width,
              height: t.height,
              isLandscape: t.isLandscape,
              dataUrl: t.dataUrl,
            }))
          );
        }
      } else {
        setThumbs([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load PDF');
    } finally {
      setLoading(false);
    }
  };

  const handleSecondFile = async (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    setSecondFile(f);
    setSecondBytes(new Uint8Array(await f.arrayBuffer()));
  };

  const toggleSelect = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const adjustRotation = (idx: number, delta: number) => {
    setRotations((prev) => {
      const next = new Map(prev);
      const curr = next.get(idx) ?? 0;
      next.set(idx, ((curr + delta) % 360 + 360) % 360);
      return next;
    });
  };

  const rotateBulk = (filter: 'all' | 'odd' | 'even' | 'landscape', delta: number) => {
    setRotations((prev) => {
      const next = new Map(prev);
      thumbs.forEach((t) => {
        const match =
          filter === 'all' ||
          (filter === 'odd' && (t.pageIndex + 1) % 2 === 1) ||
          (filter === 'even' && (t.pageIndex + 1) % 2 === 0) ||
          (filter === 'landscape' && t.isLandscape);
        if (match) {
          const curr = next.get(t.pageIndex) ?? 0;
          next.set(t.pageIndex, ((curr + delta) % 360 + 360) % 360);
        }
      });
      return next;
    });
  };

  const handleExecute = async () => {
    if (!bytes || !file) return;
    setProcessing(true);
    setError(null);
    const base = baseNameWithoutExt(file.name);

    try {
      if (toolId === 'split-pdf') {
        const total = thumbs.length;
        let groups: number[][] = [];
        if (splitMode === 'burst') {
          groups = Array.from({ length: total }, (_, i) => [i]);
        } else if (splitMode === 'every-n') {
          const step = Math.max(1, everyN);
          for (let i = 0; i < total; i += step) {
            groups.push(Array.from({ length: Math.min(step, total - i) }, (_, k) => i + k));
          }
        } else {
          const parts = rangeInput.split(';').flatMap((s) => s.split(',')).map((s) => s.trim()).filter(Boolean);
          groups = parts.map((p) => parsePageRanges(p, total)).filter((g) => g.length > 0);
        }
        if (groups.length === 0) throw new Error(isTr ? 'Geçerli sayfa aralığı girin.' : 'Enter a valid page range.');
        const res = await splitPdfByGroups(bytes, file.name, groups);
        downloadBlob(res.blob, res.filename);
      } else if (toolId === 'extract-pages') {
        const indices =
          selectedIndices.size > 0
            ? Array.from(selectedIndices).sort((a, b) => a - b)
            : parsePageRanges(rangeInput, thumbs.length, { deduplicate: true });
        if (indices.length === 0) throw new Error(isTr ? 'En az bir sayfa seçin.' : 'Select at least one page.');
        const groups = extractAsSeparate ? indices.map((i) => [i]) : [indices];
        const res = await splitPdfByGroups(bytes, `${base}_extracted.pdf`, groups);
        downloadBlob(res.blob, res.filename);
      } else if (toolId === 'delete-pages') {
        const toDelete =
          selectedIndices.size > 0
            ? selectedIndices
            : new Set(parsePageRanges(rangeInput, thumbs.length, { deduplicate: true }));
        const remaining = thumbs.map((t) => t.pageIndex).filter((i) => !toDelete.has(i));
        if (remaining.length === 0) throw new Error(isTr ? 'Tüm sayfalar silinemez.' : 'Cannot delete all pages.');
        const res = await splitPdfByGroups(bytes, `${base}_cleaned.pdf`, [remaining]);
        downloadBlob(res.blob, `${base}_cleaned.pdf`);
      } else if (toolId === 'rotate-pdf') {
        const blob = await rotatePdfPages(bytes, rotations);
        downloadBlob(blob, `${base}_rotated.pdf`);
      } else if (toolId === 'organize-pdf') {
        const map = new Map<string, Uint8Array>([['primary', bytes]]);
        const blob = await mergePdfPages(map, orgPages);
        downloadBlob(blob, `${base}_organized.pdf`);
      } else if (toolId === 'reverse-pages') {
        const blob = await reversePdfPages(bytes);
        downloadBlob(blob, `${base}_reversed.pdf`);
      } else if (toolId === 'add-blank-page') {
        const blob = await addBlankPages(bytes, blankMode, {
          position: Math.max(0, blankPos - 1),
          count: blankCount,
          sizeKey: blankSize === 'match' ? undefined : blankSize,
        });
        downloadBlob(blob, `${base}_blank.pdf`);
      } else if (toolId === 'alternate-mix') {
        if (!secondBytes) throw new Error(isTr ? 'İkinci PDF dosyasını da yükleyin.' : 'Upload the second PDF file as well.');
        const blob = await alternateMixPdfs(bytes, secondBytes, reverseSecond);
        downloadBlob(blob, `${base}_mixed.pdf`);
      } else if (toolId === 'nup-pdf') {
        const blob = await nUpPdf(bytes, nUpCount, { orientation: nUpOrient });
        downloadBlob(blob, `${base}_${nUpCount}up.pdf`);
      } else if (toolId === 'booklet-pdf') {
        const blob = await bookletPdf(bytes);
        downloadBlob(blob, `${base}_booklet.pdf`);
      } else if (toolId === 'combine-single-page') {
        const blob = await combineToSinglePage(bytes, 0);
        downloadBlob(blob, `${base}_single_page.pdf`);
      } else if (toolId === 'posterize-pdf') {
        const blob = await dividePagesPdf(bytes, divCols, divRows);
        downloadBlob(blob, `${base}_divided_${divCols}x${divRows}.pdf`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {!file ? (
        <DropZone accept="application/pdf,.pdf" allowFolder={false} onFilesAdded={handlePrimaryFile} />
      ) : (
        <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
          <div className="text-sm">
            <span className="font-medium text-zinc-100">{file.name}</span>
            {thumbs.length > 0 && (
              <span className="ml-2 text-xs text-zinc-400">
                ({thumbs.length} {isTr ? 'sayfa' : 'pages'})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setFile(null);
              setBytes(null);
              setThumbs([]);
              setOrgPages([]);
            }}
            className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
          >
            {isTr ? 'Dosyayı Değiştir' : 'Change File'}
          </button>
        </div>
      )}

      {/* Second file dropzone for Alternate & Mix */}
      {toolId === 'alternate-mix' && file && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-zinc-400">
            {isTr ? '2. PDF Dosyası (Örn. Arka Yüz Taramaları)' : '2nd PDF File (e.g. Back-side Scans)'}
          </p>
          {!secondFile ? (
            <DropZone accept="application/pdf,.pdf" allowFolder={false} onFilesAdded={handleSecondFile} />
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
              <span className="text-sm font-medium text-zinc-100">{secondFile.name}</span>
              <button
                type="button"
                onClick={() => {
                  setSecondFile(null);
                  setSecondBytes(null);
                }}
                className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
              >
                {isTr ? 'Değiştir' : 'Change'}
              </button>
            </div>
          )}
          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={reverseSecond}
              onChange={(e) => setReverseSecond(e.target.checked)}
              className="rounded accent-indigo-500"
            />
            {isTr
              ? '2. PDF sayfalarını ters çevirerek harmanla (çift taraflı tarayıcı modu)'
              : 'Reverse 2nd PDF pages while interleaving (duplex scanner mode)'}
          </label>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-2 py-6 text-sm text-indigo-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{isTr ? 'Sayfalar yükleniyor...' : 'Loading pages...'}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* === SPLIT OPTIONS === */}
      {toolId === 'split-pdf' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {([
              ['ranges', isTr ? 'Özel Aralıklar' : 'Custom Ranges'],
              ['every-n', isTr ? 'Her N Sayfada Bir' : 'Every N Pages'],
              ['burst', isTr ? 'Her Sayfa Ayrı PDF (ZIP)' : 'Burst All Pages (ZIP)'],
            ] as const).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setSplitMode(m)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                  splitMode === m
                    ? 'bg-indigo-500 text-white'
                    : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {splitMode === 'ranges' && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">
                {isTr ? 'Aralıklar (virgülle ayır, örn: 1-3, 4-6, 7)' : 'Ranges (comma-separated, e.g. 1-3, 4-6, 7)'}
              </label>
              <input
                type="text"
                value={rangeInput}
                onChange={(e) => setRangeInput(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
          )}

          {splitMode === 'every-n' && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">
                {isTr ? 'Her parçadaki sayfa sayısı' : 'Pages per split PDF'}
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, thumbs.length)}
                value={everyN}
                onChange={(e) => setEveryN(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-32 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
          )}
        </div>
      )}

      {/* === EXTRACT / DELETE VISUAL PICKER === */}
      {(toolId === 'extract-pages' || toolId === 'delete-pages') && thumbs.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
            <div className="text-xs text-zinc-300">
              {toolId === 'extract-pages'
                ? isTr
                  ? `Ayıklanacak sayfaları tıkla (${selectedIndices.size} seçili)`
                  : `Click pages to extract (${selectedIndices.size} selected)`
                : isTr
                  ? `Silinecek sayfaları tıkla (${selectedIndices.size} seçili)`
                  : `Click pages to delete (${selectedIndices.size} selected)`}
            </div>
            {toolId === 'extract-pages' && (
              <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={extractAsSeparate}
                  onChange={(e) => setExtractAsSeparate(e.target.checked)}
                  className="accent-indigo-500"
                />
                {isTr ? 'Her sayfayı ayrı PDF (ZIP) olarak indir' : 'Export each page as separate PDF (ZIP)'}
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
            {thumbs.map((t) => {
              const selected = selectedIndices.has(t.pageIndex);
              const activeRing =
                toolId === 'delete-pages'
                  ? 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-500/10'
                  : 'border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-500/10';
              return (
                <button
                  key={t.pageIndex}
                  type="button"
                  onClick={() => toggleSelect(t.pageIndex)}
                  className={`rounded-xl border p-2.5 text-center transition-all cursor-pointer ${
                    selected ? activeRing : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                  }`}
                >
                  <img
                    src={t.dataUrl}
                    alt={`Page ${t.pageIndex + 1}`}
                    className={`mx-auto h-36 object-contain rounded ${selected && toolId === 'delete-pages' ? 'opacity-40' : ''}`}
                  />
                  <div className="mt-2 text-xs font-mono text-zinc-300">
                    #{t.pageIndex + 1}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* === ROTATE PDF VISUAL GRID === */}
      {toolId === 'rotate-pdf' && thumbs.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
            <button
              type="button"
              onClick={() => rotateBulk('all', -90)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
            >
              {isTr ? 'Tümünü Sola (-90°)' : 'All Left (-90°)'}
            </button>
            <button
              type="button"
              onClick={() => rotateBulk('all', 90)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
            >
              {isTr ? 'Tümünü Sağa (+90°)' : 'All Right (+90°)'}
            </button>
            <button
              type="button"
              onClick={() => rotateBulk('landscape', 90)}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-xs text-amber-300 cursor-pointer"
            >
              {isTr ? 'Sadece Yatayları +90° Döndür' : 'Rotate Landscape Only +90°'}
            </button>
            <button
              type="button"
              onClick={() => rotateBulk('odd', 90)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
            >
              {isTr ? 'Tek Sayfalar +90°' : 'Odd Pages +90°'}
            </button>
            <button
              type="button"
              onClick={() => rotateBulk('even', 90)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
            >
              {isTr ? 'Çift Sayfalar +90°' : 'Even Pages +90°'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {thumbs.map((t) => {
              const rot = rotations.get(t.pageIndex) ?? 0;
              return (
                <div
                  key={t.pageIndex}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 flex flex-col items-center gap-2.5"
                >
                  <div className="w-full flex items-center justify-between text-xs font-mono text-zinc-400">
                    <span>#{t.pageIndex + 1}</span>
                    {rot !== 0 && <span className="text-indigo-400">{rot}°</span>}
                  </div>
                  <div className="h-40 w-full rounded-xl bg-zinc-950/80 flex items-center justify-center overflow-hidden p-2">
                    <img
                      src={t.dataUrl}
                      alt={`Page ${t.pageIndex + 1}`}
                      style={{
                        transform: `rotate(${rot}deg)`,
                        maxWidth: rot % 180 === 90 ? '130px' : '100%',
                        maxHeight: rot % 180 === 90 ? '130px' : '100%',
                      }}
                      className="object-contain rounded transition-transform duration-200"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => adjustRotation(t.pageIndex, -90)}
                      className="p-1.5 rounded-lg bg-zinc-800 hover:bg-indigo-500/20 text-zinc-200 cursor-pointer"
                      title="-90°"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustRotation(t.pageIndex, 90)}
                      className="p-1.5 rounded-lg bg-zinc-800 hover:bg-indigo-500/20 text-zinc-200 cursor-pointer"
                      title="+90°"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* === ORGANIZE SINGLE PDF === */}
      {toolId === 'organize-pdf' && orgPages.length > 0 && (
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() =>
                setOrgPages((prev) => [
                  ...prev,
                  {
                    id: `blank_${Date.now()}`,
                    sourceFileId: '__blank__',
                    sourceFileName: isTr ? 'Boş Sayfa' : 'Blank Page',
                    pageIndex: -1,
                    rotationDelta: 0,
                    width: 595.28,
                    height: 841.89,
                    isLandscape: false,
                    dataUrl: '',
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              {isTr ? 'Boş Sayfa Ekle' : 'Add Blank Page'}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {orgPages.map((p, idx) => (
              <div
                key={p.id}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 flex flex-col gap-2"
              >
                <div className="flex justify-between text-xs font-mono text-zinc-400">
                  <span>#{idx + 1}</span>
                  {p.rotationDelta !== 0 && <span className="text-indigo-400">{p.rotationDelta}°</span>}
                </div>
                <div className="h-36 rounded-xl bg-zinc-950/80 flex items-center justify-center overflow-hidden p-2">
                  {p.sourceFileId === '__blank__' ? (
                    <div className="w-20 h-28 bg-white rounded flex items-center justify-center text-[10px] text-zinc-500">
                      Blank
                    </div>
                  ) : (
                    <img
                      src={p.dataUrl}
                      alt=""
                      style={{
                        transform: `rotate(${p.rotationDelta}deg)`,
                        maxWidth: p.rotationDelta % 180 === 90 ? '120px' : '100%',
                        maxHeight: p.rotationDelta % 180 === 90 ? '120px' : '100%',
                      }}
                      className="object-contain rounded"
                    />
                  )}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setOrgPages((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, rotationDelta: (x.rotationDelta + 270) % 360 } : x
                          )
                        )
                      }
                      className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOrgPages((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, rotationDelta: (x.rotationDelta + 90) % 360 } : x
                          )
                        )
                      }
                      className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        setOrgPages((prev) => {
                          const n = [...prev];
                          [n[idx], n[idx - 1]] = [n[idx - 1], n[idx]];
                          return n;
                        })
                      }
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orgPages.length - 1}
                      onClick={() =>
                        setOrgPages((prev) => {
                          const n = [...prev];
                          [n[idx], n[idx + 1]] = [n[idx + 1], n[idx]];
                          return n;
                        })
                      }
                      className="p-1 text-zinc-400 hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOrgPages((prev) => {
                          const n = [...prev];
                          n.splice(idx + 1, 0, { ...p, id: `${p.id}_c_${Date.now()}` });
                          return n;
                        })
                      }
                      className="p-1 text-zinc-400 hover:text-emerald-400 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrgPages((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-zinc-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === ADD BLANK PAGE OPTIONS === */}
      {toolId === 'add-blank-page' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Konum' : 'Position'}</label>
            <select
              value={blankMode}
              onChange={(e) => setBlankMode(e.target.value as typeof blankMode)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            >
              <option value="start">{isTr ? 'En Başa' : 'At Start'}</option>
              <option value="end">{isTr ? 'En Sona' : 'At End'}</option>
              <option value="after-every">{isTr ? 'Her Sayfadan Sonra' : 'After Every Page'}</option>
              <option value="at-position">{isTr ? 'Belirli Sayfadan Önce' : 'Before Specific Page'}</option>
            </select>
          </div>
          {blankMode === 'at-position' && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Sayfa No' : 'Page Number'}</label>
              <input
                type="number"
                min={1}
                value={blankPos}
                onChange={(e) => setBlankPos(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
          )}
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Boş Sayfa Adedi' : 'Blank Page Count'}</label>
            <input
              type="number"
              min={1}
              max={20}
              value={blankCount}
              onChange={(e) => setBlankCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Sayfa Boyutu' : 'Page Size'}</label>
            <select
              value={blankSize}
              onChange={(e) => setBlankSize(e.target.value as typeof blankSize)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            >
              <option value="match">{isTr ? 'Belgeyle Aynı' : 'Match Document'}</option>
              <option value="A4">A4</option>
              <option value="Letter">Letter</option>
            </select>
          </div>
        </div>
      )}

      {/* === N-UP OPTIONS === */}
      {toolId === 'nup-pdf' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Sayfa / Yaprak' : 'Pages per Sheet'}</label>
            <div className="flex gap-2">
              {([2, 4, 6, 9] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setNUpCount(n)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                    nUpCount === n ? 'bg-indigo-500 text-white' : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {n}-Up
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Kağıt Yönü' : 'Sheet Orientation'}</label>
            <select
              value={nUpOrient}
              onChange={(e) => setNUpOrient(e.target.value as 'portrait' | 'landscape')}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            >
              <option value="portrait">{isTr ? 'Dikey (Portrait)' : 'Portrait'}</option>
              <option value="landscape">{isTr ? 'Yatay (Landscape)' : 'Landscape'}</option>
            </select>
          </div>
        </div>
      )}

      {/* === POSTERIZE / DIVIDE OPTIONS === */}
      {toolId === 'posterize-pdf' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Yatay Bölme (Sütun)' : 'Columns (Horizontal Split)'}</label>
            <input
              type="number"
              min={1}
              max={4}
              value={divCols}
              onChange={(e) => setDivCols(Math.max(1, Math.min(4, parseInt(e.target.value, 10) || 1)))}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'Dikey Bölme (Satır)' : 'Rows (Vertical Split)'}</label>
            <input
              type="number"
              min={1}
              max={4}
              value={divRows}
              onChange={(e) => setDivRows(Math.max(1, Math.min(4, parseInt(e.target.value, 10) || 1)))}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            />
          </div>
        </div>
      )}

      {/* Action Button */}
      {file && (
        <div className="flex justify-end">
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
                {isTr ? 'İşle & İndir' : 'Process & Download'}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
