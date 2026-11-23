import { useState, useCallback } from 'react';
import { Archive, Play, Trash2 } from 'lucide-react';
import { DropZone } from '../components/DropZone';
import { QueueItem, QueueList } from '../components/QueueList';
import { downloadAllAsZip } from '../engines/format';
import { ImageOutputFormat, processImageFile } from '../engines/imageEngine';
import { useLanguage } from '../i18n/LanguageContext';

const OUTPUT_FORMATS: { value: ImageOutputFormat; label: string }[] = [
  { value: 'webp', label: 'WebP' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'png', label: 'PNG' },
  { value: 'avif', label: 'AVIF' },
  { value: 'pdf', label: 'PDF' },
];

export function ConverterPage() {
  const { t } = useLanguage();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [outputFormat, setOutputFormat] = useState<ImageOutputFormat>('webp');
  const [quality, setQuality] = useState(82);
  const [maxDimension, setMaxDimension] = useState(0);
  const [autoConvert, setAutoConvert] = useState(true);
  const [isRunning, setIsRunning] = useState(false);

  const runItems = useCallback(
    async (
      targets: QueueItem[],
      fmt: ImageOutputFormat,
      q: number,
      maxDim: number
    ) => {
      setIsRunning(true);
      for (const item of targets) {
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id ? { ...x, status: 'processing', error: undefined } : x
          )
        );
        try {
          const result = await processImageFile(item.file, {
            outputFormat: fmt,
            quality: q,
            maxDimension: maxDim,
          });
          setItems((prev) =>
            prev.map((x) =>
              x.id === item.id
                ? {
                    ...x,
                    status: 'done',
                    outputBlob: result.blob,
                    outputFilename: result.filename,
                  }
                : x
            )
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Conversion failed';
          setItems((prev) =>
            prev.map((x) =>
              x.id === item.id ? { ...x, status: 'error', error: msg } : x
            )
          );
        }
      }
      setIsRunning(false);
    },
    []
  );

  const handleFilesAdded = (files: File[]) => {
    const newItems: QueueItem[] = files.map((file) => ({
      id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
      file,
      status: 'pending',
    }));
    setItems((prev) => [...prev, ...newItems]);
    if (autoConvert) {
      void runItems(newItems, outputFormat, quality, maxDimension);
    }
  };

  const pendingItems = items.filter(
    (x) => x.status === 'pending' || x.status === 'error'
  );
  const doneItems = items.filter(
    (x) => x.status === 'done' && x.outputBlob && x.outputFilename
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          {t('toolConverterTitle')}
        </h1>
        <p className="text-sm text-zinc-400 mt-1">{t('toolConverterDesc')}</p>
      </div>

      {/* Controls Bar */}
      <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
            {t('outputFormat')}
          </label>
          <div className="grid grid-cols-5 gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
            {OUTPUT_FORMATS.map((fmt) => (
              <button
                key={fmt.value}
                type="button"
                onClick={() => setOutputFormat(fmt.value)}
                className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  outputFormat === fmt.value
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs font-medium text-zinc-400 mb-1.5">
            <span>{t('quality')}</span>
            <span className="font-mono text-zinc-200">{quality}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            disabled={outputFormat === 'png'}
            className="w-full accent-indigo-500 cursor-pointer disabled:opacity-40"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
            {t('maxDimension')}
          </label>
          <select
            value={maxDimension}
            onChange={(e) => setMaxDimension(Number(e.target.value))}
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-indigo-500"
          >
            <option value={0}>{t('noResize')}</option>
            <option value={3840}>3840 px (4K)</option>
            <option value={1920}>1920 px (HD)</option>
            <option value={1280}>1280 px (Web)</option>
            <option value={800}>800 px (Thumb)</option>
          </select>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer select-none pb-2">
          <input
            type="checkbox"
            checked={autoConvert}
            onChange={(e) => setAutoConvert(e.target.checked)}
            className="rounded border-zinc-700 bg-zinc-950 accent-indigo-500 w-4 h-4"
          />
          {t('autoConvert')}
        </label>
      </div>

      <DropZone
        accept="image/*,.heic,.heif,.avif,.webp,.svg,.tiff,.tif,.bmp"
        onFilesAdded={handleFilesAdded}
        hint="PNG, JPEG, WebP, AVIF, HEIC/HEIF, SVG, GIF, BMP, TIFF"
      />

      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {pendingItems.length > 0 && (
              <button
                type="button"
                disabled={isRunning}
                onClick={() =>
                  void runItems(pendingItems, outputFormat, quality, maxDimension)
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {t('convertAll')} ({pendingItems.length})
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
                    'alte-converted-files.zip'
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
            onClick={() => setItems([])}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 text-xs font-medium transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t('clearAll')}
          </button>
        </div>
      )}

      <QueueList
        items={items}
        onRemove={(id) => setItems((prev) => prev.filter((x) => x.id !== id))}
        processingLabel={t('converting')}
      />
    </div>
  );
}
