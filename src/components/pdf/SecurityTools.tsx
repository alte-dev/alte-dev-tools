import { useState } from 'react';
import { Download, Loader2, ShieldAlert } from 'lucide-react';
import { DropZone } from '../DropZone';
import { useLanguage } from '../../i18n/LanguageContext';
import { baseNameWithoutExt, downloadBlob } from '../../engines/pdfToolkit/pdfHelpers';
import {
  compareTwoPdfs,
  flattenOrRasterizePdf,
  PdfMetadataInfo,
  protectPdf,
  readPdfMetadata,
  unlockPdf,
  writePdfMetadata,
} from '../../engines/pdfToolkit/convertSecurity';

interface SecurityToolsProps {
  toolId: string;
}

export function SecurityTools({ toolId }: SecurityToolsProps) {
  const { lang } = useLanguage();
  const isTr = lang === 'tr';

  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [secondFile, setSecondFile] = useState<File | null>(null);
  const [secondBytes, setSecondBytes] = useState<Uint8Array | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Protect / Unlock state
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [allowPrinting, setAllowPrinting] = useState(true);
  const [allowCopying, setAllowCopying] = useState(true);
  const [allowModifying, setAllowModifying] = useState(false);

  // Metadata state
  const [meta, setMeta] = useState<PdfMetadataInfo>({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
    pageCount: 0,
  });

  // Flatten / Rasterize state
  const [flatMode, setFlatMode] = useState<'flatten-forms' | 'rasterize'>('rasterize');
  const [flatScale, setFlatScale] = useState(2);

  // Compare state
  const [compareResults, setCompareResults] = useState<
    {
      pageNumber: number;
      leftUrl: string | null;
      rightUrl: string | null;
      diffUrl: string | null;
      diffPercent: number;
    }[]
  >([]);

  const handleFile = async (files: File[]) => {
    const f = files.find((x) => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    const b = new Uint8Array(await f.arrayBuffer());
    setFile(f);
    setBytes(b);
    setError(null);
    setCompareResults([]);

    if (toolId === 'metadata-pdf') {
      try {
        setMeta(await readPdfMetadata(b));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to read metadata');
      }
    }
  };

  const handleExecute = async () => {
    if (!bytes || !file) return;
    setProcessing(true);
    setProgress(null);
    setError(null);
    const base = baseNameWithoutExt(file.name);

    try {
      if (toolId === 'protect-pdf') {
        if (!userPassword) throw new Error(isTr ? 'Bir şifre girin.' : 'Enter a password.');
        const blob = await protectPdf(bytes, {
          userPassword,
          ownerPassword: ownerPassword || userPassword,
          allowPrinting,
          allowCopying,
          allowModifying,
        });
        downloadBlob(blob, `${base}_protected.pdf`);
      } else if (toolId === 'unlock-pdf') {
        if (!userPassword) throw new Error(isTr ? 'Mevcut PDF şifresini girin.' : 'Enter the current PDF password.');
        const blob = await unlockPdf(bytes, userPassword);
        downloadBlob(blob, `${base}_unlocked.pdf`);
      } else if (toolId === 'metadata-pdf') {
        const blob = await writePdfMetadata(bytes, {
          title: meta.title,
          author: meta.author,
          subject: meta.subject,
          keywords: meta.keywords,
          creator: meta.creator,
          producer: meta.producer,
        });
        downloadBlob(blob, `${base}_metadata.pdf`);
      } else if (toolId === 'flatten-rasterize') {
        const blob = await flattenOrRasterizePdf(bytes, flatMode, flatScale, (d, t) =>
          setProgress(`${d} / ${t}`)
        );
        downloadBlob(blob, `${base}_${flatMode}.pdf`);
      } else if (toolId === 'compare-pdfs') {
        if (!secondBytes) throw new Error(isTr ? 'Karşılaştırılacak 2. PDF dosyasını yükleyin.' : 'Upload the second PDF to compare.');
        const res = await compareTwoPdfs(bytes, secondBytes);
        setCompareResults(res);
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
          <span className="text-sm font-medium text-zinc-100">{file.name}</span>
          <button
            type="button"
            onClick={() => {
              setFile(null);
              setBytes(null);
              setCompareResults([]);
            }}
            className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
          >
            {isTr ? 'Değiştir' : 'Change'}
          </button>
        </div>
      )}

      {toolId === 'compare-pdfs' && file && (
        <div className="space-y-2">
          <p className="text-xs text-zinc-400">{isTr ? '2. PDF Dosyası (Karşılaştırılacak)' : '2nd PDF File (To Compare)'}</p>
          {!secondFile ? (
            <DropZone
              accept="application/pdf,.pdf"
              allowFolder={false}
              onFilesAdded={async (fs) => {
                const f = fs[0];
                if (!f) return;
                setSecondFile(f);
                setSecondBytes(new Uint8Array(await f.arrayBuffer()));
              }}
            />
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
              <span className="text-sm font-medium text-zinc-100">{secondFile.name}</span>
              <button
                type="button"
                onClick={() => {
                  setSecondFile(null);
                  setSecondBytes(null);
                  setCompareResults([]);
                }}
                className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 cursor-pointer"
              >
                {isTr ? 'Değiştir' : 'Change'}
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* === PROTECT PDF === */}
      {toolId === 'protect-pdf' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Açılış Şifresi (Zorunlu)' : 'Open Password (Required)'}</label>
              <input
                type="password"
                value={userPassword}
                onChange={(e) => setUserPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Yönetici Şifresi (Opsiyonel)' : 'Owner Password (Optional)'}</label>
              <input
                type="password"
                value={ownerPassword}
                onChange={(e) => setOwnerPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-5 pt-1 text-xs text-zinc-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={allowPrinting} onChange={(e) => setAllowPrinting(e.target.checked)} className="accent-indigo-500" />
              {isTr ? 'Yazdırmaya izin ver' : 'Allow Printing'}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={allowCopying} onChange={(e) => setAllowCopying(e.target.checked)} className="accent-indigo-500" />
              {isTr ? 'Metin kopyalamaya izin ver' : 'Allow Copying'}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={allowModifying} onChange={(e) => setAllowModifying(e.target.checked)} className="accent-indigo-500" />
              {isTr ? 'Düzenlemeye izin ver' : 'Allow Modifying'}
            </label>
          </div>
        </div>
      )}

      {/* === UNLOCK PDF === */}
      {toolId === 'unlock-pdf' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <label className="block text-xs text-zinc-400 mb-1.5">{isTr ? 'PDF Şifresi' : 'PDF Password'}</label>
          <input
            type="password"
            value={userPassword}
            onChange={(e) => setUserPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full max-w-sm rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
          />
        </div>
      )}

      {/* === METADATA EDITOR & SANITIZE === */}
      {toolId === 'metadata-pdf' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">
              {meta.pageCount} {isTr ? 'sayfa' : 'pages'}
            </span>
            <button
              type="button"
              onClick={() =>
                setMeta((prev) => ({
                  ...prev,
                  title: '',
                  author: '',
                  subject: '',
                  keywords: '',
                  creator: '',
                  producer: '',
                }))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs text-rose-300 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              {isTr ? 'Tüm Metadatayı Temizle (Sanitize)' : 'Clear All Metadata (Sanitize)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([
              ['title', isTr ? 'Başlık (Title)' : 'Title'],
              ['author', isTr ? 'Yazar (Author)' : 'Author'],
              ['subject', isTr ? 'Konu (Subject)' : 'Subject'],
              ['keywords', isTr ? 'Anahtar Kelimeler (virgülle)' : 'Keywords (comma-separated)'],
              ['creator', isTr ? 'Oluşturan (Creator)' : 'Creator'],
              ['producer', isTr ? 'Üretici (Producer)' : 'Producer'],
            ] as const).map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs text-zinc-400 mb-1">{label}</label>
                <input
                  type="text"
                  value={meta[key]}
                  onChange={(e) => setMeta((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* === FLATTEN / RASTERIZE === */}
      {toolId === 'flatten-rasterize' && file && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFlatMode('rasterize')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${flatMode === 'rasterize' ? 'bg-indigo-500 text-white' : 'bg-zinc-800 text-zinc-300'}`}
            >
              {isTr ? 'Tüm Sayfaları Görsele Çevir (Rasterize)' : 'Rasterize Pages to Images (Tamper-Proof)'}
            </button>
            <button
              type="button"
              onClick={() => setFlatMode('flatten-forms')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${flatMode === 'flatten-forms' ? 'bg-indigo-500 text-white' : 'bg-zinc-800 text-zinc-300'}`}
            >
              {isTr ? 'Sadece Form Alanlarını Düzleştir' : 'Flatten Form Fields Only'}
            </button>
          </div>
          {flatMode === 'rasterize' && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1">{isTr ? 'Kalite (DPI)' : 'Quality (DPI)'}</label>
              <select value={flatScale} onChange={(e) => setFlatScale(Number(e.target.value))} className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100">
                <option value={1.5}>108 DPI (Küçük boyut)</option>
                <option value={2}>144 DPI (Dengeli)</option>
                <option value={3}>216 DPI (Yüksek)</option>
              </select>
            </div>
          )}
        </div>
      )}

      {file && (
        <div className="flex items-center justify-end gap-3">
          {progress && <span className="text-xs font-mono text-zinc-400">{progress}</span>}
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
                {toolId === 'compare-pdfs'
                  ? isTr
                    ? 'PDF Dosyalarını Karşılaştır'
                    : 'Compare PDFs'
                  : isTr
                    ? 'Uygula & İndir'
                    : 'Apply & Download'}
              </>
            )}
          </button>
        </div>
      )}

      {/* === COMPARE RESULTS === */}
      {compareResults.length > 0 && (
        <div className="space-y-6">
          {compareResults.map((r) => (
            <div key={r.pageNumber} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-zinc-200">
                  {isTr ? `Sayfa ${r.pageNumber}` : `Page ${r.pageNumber}`}
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-mono ${
                    r.diffPercent === 0
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {r.diffPercent === 0
                    ? isTr
                      ? 'Birebir Aynı'
                      : 'Identical'
                    : `${r.diffPercent}% ${isTr ? 'fark' : 'diff'}`}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="text-center space-y-1">
                  <p className="text-[11px] text-zinc-400">PDF A</p>
                  {r.leftUrl ? <img src={r.leftUrl} alt="" className="mx-auto max-h-80 rounded bg-white" /> : <div className="h-40 rounded bg-zinc-950 flex items-center justify-center text-xs text-zinc-500">—</div>}
                </div>
                <div className="text-center space-y-1">
                  <p className="text-[11px] text-zinc-400">PDF B</p>
                  {r.rightUrl ? <img src={r.rightUrl} alt="" className="mx-auto max-h-80 rounded bg-white" /> : <div className="h-40 rounded bg-zinc-950 flex items-center justify-center text-xs text-zinc-500">—</div>}
                </div>
                <div className="text-center space-y-1">
                  <p className="text-[11px] text-rose-400">{isTr ? 'Fark (Kırmızı)' : 'Visual Diff (Red)'}</p>
                  {r.diffUrl ? <img src={r.diffUrl} alt="" className="mx-auto max-h-80 rounded bg-white" /> : <div className="h-40 rounded bg-zinc-950 flex items-center justify-center text-xs text-zinc-500">—</div>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
