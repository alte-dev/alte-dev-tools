export interface FlipHistoryEntry {
  id: string;
  url: string;
  title: string;
  filename: string;
  pageCount: number;
  pdfSize: number;
  createdAt: number;
  pdfExpiresAt: number;
  hasCachedPdf: boolean;
}

interface CachedPdfRecord {
  id: string;
  blob: Blob;
  expiresAt: number;
}

const DB_NAME = 'alte-flipbook-history';
const DB_VERSION = 1;
const STORE_ENTRIES = 'entries';
const STORE_PDFS = 'pdfs';
export const PDF_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
        db.createObjectStore(STORE_ENTRIES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_PDFS)) {
        db.createObjectStore(STORE_PDFS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export async function saveHistoryWithPdf(
  meta: {
    id: string;
    url: string;
    title: string;
    filename: string;
    pageCount: number;
    pdfSize: number;
  },
  blob: Blob
): Promise<FlipHistoryEntry> {
  const db = await openDb();
  const now = Date.now();
  const expiresAt = now + PDF_CACHE_TTL_MS;

  let cached = false;
  try {
    const pdfTx = db.transaction(STORE_PDFS, 'readwrite');
    pdfTx.objectStore(STORE_PDFS).put({
      id: meta.id,
      blob,
      expiresAt,
    } satisfies CachedPdfRecord);
    await txDone(pdfTx);
    cached = true;
  } catch {
    // QuotaExceededError or storage restriction: fall back to link-only history
    cached = false;
  }

  const entry: FlipHistoryEntry = {
    ...meta,
    createdAt: now,
    pdfExpiresAt: cached ? expiresAt : 0,
    hasCachedPdf: cached,
  };

  const entryTx = db.transaction(STORE_ENTRIES, 'readwrite');
  entryTx.objectStore(STORE_ENTRIES).put(entry);
  await txDone(entryTx);
  db.close();

  return entry;
}

export async function listHistory(): Promise<FlipHistoryEntry[]> {
  const db = await openDb();
  const now = Date.now();

  const readTx = db.transaction(STORE_ENTRIES, 'readonly');
  const entries = await reqToPromise(
    readTx.objectStore(STORE_ENTRIES).getAll() as IDBRequest<FlipHistoryEntry[]>
  );

  const expiredIds: string[] = [];
  const updatedEntries = entries.map((entry) => {
    if (entry.hasCachedPdf && entry.pdfExpiresAt > 0 && now > entry.pdfExpiresAt) {
      expiredIds.push(entry.id);
      return { ...entry, hasCachedPdf: false, pdfExpiresAt: 0 };
    }
    return entry;
  });

  if (expiredIds.length > 0) {
    const cleanupTx = db.transaction([STORE_ENTRIES, STORE_PDFS], 'readwrite');
    const entryStore = cleanupTx.objectStore(STORE_ENTRIES);
    const pdfStore = cleanupTx.objectStore(STORE_PDFS);

    for (const id of expiredIds) {
      pdfStore.delete(id);
      const updated = updatedEntries.find((e) => e.id === id);
      if (updated) {
        entryStore.put(updated);
      }
    }
    await txDone(cleanupTx);
  }

  db.close();
  return updatedEntries.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getCachedPdf(id: string): Promise<Blob | null> {
  const db = await openDb();
  const now = Date.now();

  const tx = db.transaction(STORE_PDFS, 'readonly');
  const record = await reqToPromise(
    tx.objectStore(STORE_PDFS).get(id) as IDBRequest<CachedPdfRecord | undefined>
  );

  if (!record) {
    db.close();
    return null;
  }

  if (now > record.expiresAt) {
    const delTx = db.transaction([STORE_ENTRIES, STORE_PDFS], 'readwrite');
    delTx.objectStore(STORE_PDFS).delete(id);
    const existing = await reqToPromise(
      delTx.objectStore(STORE_ENTRIES).get(id) as IDBRequest<FlipHistoryEntry | undefined>
    );
    if (existing) {
      delTx
        .objectStore(STORE_ENTRIES)
        .put({ ...existing, hasCachedPdf: false, pdfExpiresAt: 0 });
    }
    await txDone(delTx);
    db.close();
    return null;
  }

  db.close();
  return record.blob;
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_ENTRIES, STORE_PDFS], 'readwrite');
  tx.objectStore(STORE_ENTRIES).delete(id);
  tx.objectStore(STORE_PDFS).delete(id);
  await txDone(tx);
  db.close();
}

export async function clearAllHistory(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_ENTRIES, STORE_PDFS], 'readwrite');
  tx.objectStore(STORE_ENTRIES).clear();
  tx.objectStore(STORE_PDFS).clear();
  await txDone(tx);
  db.close();
}
