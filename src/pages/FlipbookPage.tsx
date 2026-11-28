import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  History,
  Link2,
  Loader2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  downloadFlipbookAsPdf,
  extractIdsFromUrl,
  FlipDownloadProgress,
} from '../engines/flipbookEngine';
import {
  clearAllHistory,
  deleteHistoryEntry,
  FlipHistoryEntry,
  getCachedPdf,
  listHistory,
  saveHistoryWithPdf,
} from '../engines/flipbookHistory';
import { downloadBlob, formatBytes } from '../engines/format';
import { useLanguage } from '../i18n/LanguageContext';

interface FlipTask {
  id: string;
  url: string;
  title: string;
  status: 'loading' | 'done' | 'error';
  stage: FlipDownloadProgress['stage'];
  currentPage: number;
  totalPages: number;
  percent: number;
  blob?: Blob;
  filename?: string;
  pageCount?: number;
  skippedPages?: number;
  error?: string;
}

function formatRemainingTime(expiresAt: number, lang: 'en' | 'tr'): string {
  const diffMs = Math.max(0, expiresAt - Date.now());
  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return lang === 'tr' ? `${totalMinutes} dk kaldı` : `${totalMinutes}m left`;
  }
  const hours = Math.ceil(totalMinutes / 60);
  return lang === 'tr' ? `${hours} sa kaldı` : `${hours}h left`;
}

function formatDateShort(ts: number, lang: 'en' | 'tr'): string {
  return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts);
}

