import React, { useRef, useState } from 'react';
import { Upload, FolderOpen, FilePlus2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface DropZoneProps {
  accept: string;
  allowFolder?: boolean;
  onFilesAdded: (files: File[]) => void;
  hint?: string;
}

async function readAllEntries(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    return new Promise((resolve) => {
      (entry as FileSystemFileEntry).file(
        (file) => resolve([file]),
        () => resolve([])
      );
    });
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    const files: File[] = [];
    const readBatch = (): Promise<FileSystemEntry[]> =>
      new Promise((resolve) => reader.readEntries(resolve, () => resolve([])));

    let batch = await readBatch();
    while (batch.length > 0) {
      for (const child of batch) {
        files.push(...(await readAllEntries(child)));
      }
      batch = await readBatch();
    }
    return files;
  }
  return [];
}

export function DropZone({
  accept,
  allowFolder = true,
  onFilesAdded,
  hint,
}: DropZoneProps) {
  const { t } = useLanguage();
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const items = Array.from(e.dataTransfer.items || []);
    const collected: File[] = [];

    const hasEntries = items.some((item) => typeof item.webkitGetAsEntry === 'function');
    if (hasEntries) {
      for (const item of items) {
        const entry = item.webkitGetAsEntry?.();
        if (entry) {
          collected.push(...(await readAllEntries(entry)));
        }
      }
    } else if (e.dataTransfer.files) {
      collected.push(...Array.from(e.dataTransfer.files));
    }

    if (collected.length > 0) {
      onFilesAdded(collected);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      onClick={() => fileInputRef.current?.click()}
      className={`relative rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center transition-all cursor-pointer ${
        isDragging
          ? 'border-indigo-400 bg-indigo-500/10 scale-[1.005]'
          : 'border-zinc-800 bg-zinc-900/40 hover:border-zinc-700 hover:bg-zinc-900/70'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) onFilesAdded(files);
          e.target.value = '';
        }}
      />

      {allowFolder && (
        <input
          ref={folderInputRef}
          type="file"
          multiple
          // @ts-expect-error webkitdirectory is supported in modern browsers
          webkitdirectory=""
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            if (files.length > 0) onFilesAdded(files);
            e.target.value = '';
          }}
        />
      )}

      <div className="mx-auto w-12 h-12 rounded-xl bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center mb-4">
        <Upload className="w-5 h-5 text-indigo-400" />
      </div>

      <p className="text-base font-medium text-zinc-100">{t('dropTitle')}</p>
      <p className="text-sm text-zinc-400 mt-1">{t('dropSubtitle')}</p>
      {hint && <p className="text-xs text-zinc-500 mt-2">{hint}</p>}

      <div
        className="mt-5 flex flex-wrap items-center justify-center gap-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium border border-zinc-700 transition-colors cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          {t('pickFiles')}
        </button>

        {allowFolder && (
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs font-medium border border-zinc-800 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            {t('pickFolder')}
          </button>
        )}
      </div>
    </div>
  );
}
