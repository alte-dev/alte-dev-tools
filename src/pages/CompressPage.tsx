import { useState, useCallback } from 'react';
import {
  Image as ImageIcon,
  FileText,
  Video,
  Film,
  Play,
  Archive,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { DropZone } from '../components/DropZone';
import { QueueItem, QueueList } from '../components/QueueList';
import { downloadAllAsZip } from '../engines/format';
import { processImageFile } from '../engines/imageEngine';
import { compressPdfFile, PdfPreset } from '../engines/pdfEngine';
import {
  compressVideoFile,
  isWebCodecsSupported,
  VideoOutputContainer,
  VideoQualityPreset,
} from '../engines/videoEngine';
import { compressGifFile } from '../engines/gifEngine';
import { useLanguage } from '../i18n/LanguageContext';

type CompressTab = 'image' | 'pdf' | 'video' | 'gif';

export function CompressPage() {
  const { t } = useLanguage();
  const [tab, setTab] = useState<CompressTab>('image');

  const [queues, setQueues] = useState<Record<CompressTab, QueueItem[]>>({
    image: [],
    pdf: [],
    video: [],
    gif: [],
  });
  const [isRunning, setIsRunning] = useState(false);

  // Image compress options
  const [imgQuality, setImgQuality] = useState(78);
  const [imgLossless, setImgLossless] = useState(false);

  // PDF compress options
  const [pdfPreset, setPdfPreset] = useState<PdfPreset>('ebook');

  // Video compress options
  const [videoQuality, setVideoQuality] = useState<VideoQualityPreset>('medium');
  const [videoFormat, setVideoFormat] = useState<VideoOutputContainer>('mp4');
  const [removeAudio, setRemoveAudio] = useState(false);

  // GIF compress options
  const [gifLossy, setGifLossy] = useState(80);
  const [gifColors, setGifColors] = useState(128);
  const [gifScale, setGifScale] = useState(100);

  const updateItem = useCallback(
    (targetTab: CompressTab, id: string, patch: Partial<QueueItem>) => {
      setQueues((prev) => ({
        ...prev,
        [targetTab]: prev[targetTab].map((x) =>
          x.id === id ? { ...x, ...patch } : x
        ),
      }));
    },
    []
  );

  const runQueue = async (targetTab: CompressTab, itemsToRun: QueueItem[]) => {
    setIsRunning(true);
    for (const item of itemsToRun) {
      updateItem(targetTab, item.id, {
        status: 'processing',
        progress: targetTab === 'video' ? 0 : undefined,
        error: undefined,
      });

      try {
        let result: { blob: Blob; filename: string };
        if (targetTab === 'image') {
          result = await processImageFile(item.file, {
            outputFormat: 'auto',
            quality: imgQuality,
            lossless: imgLossless,
          });
        } else if (targetTab === 'pdf') {
          result = await compressPdfFile(item.file, pdfPreset);
        } else if (targetTab === 'video') {
          result = await compressVideoFile(item.file, {
            quality: videoQuality,
            format: videoFormat,
            removeAudio,
            onProgress: (p) => updateItem(targetTab, item.id, { progress: p }),
          });
        } else {
          result = await compressGifFile(item.file, {
            lossy: gifLossy,
            colors: gifColors,
            scale: gifScale,
          });
        }

        updateItem(targetTab, item.id, {
          status: 'done',
          progress: 1,
          outputBlob: result.blob,
          outputFilename: result.filename,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Compression failed';
        updateItem(targetTab, item.id, {
          status: 'error',
          error: msg,
        });
      }
    }
    setIsRunning(false);
  };

  const handleFilesAdded = (files: File[]) => {
    const newItems: QueueItem[] = files.map((file) => ({
      id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
      file,
      status: 'pending',
    }));
    setQueues((prev) => ({
      ...prev,
      [tab]: [...prev[tab], ...newItems],
    }));
  };

  const currentItems = queues[tab];
  const pendingItems = currentItems.filter(
    (x) => x.status === 'pending' || x.status === 'error'
  );
  const doneItems = currentItems.filter(
    (x) => x.status === 'done' && x.outputBlob && x.outputFilename
  );

  const tabs: { id: CompressTab; label: string; icon: React.ReactNode }[] = [
    { id: 'image', label: t('tabImage'), icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'pdf', label: t('tabPdf'), icon: <FileText className="w-4 h-4" /> },
    { id: 'video', label: t('tabVideo'), icon: <Video className="w-4 h-4" /> },
    { id: 'gif', label: t('tabGif'), icon: <Film className="w-4 h-4" /> },
  ];

  const acceptByTab: Record<CompressTab, string> = {
    image: 'image/*,.heic,.heif,.avif,.webp,.svg',
    pdf: 'application/pdf,.pdf',
    video: 'video/*,.mp4,.mov,.webm,.mkv',
    gif: 'image/gif,.gif',
  };

  const hintByTab: Record<CompressTab, string> = {
    image: 'JPEG, PNG, WebP, AVIF, SVG, HEIC',
    pdf: 'PDF (Ghostscript WASM + pdf-lib)',
    video: 'MP4, WebM, MOV (WebCodecs Hardware-Accelerated)',
    gif: 'GIF (Gifsicle WASM)',
  };

  const videoSupported = isWebCodecsSupported();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          {t('toolCompressTitle')}
        </h1>
        <p className="text-sm text-zinc-400 mt-1">{t('toolCompressDesc')}</p>
      </div>

      {/* Mode Tabs */}
      <div className="inline-flex flex-wrap gap-1.5 p-1 rounded-2xl bg-zinc-900 border border-zinc-800">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab-specific Settings */}
      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4 sm:p-5">
        {tab === 'image' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <div className="flex justify-between text-xs font-medium text-zinc-400 mb-1.5">
                <span>{t('quality')}</span>
                <span className="font-mono text-zinc-200">{imgQuality}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={imgQuality}
                disabled={imgLossless}
                onChange={(e) => setImgQuality(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer disabled:opacity-40"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={imgLossless}
                onChange={(e) => setImgLossless(e.target.checked)}
                className="rounded border-zinc-700 bg-zinc-950 accent-emerald-500 w-4 h-4"
              />
              {t('lossless')}
            </label>
          </div>
        )}

        {tab === 'pdf' && (
          <div className="max-w-sm">
            <label className="block text-xs font-medium text-zinc-400 mb-1.5">
              {t('pdfPreset')}
            </label>
            <select
              value={pdfPreset}
              onChange={(e) => setPdfPreset(e.target.value as PdfPreset)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
            >
              <option value="screen">{t('pdfScreen')}</option>
              <option value="ebook">{t('pdfEbook')}</option>
              <option value="printer">{t('pdfPrinter')}</option>
            </select>
          </div>
        )}

        {tab === 'video' && (
          <div className="space-y-4">
            {!videoSupported && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-center gap-2.5 text-xs text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t('webCodecsUnsupported')}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  {t('videoQuality')}
                </label>
                <select
                  value={videoQuality}
                  onChange={(e) =>
                    setVideoQuality(e.target.value as VideoQualityPreset)
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="low">{t('videoLow')}</option>
                  <option value="medium">{t('videoMedium')}</option>
                  <option value="high">{t('videoHigh')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  {t('videoFormat')}
                </label>
                <select
                  value={videoFormat}
                  onChange={(e) =>
                    setVideoFormat(e.target.value as VideoOutputContainer)
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="mp4">MP4 (H.264 / AAC)</option>
                  <option value="webm">WebM (VP9 / Opus)</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none pb-2">
                <input
                  type="checkbox"
                  checked={removeAudio}
                  onChange={(e) => setRemoveAudio(e.target.checked)}
                  className="rounded border-zinc-700 bg-zinc-950 accent-emerald-500 w-4 h-4"
                />
                {t('removeAudio')}
              </label>
            </div>
          </div>
        )}

        {tab === 'gif' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="flex justify-between text-xs font-medium text-zinc-400 mb-1.5">
                <span>{t('gifLossy')}</span>
                <span className="font-mono text-zinc-200">{gifLossy}</span>
              </div>
              <input
                type="range"
                min={0}
                max={200}
                step={10}
                value={gifLossy}
                onChange={(e) => setGifLossy(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-zinc-400 mb-1.5">
                <span>{t('gifColors')}</span>
                <span className="font-mono text-zinc-200">{gifColors}</span>
              </div>
              <input
                type="range"
                min={16}
                max={256}
                step={16}
                value={gifColors}
                onChange={(e) => setGifColors(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-zinc-400 mb-1.5">
                <span>{t('gifScale')}</span>
                <span className="font-mono text-zinc-200">{gifScale}%</span>
              </div>
              <input
                type="range"
                min={25}
                max={100}
                step={5}
                value={gifScale}
                onChange={(e) => setGifScale(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      <DropZone
        accept={acceptByTab[tab]}
        allowFolder={tab === 'image'}
        onFilesAdded={handleFilesAdded}
        hint={hintByTab[tab]}
      />

      {currentItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {pendingItems.length > 0 && (
              <button
                type="button"
                disabled={isRunning || (tab === 'video' && !videoSupported)}
                onClick={() => void runQueue(tab, pendingItems)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {t('compressAll')} ({pendingItems.length})
              </button>
            )}

            {doneItems.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  void downloadAllAsZip(
                    doneItems.map((x) => ({
                      blob: x.outputBlob!,
                      filename: x.outputFilename!,
                    })),
                    `alte-compressed-${tab}.zip`
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-medium transition-colors cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                {t('downloadAllZip')}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setQueues((prev) => ({ ...prev, [tab]: [] }))}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 text-xs font-medium transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t('clearAll')}
          </button>
        </div>
      )}

      <QueueList
        items={currentItems}
        onRemove={(id) =>
          setQueues((prev) => ({
            ...prev,
            [tab]: prev[tab].filter((x) => x.id !== id),
          }))
        }
        processingLabel={t('compressing')}
      />
    </div>
  );
}
