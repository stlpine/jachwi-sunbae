// Contract page photos kept on this device only, in IndexedDB, so a source sentence
// can be shown on its page later. The server keeps no contract images (SPEC 10).

const DB = "jachwi";
const STORE = "pages";
const KEEP = 5; // analyses whose pages are kept; older ones are dropped

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>) {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

type Entry = { savedAt: number; pages: Blob[] };

export async function savePages(analysisId: string, pages: Blob[]): Promise<void> {
  await run("readwrite", (s) => s.put({ savedAt: Date.now(), pages } satisfies Entry, analysisId));
  const keys = (await run("readonly", (s) => s.getAllKeys())) as string[];
  const entries = (await run("readonly", (s) => s.getAll())) as Entry[];
  const old = keys
    .map((key, i) => ({ key, savedAt: entries[i]?.savedAt ?? 0 }))
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(KEEP);
  for (const { key } of old) await run("readwrite", (s) => s.delete(key));
}

// Null when this device has no pages for it (opened from a record link, or dropped).
export async function loadPages(analysisId: string): Promise<Blob[] | null> {
  try {
    const entry = (await run("readonly", (s) => s.get(analysisId))) as Entry | undefined;
    return entry?.pages ?? null;
  } catch {
    return null;
  }
}