export function FlipbookPage() {
  const { t, lang } = useLanguage();
  const [urlInput, setUrlInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<FlipTask[]>([]);
  const [history, setHistory] = useState<FlipHistoryEntry[]>([]);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());

  const refreshHistory = async () => {
    try {
      const items = await listHistory();
      setHistory(items);
    } catch (err) {
      console.warn('Failed to load flipbook history:', err);
    }
  };

  useEffect(() => {
    void refreshHistory();
  }, []);

  const updateTask = (id: string, patch: Partial<FlipTask>) => {
    setTasks((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const startTask = async (rawUrl: string, existingId?: string) => {
    const trimmed = rawUrl.trim();
    const ids = extractIdsFromUrl(trimmed);
    if (!ids) {
      setInputError(t('flipInvalidUrl'));
      return;
    }
    setInputError(null);

    const taskId = existingId ?? `${Date.now()}-${crypto.randomUUID()}`;
    const controller = new AbortController();
    controllersRef.current.set(taskId, controller);

    if (existingId) {
      updateTask(taskId, {
        status: 'loading',
        stage: 'config',
        currentPage: 0,
        totalPages: 0,
        percent: 0,
        error: undefined,
        blob: undefined,
        filename: undefined,
      });
    } else {
      const newTask: FlipTask = {
        id: taskId,
        url: trimmed,
        title: ids.id2,
        status: 'loading',
        stage: 'config',
        currentPage: 0,
        totalPages: 0,
        percent: 0,
      };
      setTasks((prev) => [newTask, ...prev]);
      setUrlInput('');
    }

    try {
      const result = await downloadFlipbookAsPdf(trimmed, {
        signal: controller.signal,
        onMeta: (meta) => {
          updateTask(taskId, {
            title: meta.title,
            totalPages: meta.pageCount,
          });
        },
        onProgress: (p) => {
          updateTask(taskId, {
            stage: p.stage,
            currentPage: p.currentPage,
            totalPages: p.totalPages,
            percent: p.percent,
          });
        },
      });

      updateTask(taskId, {
        status: 'done',
        title: result.title,
        blob: result.blob,
        filename: result.filename,
        pageCount: result.pageCount,
        skippedPages: result.skippedPages,
        percent: 100,
      });

      try {
        await saveHistoryWithPdf(
          {
            id: `${ids.id1}/${ids.id2}`,
            url: trimmed,
            title: result.title,
            filename: result.filename,
            pageCount: result.pageCount,
            pdfSize: result.blob.size,
          },
          result.blob
        );
        await refreshHistory();
      } catch (err) {
        console.warn('Failed to save flipbook history:', err);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        updateTask(taskId, {
          status: 'error',
          error: t('flipCancelled'),
        });
      } else {
        const msg = err instanceof Error ? err.message : t('flipFailed');
        updateTask(taskId, {
          status: 'error',
          error: msg,
        });
      }
    } finally {
      controllersRef.current.delete(taskId);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void startTask(urlInput);
  };

  const handleCancel = (id: string) => {
    controllersRef.current.get(id)?.abort();
  };

  const handleRemove = (id: string) => {
    controllersRef.current.get(id)?.abort();
    controllersRef.current.delete(id);
    setTasks((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    for (const ctrl of controllersRef.current.values()) {
      ctrl.abort();
    }
    controllersRef.current.clear();
    setTasks([]);
  };

  const handleDownloadFromHistory = async (entry: FlipHistoryEntry) => {
    const cachedBlob = await getCachedPdf(entry.id);
    if (cachedBlob) {
      downloadBlob(cachedBlob, entry.filename);
    } else {
      await refreshHistory();
      void startTask(entry.url);
    }
  };

  const handleDeleteHistory = async (id: string) => {
    await deleteHistoryEntry(id);
    await refreshHistory();
  };

  const handleClearHistory = async () => {
    await clearAllHistory();
    setHistory([]);
  };

  const stageLabel = (task: FlipTask) => {
    if (task.stage === 'config') return t('flipStageConfig');
    if (task.stage === 'building') return t('flipStageBuilding');
    return `${t('flipStagePages')} (${task.currentPage}/${task.totalPages})`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          {t('toolFlipbookTitle')}
        </h1>
        <p className="text-sm text-zinc-400 mt-1">{t('toolFlipbookDesc')}</p>
      </div>

      {/* URL Input Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-zinc-800/80 bg-zinc-900/40 p-4 sm:p-5 space-y-3"
      >
        <label
          htmlFor="flipbook-url"
          className="block text-xs font-medium text-zinc-400"
        >
          {t('flipUrlLabel')}
        </label>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <BookOpen className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="flipbook-url"
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder={t('flipUrlPlaceholder')}
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70 transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={!urlInput.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-950 font-semibold text-sm transition-colors cursor-pointer shrink-0"
          >
            <Download className="w-4 h-4" />
            {t('flipStartBtn')}
          </button>
        </div>

        {inputError && (
          <p className="text-xs text-rose-400 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            {inputError}
          </p>
        )}

        <p className="text-xs text-zinc-500">{t('flipHint')}</p>
      </form>

      {/* Queue Header */}
      {tasks.length > 0 && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-400">{t('flipMultiHint')}</span>
          <button
            type="button"
            onClick={handleClearAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-300 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t('clearAll')}
          </button>
        </div>
      )}

      {/* Active Task List */}
      {tasks.length === 0 && history.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800/80 bg-zinc-900/20 py-12 px-4 text-center">
          <BookOpen className="w-8 h-8 text-zinc-600 mx-auto mb-3" />
          <p className="text-sm text-zinc-400">{t('flipEmpty')}</p>
        </div>
      ) : (
        tasks.length > 0 && (
          <div className="space-y-3">
            {tasks.map((task) => (
              <div
                key={task.id}
                className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {task.status === 'loading' && (
                        <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                      )}
                      {task.status === 'done' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      {task.status === 'error' && (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      )}
                      <h3 className="text-sm font-medium text-zinc-100 truncate">
                        {task.title}
                      </h3>
                    </div>
                    <p className="text-xs text-zinc-500 truncate mt-0.5">
                      {task.url}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {task.status === 'loading' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(task.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        {t('flipCancel')}
                      </button>
                    )}

                    {task.status === 'error' && (
                      <button
                        type="button"
                        onClick={() => void startTask(task.url, task.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {t('flipRetry')}
                      </button>
                    )}

                    {task.status === 'done' && task.blob && task.filename && (
                      <button
                        type="button"
                        onClick={() => downloadBlob(task.blob!, task.filename!)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {t('flipDownloadPdf')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemove(task.id)}
                      aria-label={t('clearAll')}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {task.status === 'loading' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>{stageLabel(task)}</span>
                      <span className="font-mono">{task.percent}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-amber-500 transition-all duration-200"
                        style={{ width: `${Math.max(4, task.percent)}%` }}
                      />
                    </div>
                  </div>
                )}

                {task.status === 'done' && task.blob && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-mono">
                      {formatBytes(task.blob.size)}
                    </span>
                    <span>
                      {task.pageCount} {t('flipPagesUnit')}
                    </span>
                    {task.skippedPages ? (
                      <span className="text-amber-400">
                        ({task.skippedPages} {t('flipSkippedUnit')})
                      </span>
                    ) : null}
                  </div>
                )}

                {task.status === 'error' && task.error && (
                  <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                    {task.error}
                  </p>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {/* Local Download History (PDF cached 24h, links kept permanently) */}
      {history.length > 0 && (
        <section className="pt-2 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                <History className="w-4 h-4 text-amber-400" />
                {t('flipHistoryTitle')}
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                {t('flipHistoryDesc')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-300 transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t('flipClearHistory')}
            </button>
          </div>

          <div className="space-y-2.5">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="rounded-2xl border border-zinc-800/70 bg-zinc-900/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-sm font-medium text-zinc-100 truncate">
                      {entry.title}
                    </h3>
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={entry.url}
                      className="text-zinc-500 hover:text-amber-400 transition-colors shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  <p className="text-xs text-zinc-500 truncate">{entry.url}</p>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    {entry.hasCachedPdf ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 font-mono">
                        <Clock className="w-3 h-3" />
                        {formatBytes(entry.pdfSize)} ·{' '}
                        {formatRemainingTime(entry.pdfExpiresAt, lang)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-800/80 border border-zinc-700/70 text-zinc-300">
                        <Link2 className="w-3 h-3" />
                        {t('flipLinkOnlyBadge')}
                      </span>
                    )}
                    <span>
                      {entry.pageCount} {t('flipPagesUnit')}
                    </span>
                    <span className="text-zinc-500">
                      · {formatDateShort(entry.createdAt, lang)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {entry.hasCachedPdf ? (
                    <button
                      type="button"
                      onClick={() => void handleDownloadFromHistory(entry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {t('flipDownloadPdf')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startTask(entry.url)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-zinc-950 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {t('flipRedownload')}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDeleteHistory(entry.id)}
                    aria-label={t('flipClearHistory')}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
