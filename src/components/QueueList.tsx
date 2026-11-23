import {
  CheckCircle2,
  Download,
  Loader2,
  Trash2,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import {
  calcSavingsPercent,
  downloadBlob,
  formatBytes,
  getExtension,
} from '../engines/format';
import { useLanguage } from '../i18n/LanguageContext';

export type QueueStatus = 'pending' | 'processing' | 'done' | 'error';

export interface QueueItem {
  id: string;
  file: File;
  status: QueueStatus;
  progress?: number; // 0..1
  outputBlob?: Blob;
  outputFilename?: string;
  error?: string;
}

interface QueueListProps {
  items: QueueItem[];
  onRemove: (id: string) => void;
  processingLabel: string;
}

export function QueueList({
  items,
  onRemove,
  processingLabel,
}: QueueListProps) {
  const { t } = useLanguage();

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-zinc-800/70 bg-zinc-900/20 py-10 text-center text-sm text-zinc-500">
        {t('queueEmpty')}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((item) => {
        const ext = getExtension(item.file.name).toUpperCase() || 'FILE';
        const outExt = item.outputFilename
          ? getExtension(item.outputFilename).toUpperCase()
          : null;
        const savings = item.outputBlob
          ? calcSavingsPercent(item.file.size, item.outputBlob.size)
          : null;

        return (
          <div
            key={item.id}
            className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="shrink-0 px-2 py-1 rounded-md bg-zinc-800 border border-zinc-700/80 text-[11px] font-mono font-semibold text-zinc-200">
                {ext}
              </span>

              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-100 truncate">
                  {item.file.name}
                </p>

                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mt-0.5 font-mono">
                  <span>{formatBytes(item.file.size)}</span>

                  {item.status === 'done' && item.outputBlob && (
                    <>
                      <ArrowRight className="w-3 h-3 text-zinc-500" />
                      <span className="text-zinc-200">
                        {formatBytes(item.outputBlob.size)}
                      </span>
                      {outExt && outExt !== ext && (
                        <span className="text-indigo-400 font-sans font-medium">
                          ({outExt})
                        </span>
                      )}
                      {savings !== null && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[11px] font-sans font-medium ${
                            savings >= 0
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-amber-500/15 text-amber-400'
                          }`}
                        >
                          {savings >= 0
                            ? `-${savings}% ${t('saved')}`
                            : `+${Math.abs(savings)}% ${t('larger')}`}
                        </span>
                      )}
                    </>
                  )}

                  {item.status === 'processing' && (
                    <span className="text-indigo-400 font-sans inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      {processingLabel}
                      {typeof item.progress === 'number' &&
                        ` ${Math.round(item.progress * 100)}%`}
                    </span>
                  )}

                  {item.status === 'error' && (
                    <span className="text-rose-400 font-sans inline-flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {item.error || t('error')}
                    </span>
                  )}
                </div>

                {item.status === 'processing' &&
                  typeof item.progress === 'number' && (
                    <div className="w-48 h-1 bg-zinc-800 rounded-full overflow-hidden mt-1.5">
                      <div
                        className="h-full bg-indigo-500 transition-all duration-150"
                        style={{ width: `${Math.round(item.progress * 100)}%` }}
                      />
                    </div>
                  )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              {item.status === 'done' &&
                item.outputBlob &&
                item.outputFilename && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(item.outputBlob!, item.outputFilename!)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-medium transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('download')}
                  </button>
                )}

              {item.status === 'done' && (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 hidden sm:block" />
              )}

              <button
                type="button"
                onClick={() => onRemove(item.id)}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-colors cursor-pointer"
                aria-label="Remove"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
