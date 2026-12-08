import { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, ExternalLink, Save, X } from 'lucide-react';
import { CATEGORIES, RECORD_STATUSES, type DocumentFile, type PhoneRecord, type RecordStatus } from '../types/dms';
import { downloadOriginalFile } from '../lib/vault';

interface RecordDetailModalProps {
  record: PhoneRecord | null;
  sourceDoc: DocumentFile | undefined;
  onClose: () => void;
  onOpenOriginal: (doc: DocumentFile, record: PhoneRecord) => void;
  onSaveCorrection: (
    record: PhoneRecord,
    patch: {
      category: string;
      status: RecordStatus;
      employeeName: string;
      department: string;
      location: string;
      modelNumber: string;
      vendor: string;
      warrantyStatus: string;
      warrantyExpiry: string;
    },
  ) => Promise<void>;
  onAcknowledgeDuplicate: (record: PhoneRecord) => Promise<void>;
}

export function RecordDetailModal({
  record,
  sourceDoc,
  onClose,
  onOpenOriginal,
  onSaveCorrection,
  onAcknowledgeDuplicate,
}: RecordDetailModalProps) {
  const [category, setCategory] = useState(record?.category || CATEGORIES[0]);
  const [status, setStatus] = useState<RecordStatus>(record?.status || 'Unspecified');
  const [employeeName, setEmployeeName] = useState(record?.employeeName || '');
  const [department, setDepartment] = useState(record?.department || '');
  const [location, setLocation] = useState(record?.location || '');
  const [modelNumber, setModelNumber] = useState(record?.modelNumber || '');
  const [vendor, setVendor] = useState(record?.vendor || '');
  const [warrantyStatus, setWarrantyStatus] = useState(record?.warrantyStatus || '');
  const [warrantyExpiry, setWarrantyExpiry] = useState(record?.warrantyExpiry || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!record) return null;

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveCorrection(record, {
        category,
        status,
        employeeName,
        department,
        location,
        modelNumber,
        vendor,
        warrantyStatus,
        warrantyExpiry,
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Record details and source traceability"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">
              Extracted IP Phone Record
            </h2>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {record.folderPath ? `${record.folderPath} / ` : ''}
              {record.documentName}
              {record.sheetName ? ` · Sheet: ${record.sheetName}` : ''}
              {record.rowNumber ? ` · Row ${record.rowNumber}` : ''}
              {record.pageNumber ? ` · Page ${record.pageNumber}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
            aria-label="Close record details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-6 space-y-6">
          {record.isDuplicate && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Duplicate Detected (Original Preserved)</p>
                  <p className="text-amber-800 mt-0.5">{record.duplicateReason}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onAcknowledgeDuplicate(record)}
                className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 cursor-pointer whitespace-nowrap"
              >
                Mark Reviewed
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-lg">
            <div>
              <p className="text-xs text-slate-500">Serial Number</p>
              <p className="text-xs font-mono font-medium text-slate-900 mt-0.5 break-all">
                {record.serialNumber || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">IP Address</p>
              <p className="text-xs font-mono font-medium text-slate-900 mt-0.5">
                {record.ipAddress || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">MAC Address</p>
              <p className="text-xs font-mono font-medium text-slate-900 mt-0.5">
                {record.macAddress || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Asset Number</p>
              <p className="text-xs font-mono font-medium text-slate-900 mt-0.5">
                {record.assetNumber || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Phone / Extension</p>
              <p className="text-xs font-mono font-medium text-slate-900 mt-0.5">
                {record.phoneNumber || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Year</p>
              <p className="text-xs font-mono font-medium text-slate-900 mt-0.5 tabular-nums">
                {record.year}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Record Date</p>
              <p className="text-xs font-mono font-medium text-slate-900 mt-0.5">
                {record.recordDate || '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Source Format</p>
              <p className="text-xs font-mono font-medium text-slate-900 mt-0.5 uppercase">
                {record.fileType}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Manual Categorization & Field Correction
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Operational Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as RecordStatus)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {RECORD_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Employee Name
                </label>
                <input
                  type="text"
                  value={employeeName}
                  onChange={(e) => setEmployeeName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Model Number
                </label>
                <input
                  type="text"
                  value={modelNumber}
                  onChange={(e) => setModelNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Vendor
                </label>
                <input
                  type="text"
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Warranty Expiry / Status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Status"
                    value={warrantyStatus}
                    onChange={(e) => setWarrantyStatus(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <input
                    type="text"
                    placeholder="YYYY-MM-DD"
                    value={warrantyExpiry}
                    onChange={(e) => setWarrantyExpiry(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-700">Original Extracted Excerpt</p>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-700 whitespace-pre-wrap break-words">
              {record.rawExcerpt || 'No excerpt recorded.'}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {sourceDoc && (
              <button
                type="button"
                onClick={() => onOpenOriginal(sourceDoc, record)}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Original Document
              </button>
            )}
            <button
              type="button"
              onClick={() => downloadOriginalFile(record.documentId, record.documentName)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download File
            </button>
          </div>

          <div className="flex items-center gap-3">
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Saved
              </span>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Correction'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
