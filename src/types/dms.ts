export const CATEGORIES = [
  'IP Phone Inventory',
  'Asset Details',
  'Serial Numbers',
  'IP Addresses',
  'MAC Addresses',
  'Employee Details',
  'Department Records',
  'Location Records',
  'Warranty Information',
  'Technical Reports',
  'Repair & Maintenance',
  'Faulty/Damaged Phones',
  'Replacement Records',
  'DOA Approvals',
  'CAPEX Requests',
  'Vendor Details',
] as const;

export type CategoryName = (typeof CATEGORIES)[number];

export const RECORD_STATUSES = [
  'Active',
  'Faulty',
  'Under Repair',
  'Warranty Expired',
  'Replaced',
  'DOA',
  'Unspecified',
] as const;

export type RecordStatus = (typeof RECORD_STATUSES)[number];

export type SupportedFileType = 'xlsx' | 'xls' | 'csv' | 'docx' | 'doc' | 'pdf';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface YearEntry {
  id: string;
  ownerId: string;
  year: number;
  label: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DocumentFile {
  id: string;
  ownerId: string;
  fileName: string;
  folderPath: string;
  fileType: SupportedFileType;
  fileSize: number;
  sha256: string;
  year: number;
  category: string;
  processingStatus: 'indexed' | 'partial' | 'error';
  recordCount: number;
  sheetNames: string[];
  rawTextPreview: string;
  errorMessage: string;
  batchId: string;
  uploadedAt?: unknown;
  updatedAt?: unknown;
}

export interface PhoneRecord {
  id: string;
  ownerId: string;
  documentId: string;
  documentName: string;
  folderPath: string;
  fileType: string;
  year: number;
  category: string;
  sheetName: string;
  rowNumber: number;
  pageNumber: number;
  employeeName: string;
  serialNumber: string;
  ipAddress: string;
  macAddress: string;
  phoneNumber: string;
  assetNumber: string;
  department: string;
  location: string;
  modelNumber: string;
  vendor: string;
  status: RecordStatus;
  warrantyStatus: string;
  warrantyExpiry: string;
  recordDate: string;
  isDuplicate: boolean;
  duplicateReason: string;
  rawExcerpt: string;
  searchableText: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UploadBatch {
  id: string;
  ownerId: string;
  batchName: string;
  year: number;
  totalFiles: number;
  processedFiles: number;
  failedFiles: number;
  recordsExtracted: number;
  duplicatesFound: number;
  errorSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UploadProgressItem {
  fileName: string;
  folderPath: string;
  status: 'queued' | 'parsing' | 'saving' | 'done' | 'error';
  year: number;
  recordsFound: number;
  duplicatesFound: number;
  error?: string;
}

export type AppView =
  | 'dashboard'
  | 'search'
  | 'documents'
  | 'categories'
  | 'upload'
  | 'years'
  | 'settings';
