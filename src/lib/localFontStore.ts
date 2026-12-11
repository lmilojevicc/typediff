/**
 * Keeps local fonts across reloads, in this origin's IndexedDB; nothing leaves the
 * browser. Dropped files are kept as their raw bytes. Fonts from the Local Font Access
 * API cannot be kept as files without asking the user again, so only their names are
 * kept and the faces are looked up again on the next visit.
 */

export interface StoredFontFile {
  /** One per file: uploading the same file again replaces it. */
  key: string;
  fontId: string;
  fileName: string;
  data: ArrayBuffer;
  addedAt: number;
}

export interface StoredSystemFont {
  fontId: string;
  familyName: string;
  postscriptNames: string[];
}

const DB_NAME = "typediff-local-fonts";
const FILES = "files";
const SYSTEM = "system";
type StoreName = typeof FILES | typeof SYSTEM;

let dbPromise: Promise<IDBDatabase> | null = null;

// IndexedDB's request objects take a single handler each here.
/* eslint-disable unicorn/prefer-add-event-listener */
function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(FILES, { keyPath: "key" });
      request.result.createObjectStore(SYSTEM, { keyPath: "fontId" });
    };
    request.onsuccess = () => {
      const db = request.result;
      // A newer version of the app in another tab must not be blocked by this one.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("IndexedDB unavailable"));
  }).catch((err: unknown) => {
    dbPromise = null;
    throw err;
  });
  return dbPromise;
}

/** One transaction. It resolves only on commit: a full disk aborts it at that point. */
async function transact<T>(
  name: StoreName,
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T> | undefined,
): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const request = work(tx.objectStore(name));
    tx.oncomplete = () => resolve(request?.result);
    const fail = (): void => reject(tx.error ?? new Error("Storage transaction failed"));
    tx.onabort = fail;
    tx.onerror = fail;
  });
}

async function readAll<T>(name: StoreName): Promise<T[]> {
  const rows = await transact<T[]>(name, "readonly", (store) => store.getAll());
  return rows ?? [];
}

export async function readStoredFontFiles(): Promise<StoredFontFile[]> {
  const files = await readAll<StoredFontFile>(FILES);
  return files.toSorted((a, b) => a.addedAt - b.addedAt);
}

export function readStoredSystemFonts(): Promise<StoredSystemFont[]> {
  return readAll<StoredSystemFont>(SYSTEM);
}

/** Saves file by file, so one that does not fit does not lose the ones that do. */
export async function saveFontFiles(
  files: StoredFontFile[],
): Promise<{ unsaved: string[]; quotaExceeded: boolean }> {
  const unsaved: string[] = [];
  let quotaExceeded = false;
  for (const file of files) {
    try {
      // eslint-disable-next-line no-await-in-loop, react-doctor/async-await-in-loop -- see above
      await transact(FILES, "readwrite", (store) => store.put(file));
    } catch (err: unknown) {
      unsaved.push(file.fileName);
      if (err instanceof DOMException && err.name === "QuotaExceededError") {
        quotaExceeded = true;
      }
    }
  }
  return { unsaved, quotaExceeded };
}

export async function saveSystemFonts(fonts: StoredSystemFont[]): Promise<void> {
  await transact(SYSTEM, "readwrite", (store) => {
    for (const font of fonts) store.put(font);
    return undefined;
  });
}

export async function deleteStoredFont(fontId: string): Promise<void> {
  const files = await readStoredFontFiles();
  await transact(FILES, "readwrite", (store) => {
    for (const file of files) if (file.fontId === fontId) store.delete(file.key);
    return undefined;
  });
  await transact(SYSTEM, "readwrite", (store) => {
    store.delete(fontId);
    return undefined;
  });
}
