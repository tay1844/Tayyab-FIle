import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type {
  DocumentFile,
  PhoneRecord,
  RecordStatus,
  UploadBatch,
  YearEntry,
} from '../types/dms';
import { getAllVaultRecords, saveOriginalBlob } from './vault';

const DB_NAME = 'ip_phone_dms_database';
const DB_VERSION = 1;
const STORE_YEARS = 'years';
const STORE_DOCS = 'documents';
const STORE_RECORDS = 'records';
const STORE_BATCHES = 'uploadBatches';

const LS_SELECTED_YEAR_KEY = 'ip_phone_dms_selected_year';
const LS_PASSCODE_HASH_KEY = 'ip_phone_dms_passcode_hash';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_YEARS)) {
        db.createObjectStore(STORE_YEARS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_DOCS)) {
        db.createObjectStore(STORE_DOCS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BATCHES)) {
        db.createObjectStore(STORE_BATCHES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function putManyInStore<T>(storeName: string, values: T[]): Promise<void> {
  if (values.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const v of values) {
      store.put(v);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function getSavedSelectedYear(): number | 'all' {
  try {
    const raw = localStorage.getItem(LS_SELECTED_YEAR_KEY);
    if (!raw || raw === 'all') return 'all';
    const num = Number(raw);
    return Number.isInteger(num) ? num : 'all';
  } catch {
    return 'all';
  }
}

export function saveSelectedYearPreference(year: number | 'all'): void {
  try {
    localStorage.setItem(LS_SELECTED_YEAR_KEY, String(year));
  } catch {
    // Ignore storage restriction errors
  }
}

export async function hashPasscode(passcode: string): Promise<string> {
  const data = new TextEncoder().encode(passcode);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hasWorkspacePasscode(): boolean {
  try {
    return Boolean(localStorage.getItem(LS_PASSCODE_HASH_KEY));
  } catch {
    return false;
  }
}

export async function setWorkspacePasscode(passcode: string): Promise<void> {
  const hashed = await hashPasscode(passcode);
  localStorage.setItem(LS_PASSCODE_HASH_KEY, hashed);
}

export function clearWorkspacePasscode(): void {
  localStorage.removeItem(LS_PASSCODE_HASH_KEY);
}

export async function verifyWorkspacePasscode(passcode: string): Promise<boolean> {
  const stored = localStorage.getItem(LS_PASSCODE_HASH_KEY);
  if (!stored) return true;
  const candidate = await hashPasscode(passcode);
  return stored === candidate;
}

export async function fetchWorkspaceData(): Promise<{
  years: YearEntry[];
  documents: DocumentFile[];
  records: PhoneRecord[];
  batches: UploadBatch[];
}> {
  const [years, documents, records, batches] = await Promise.all([
    getAllFromStore<YearEntry>(STORE_YEARS),
    getAllFromStore<DocumentFile>(STORE_DOCS),
    getAllFromStore<PhoneRecord>(STORE_RECORDS),
    getAllFromStore<UploadBatch>(STORE_BATCHES),
  ]);

  const toMillis = (v: unknown) => (typeof v === 'number' ? v : 0);

  return {
    years: years.sort((a, b) => b.year - a.year),
    documents: documents.sort((a, b) => toMillis(b.uploadedAt) - toMillis(a.uploadedAt)),
    records: records.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
    batches: batches.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
  };
}

export async function registerYear(year: number, label?: string): Promise<YearEntry> {
  const yearId = String(year);
  const now = Date.now();
  const entry: YearEntry = {
    id: yearId,
    ownerId: 'local',
    year,
    label: (label || `FY ${year}`).slice(0, 64),
    createdAt: now,
    updatedAt: now,
  };
  await putInStore(STORE_YEARS, entry);
  return entry;
}

export async function removeCustomYear(yearId: string): Promise<void> {
  await deleteFromStore(STORE_YEARS, yearId);
}

export async function saveUploadBatch(
  batch: Omit<UploadBatch, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const now = Date.now();
  await putInStore<UploadBatch>(STORE_BATCHES, {
    ...batch,
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateUploadBatchProgress(
  batchId: string,
  patch: Pick<
    UploadBatch,
    'processedFiles' | 'failedFiles' | 'recordsExtracted' | 'duplicatesFound' | 'errorSummary'
  >,
): Promise<void> {
  const all = await getAllFromStore<UploadBatch>(STORE_BATCHES);
  const existing = all.find((b) => b.id === batchId);
  if (!existing) return;
  await putInStore<UploadBatch>(STORE_BATCHES, {
    ...existing,
    ...patch,
    errorSummary: patch.errorSummary.slice(0, 2000),
    updatedAt: Date.now(),
  });
}

export async function saveParsedDocumentAndRecords(
  documentData: Omit<DocumentFile, 'uploadedAt' | 'updatedAt'>,
  records: Omit<PhoneRecord, 'createdAt' | 'updatedAt'>[],
): Promise<void> {
  const now = Date.now();
  await putInStore<DocumentFile>(STORE_DOCS, {
    ...documentData,
    uploadedAt: now,
    updatedAt: now,
  });

  const stampedRecords: PhoneRecord[] = records.map((r) => ({
    ...r,
    createdAt: now,
    updatedAt: now,
  }));
  await putManyInStore(STORE_RECORDS, stampedRecords);
}

export async function updateDocumentCategory(
  docId: string,
  category: string,
  year: number,
): Promise<void> {
  const docs = await getAllFromStore<DocumentFile>(STORE_DOCS);
  const existing = docs.find((d) => d.id === docId);
  if (!existing) return;
  await putInStore<DocumentFile>(STORE_DOCS, {
    ...existing,
    category: category.slice(0, 64),
    year,
    updatedAt: Date.now(),
  });
}

export async function updateRecordFields(
  record: PhoneRecord,
  patch: Partial<{
    category: string;
    status: RecordStatus;
    employeeName: string;
    department: string;
    location: string;
    modelNumber: string;
    vendor: string;
    warrantyStatus: string;
    warrantyExpiry: string;
  }>,
): Promise<PhoneRecord> {
  const updated: PhoneRecord = {
    ...record,
    ...patch,
    updatedAt: Date.now(),
  };
  const searchableText = [
    updated.employeeName,
    updated.serialNumber,
    updated.ipAddress,
    updated.macAddress,
    updated.phoneNumber,
    updated.assetNumber,
    updated.department,
    updated.location,
    updated.modelNumber,
    updated.vendor,
    updated.status,
    updated.warrantyStatus,
    updated.warrantyExpiry,
    updated.recordDate,
    updated.category,
    updated.documentName,
    updated.folderPath,
    updated.sheetName,
    String(updated.year),
    updated.rawExcerpt,
  ]
    .filter(Boolean)
    .join(' | ')
    .toLowerCase()
    .slice(0, 2500);

  const finalRecord: PhoneRecord = { ...updated, searchableText };
  await putInStore(STORE_RECORDS, finalRecord);
  return finalRecord;
}

export async function acknowledgeDuplicateRecord(record: PhoneRecord): Promise<PhoneRecord> {
  const updated: PhoneRecord = {
    ...record,
    isDuplicate: false,
    duplicateReason: '',
    updatedAt: Date.now(),
  };
  await putInStore(STORE_RECORDS, updated);
  return updated;
}

export async function exportFullWorkspaceBackup(): Promise<Blob> {
  const zip = new JSZip();
  const data = await fetchWorkspaceData();
  const vaultRecords = await getAllVaultRecords();

  zip.file(
    'workspace_database.json',
    JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        years: data.years,
        documents: data.documents,
        records: data.records,
        batches: data.batches,
      },
      null,
      2,
    ),
  );

  const docMap = new Map(data.documents.map((d) => [d.id, d]));
  for (const rec of vaultRecords) {
    const meta = docMap.get(rec.documentId);
    const folder = (meta?.folderPath || rec.folderPath || String(meta?.year || 'Unorganized'))
      .replace(/^\/+/, '')
      .replace(/\/+$/, '');
    const path = folder ? `original_files/${folder}/${rec.fileName}` : `original_files/${rec.fileName}`;
    zip.file(path, rec.blob);
  }

  return zip.generateAsync({ type: 'blob' });
}

export async function restoreFullWorkspaceBackup(zipFile: File): Promise<{
  restoredDocs: number;
  restoredRecords: number;
  restoredFiles: number;
}> {
  const zip = await JSZip.loadAsync(zipFile);
  const dbFile = zip.file('workspace_database.json');
  let restoredDocs = 0;
  let restoredRecords = 0;
  let restoredFiles = 0;
  let documentsList: DocumentFile[] = [];

  if (dbFile) {
    const jsonStr = await dbFile.async('string');
    const parsed = JSON.parse(jsonStr) as {
      years?: YearEntry[];
      documents?: DocumentFile[];
      records?: PhoneRecord[];
      batches?: UploadBatch[];
    };
    if (Array.isArray(parsed.years)) await putManyInStore(STORE_YEARS, parsed.years);
    if (Array.isArray(parsed.documents)) {
      await putManyInStore(STORE_DOCS, parsed.documents);
      documentsList = parsed.documents;
      restoredDocs = parsed.documents.length;
    }
    if (Array.isArray(parsed.records)) {
      await putManyInStore(STORE_RECORDS, parsed.records);
      restoredRecords = parsed.records.length;
    }
    if (Array.isArray(parsed.batches)) await putManyInStore(STORE_BATCHES, parsed.batches);
  } else {
    const existing = await fetchWorkspaceData();
    documentsList = existing.documents;
  }

  for (const [entryPath, zipEntry] of Object.entries(zip.files)) {
    if (zipEntry.dir || entryPath === 'workspace_database.json') continue;
    const cleanPath = entryPath.replace(/^original_files\//, '');
    const parts = cleanPath.split('/');
    const fileName = parts[parts.length - 1];
    const folder = parts.slice(0, -1).join('/');

    const matchedDoc =
      documentsList.find(
        (d) =>
          d.fileName === fileName &&
          (d.folderPath === folder || d.folderPath === cleanPath || !folder),
      ) || documentsList.find((d) => d.fileName === fileName);

    if (matchedDoc) {
      const blob = await zipEntry.async('blob');
      await saveOriginalBlob(matchedDoc.id, matchedDoc.fileName, matchedDoc.folderPath, blob);
      restoredFiles += 1;
    }
  }

  return { restoredDocs, restoredRecords, restoredFiles };
}

export function exportRecordsToExcel(records: PhoneRecord[], fileNamePrefix = 'ip_phone_search_export'): void {
  const rows = records.map((r) => ({
    Year: r.year,
    Category: r.category,
    Status: r.status,
    'Employee Name': r.employeeName,
    'Serial Number': r.serialNumber,
    'IP Address': r.ipAddress,
    'MAC Address': r.macAddress,
    'Phone / Ext': r.phoneNumber,
    'Asset Number': r.assetNumber,
    Department: r.department,
    Location: r.location,
    'Model Number': r.modelNumber,
    Vendor: r.vendor,
    'Warranty Status': r.warrantyStatus,
    'Warranty Expiry': r.warrantyExpiry,
    'Record Date': r.recordDate,
    'Original Document': r.documentName,
    'Folder Path': r.folderPath,
    'Sheet Name': r.sheetName,
    'Row / Line': r.rowNumber || '',
    'Page Number': r.pageNumber || '',
    'Duplicate Flag': r.isDuplicate ? `Yes (${r.duplicateReason})` : 'No',
    'Extracted Excerpt': r.rawExcerpt,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'IP Phone Records');
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(workbook, `${fileNamePrefix}_${stamp}.xlsx`);
}
