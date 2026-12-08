import JSZip from 'jszip';
import type { DocumentFile } from '../types/dms';

const DB_NAME = 'ip_phone_dms_vault';
const DB_VERSION = 1;
const STORE_NAME = 'original_files';

export interface VaultRecord {
  documentId: string;
  fileName: string;
  folderPath: string;
  mimeType: string;
  blob: Blob;
  savedAt: number;
}

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'documentId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOriginalFile(
  documentId: string,
  file: File,
  folderPath: string,
): Promise<void> {
  const db = await openVaultDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: VaultRecord = {
      documentId,
      fileName: file.name,
      folderPath,
      mimeType: file.type || 'application/octet-stream',
      blob: file,
      savedAt: Date.now(),
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getOriginalFile(documentId: string): Promise<VaultRecord | null> {
  const db = await openVaultDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(documentId);
    req.onsuccess = () => resolve((req.result as VaultRecord) || null);
    req.onerror = () => reject(req.error);
  });
}

export async function listVaultDocumentIds(): Promise<Set<string>> {
  const db = await openVaultDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAllKeys();
    req.onsuccess = () => {
      const keys = (req.result as string[]) || [];
      resolve(new Set(keys));
    };
    req.onerror = () => reject(req.error);
  });
}

export async function downloadOriginalFile(
  documentId: string,
  fallbackFileName?: string,
): Promise<boolean> {
  const record = await getOriginalFile(documentId);
  if (!record) return false;
  const url = URL.createObjectURL(record.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = record.fileName || fallbackFileName || 'document';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function exportVaultAsZip(documents: DocumentFile[]): Promise<Blob> {
  const zip = new JSZip();
  const db = await openVaultDB();
  const docMap = new Map(documents.map((d) => [d.id, d]));

  const allRecords: VaultRecord[] = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as VaultRecord[]) || []);
    req.onerror = () => reject(req.error);
  });

  for (const rec of allRecords) {
    const meta = docMap.get(rec.documentId);
    const folder = (meta?.folderPath || rec.folderPath || String(meta?.year || 'Unorganized'))
      .replace(/^\/+/, '')
      .replace(/\/+$/, '');
    const filePath = folder ? `${folder}/${rec.fileName}` : rec.fileName;
    zip.file(filePath, rec.blob);
  }

  return zip.generateAsync({ type: 'blob' });
}

export async function restoreVaultFromZip(
  zipFile: File,
  documents: DocumentFile[],
): Promise<{ restored: number }> {
  const zip = await JSZip.loadAsync(zipFile);
  let restored = 0;

  for (const [entryPath, zipEntry] of Object.entries(zip.files)) {
    if (zipEntry.dir) continue;
    const parts = entryPath.split('/');
    const fileName = parts[parts.length - 1];
    const folder = parts.slice(0, -1).join('/');

    const matchedDoc =
      documents.find(
        (d) =>
          d.fileName === fileName &&
          (d.folderPath === folder || d.folderPath === entryPath || !folder),
      ) || documents.find((d) => d.fileName === fileName);

    if (matchedDoc) {
      const blob = await zipEntry.async('blob');
      const fileObj = new File([blob], matchedDoc.fileName, { type: blob.type });
      await saveOriginalFile(matchedDoc.id, fileObj, matchedDoc.folderPath);
      restored += 1;
    }
  }

  return { restored };
}
