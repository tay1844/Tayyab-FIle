import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  DocumentFile,
  PhoneRecord,
  RecordStatus,
  UploadBatch,
  UserProfile,
  YearEntry,
} from '../types/dms';

export async function ensureUserProfile(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const existingSnap = await getDocs(
      query(collection(db, `users/${user.uid}/years`), where('ownerId', '==', user.uid), limit(1)),
    );
    const profilePayload: UserProfile = {
      uid: user.uid,
      email: (user.email || 'user@corporate.local').slice(0, 256),
      displayName: (user.displayName || user.email || 'Workspace Administrator').slice(0, 128),
    };
    if (existingSnap.empty) {
      await setDoc(
        ref,
        {
          ...profilePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } else {
      await setDoc(
        ref,
        {
          ...profilePayload,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (error) {
    // Fallback create if first time
    try {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: (user.email || 'user@corporate.local').slice(0, 256),
        displayName: (user.displayName || user.email || 'Workspace Administrator').slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (innerErr) {
      handleFirestoreError(innerErr ?? error, OperationType.WRITE, path);
    }
  }
}

export async function fetchWorkspaceData(uid: string): Promise<{
  years: YearEntry[];
  documents: DocumentFile[];
  records: PhoneRecord[];
  batches: UploadBatch[];
}> {
  const yearsPath = `users/${uid}/years`;
  const docsPath = `users/${uid}/documents`;
  const recordsPath = `users/${uid}/records`;
  const batchesPath = `users/${uid}/uploadBatches`;

  const [yearsSnap, docsSnap, recordsSnap, batchesSnap] = await Promise.all([
    getDocs(
      query(collection(db, yearsPath), where('ownerId', '==', uid), limit(100)),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, yearsPath)),
    getDocs(
      query(
        collection(db, docsPath),
        where('ownerId', '==', uid),
        orderBy('uploadedAt', 'desc'),
        limit(1000),
      ),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, docsPath)),
    getDocs(
      query(
        collection(db, recordsPath),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(5000),
      ),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, recordsPath)),
    getDocs(
      query(
        collection(db, batchesPath),
        where('ownerId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(200),
      ),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, batchesPath)),
  ]);

  return {
    years: yearsSnap.docs
      .map((d) => d.data() as YearEntry)
      .sort((a, b) => b.year - a.year),
    documents: docsSnap.docs.map((d) => d.data() as DocumentFile),
    records: recordsSnap.docs.map((d) => d.data() as PhoneRecord),
    batches: batchesSnap.docs.map((d) => d.data() as UploadBatch),
  };
}

export async function registerYear(uid: string, year: number, label?: string): Promise<YearEntry> {
  const yearId = String(year);
  const path = `users/${uid}/years/${yearId}`;
  const payload: YearEntry = {
    id: yearId,
    ownerId: uid,
    year,
    label: (label || `FY ${year}`).slice(0, 64),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'years', yearId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeCustomYear(uid: string, yearId: string): Promise<void> {
  const path = `users/${uid}/years/${yearId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'years', yearId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveUploadBatch(
  uid: string,
  batch: Omit<UploadBatch, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `users/${uid}/uploadBatches/${batch.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'uploadBatches', batch.id), {
      ...batch,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUploadBatchProgress(
  uid: string,
  batchId: string,
  patch: Pick<
    UploadBatch,
    'processedFiles' | 'failedFiles' | 'recordsExtracted' | 'duplicatesFound' | 'errorSummary'
  >,
): Promise<void> {
  const path = `users/${uid}/uploadBatches/${batchId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'uploadBatches', batchId), {
      ...patch,
      errorSummary: patch.errorSummary.slice(0, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveParsedDocumentAndRecords(
  uid: string,
  documentData: Omit<DocumentFile, 'uploadedAt' | 'updatedAt'>,
  records: Omit<PhoneRecord, 'createdAt' | 'updatedAt'>[],
): Promise<void> {
  const docPath = `users/${uid}/documents/${documentData.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'documents', documentData.id), {
      ...documentData,
      uploadedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }

  // Commit records in chunks of 350 to stay well within Firestore batch limits
  const chunkSize = 350;
  for (let i = 0; i < records.length; i += chunkSize) {
    const chunk = records.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const rec of chunk) {
      const recRef = doc(db, 'users', uid, 'records', rec.id);
      batch.set(recRef, {
        ...rec,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}/records`);
    }
  }
}

export async function updateDocumentCategory(
  uid: string,
  docId: string,
  category: string,
  year: number,
): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'documents', docId), {
      category: category.slice(0, 64),
      year,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRecordFields(
  uid: string,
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
  const path = `users/${uid}/records/${record.id}`;
  const updated: PhoneRecord = {
    ...record,
    ...patch,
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

  try {
    await updateDoc(doc(db, 'users', uid, 'records', record.id), {
      category: updated.category.slice(0, 64),
      status: updated.status,
      employeeName: updated.employeeName.slice(0, 160),
      department: updated.department.slice(0, 128),
      location: updated.location.slice(0, 160),
      modelNumber: updated.modelNumber.slice(0, 128),
      vendor: updated.vendor.slice(0, 128),
      warrantyStatus: updated.warrantyStatus.slice(0, 64),
      warrantyExpiry: updated.warrantyExpiry.slice(0, 64),
      searchableText,
      updatedAt: serverTimestamp(),
    });
    return { ...updated, searchableText };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function acknowledgeDuplicateRecord(
  uid: string,
  recordId: string,
  isDuplicate: boolean,
  duplicateReason: string,
): Promise<void> {
  const path = `users/${uid}/records/${recordId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'records', recordId), {
      isDuplicate,
      duplicateReason: duplicateReason.slice(0, 256),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
