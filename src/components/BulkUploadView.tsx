import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  FolderUp,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import type { UploadBatch, UploadProgressItem } from '../types/dms';
import { getSupportedFileType } from '../lib/extractor';

interface QueuedFile {
  file: File;
  folderPath: string;
}

interface BulkUploadViewProps {
  availableYears: number[];
  batches: UploadBatch[];
  isUploading: boolean;
  progressItems: UploadProgressItem[];
  onStartUpload: (
    files: QueuedFile[],
    options: {
      mode: 'auto' | 'manual';
      fallbackYear: number;
      manualYear: number;
      batchName: string;
    },
  ) => Promise<void>;
}

async function traverseEntry(
  entry: FileSystemEntry,
  parentPath: string,
  acc: QueuedFile[],
): Promise<void> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) => {
      fileEntry.file(resolve, reject);
    });
    if (getSupportedFileType(file.name)) {
      acc.push({ file, folderPath: parentPath });
    }
  } else if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    const readAll = async (): Promise<FileSystemEntry[]> => {
      const all: FileSystemEntry[] = [];
      while (true) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
          reader.readEntries(resolve, reject);
        });
        if (batch.length === 0) break;
        all.push(...batch);
      }
      return all;
    };
    const entries = await readAll();
    const nextPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
    for (const child of entries) {
      await traverseEntry(child, nextPath, acc);
    }
  }
}

export function BulkUploadView({
  availableYears,
  batches,
  isUploading,
  progressItems,
  onStartUpload,
}: BulkUploadViewProps) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentYear = new Date().getFullYear();
  const [yearMode, setYearMode] = useState<'auto' | 'manual'>('auto');
  const [fallbackYear, setFallbackYear] = useState<number>(currentYear);
  const [manualYear, setManualYear] = useState<number>(currentYear);
  const [dragActive, setDragActive] = useState(false);
  const [skippedNotice, setSkippedNotice] = useState('');

  const processFileList = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const queued: QueuedFile[] = [];
    let skipped = 0;

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (!getSupportedFileType(f.name)) {
        skipped += 1;
        continue;
      }
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      const parts = rel.split('/');
      const folderPath = parts.length > 1 ? parts.slice(0, -1).join('/') : '';
      queued.push({ file: f, folderPath });
    }

    setSkippedNotice(
      skipped > 0
        ? `Skipped ${skipped} unsupported file(s). Supported formats: .xlsx, .xls, .csv, .docx, .doc, .pdf.`
        : '',
    );

    if (queued.length > 0) {
      const rootLabel = queued[0].folderPath.split('/')[0] || `Batch (${queued.length} files)`;
      await onStartUpload(queued, {
        mode: yearMode,
        fallbackYear,
        manualYear,
        batchName: rootLabel,
      });
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (isUploading) return;

    const items = e.dataTransfer.items;
    const queued: QueuedFile[] = [];

    if (items && items.length > 0) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const entry = item.webkitGetAsEntry?.();
        if (entry) {
          await traverseEntry(entry, '', queued);
        } else {
          const f = item.getAsFile();
          if (f && getSupportedFileType(f.name)) {
            queued.push({ file: f, folderPath: '' });
          }
        }
      }
    } else if (e.dataTransfer.files) {
      await processFileList(e.dataTransfer.files);
      return;
    }

    if (queued.length > 0) {
      const rootLabel = queued[0].folderPath.split('/')[0] || `Dropped Folder (${queued.length} files)`;
      await onStartUpload(queued, {
        mode: yearMode,
        fallbackYear,
        manualYear,
        batchName: rootLabel,
      });
    } else {
      setSkippedNotice('No supported Excel, Word, CSV, or PDF files found in the dropped items.');
    }
  };

  const quickYearSuggestions = Array.from(
    new Set([2025, 2026, 2027, 2028, ...availableYears]),
  ).sort((a, b) => a - b);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
          Bulk Folder & Document Upload
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Upload complete multi-year IP Phone folders with subfolders. Automatically extracts, categorizes, and indexes Excel, Word, CSV, and PDF records.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Year Assignment Mode (Unlimited Years)
            </label>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 w-fit">
              <button
                type="button"
                onClick={() => setYearMode('auto')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  yearMode === 'auto' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Auto-Detect from Folder / File
              </button>
              <button
                type="button"
                onClick={() => setYearMode('manual')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  yearMode === 'manual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Force Specific Year
              </button>
            </div>
            <p className="text-xs text-slate-500">
              {yearMode === 'auto'
                ? 'Automatically reads 4-digit years (e.g., 2025, 2026, 2027, 2030) from folder names, filenames, or document contents.'
                : 'Assigns every uploaded document in this batch to your chosen year below.'}
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              {yearMode === 'auto' ? 'Fallback Year (if none detected)' : 'Target Year for Upload'}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={1990}
                max={2100}
                value={yearMode === 'auto' ? fallbackYear : manualYear}
                onChange={(e) => {
                  const val = Math.min(2100, Math.max(1990, Number(e.target.value) || currentYear));
                  if (yearMode === 'auto') setFallbackYear(val);
                  else setManualYear(val);
                }}
                className="w-28 px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {quickYearSuggestions.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => (yearMode === 'auto' ? setFallbackYear(yr) : setManualYear(yr))}
                  className={`px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md border cursor-pointer transition-colors ${
                    (yearMode === 'auto' ? fallbackYear : manualYear) === yr
                      ? 'bg-blue-50 border-blue-300 text-blue-700 font-medium'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
            dragActive
              ? 'border-blue-600 bg-blue-50/50'
              : 'border-slate-300 bg-slate-50 hover:border-slate-400'
          }`}
        >
          <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center mx-auto text-blue-700 mb-4">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h2 className="text-sm font-semibold text-slate-900">
            Drag & Drop Complete Folders or Individual Documents
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
            Supports Excel (.xlsx, .xls, .csv), Word (.docx, .doc), and PDF files including nested subfolders. Original files are never altered or deleted.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
            >
              <FolderUp className="w-4 h-4" />
              Select Folder (with Subfolders)
            </button>
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
            >
              <FileUp className="w-4 h-4" />
              Select Multiple Files
            </button>
          </div>

          <input
            ref={folderInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              processFileList(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".xlsx,.xls,.csv,.docx,.doc,.pdf"
            className="hidden"
            onChange={(e) => {
              processFileList(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {skippedNotice && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
            {skippedNotice}
          </div>
        )}
      </div>

      {progressItems.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Current Processing Queue
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {progressItems.filter((i) => i.status === 'done' || i.status === 'error').length} / {progressItems.length} files
            </span>
          </div>
          <div className="divide-y divide-slate-200 max-h-80 overflow-auto">
            {progressItems.map((item, idx) => (
              <div key={`${item.folderPath}/${item.fileName}_${idx}`} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 truncate">{item.fileName}</div>
                  <div className="text-slate-500 truncate mt-0.5">
                    {item.folderPath || 'Root'} · Year {item.year}
                    {item.error ? ` · ${item.error}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 tabular-nums">
                  {item.status === 'done' && (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      {item.recordsFound} records
                      {item.duplicatesFound > 0 ? ` (${item.duplicatesFound} dup)` : ''}
                    </span>
                  )}
                  {item.status === 'error' && (
                    <span className="inline-flex items-center gap-1.5 text-red-700 font-medium">
                      <AlertCircle className="w-4 h-4" />
                      Error
                    </span>
                  )}
                  {(item.status === 'parsing' || item.status === 'saving') && (
                    <span className="inline-flex items-center gap-1.5 text-blue-700 font-medium">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {item.status === 'parsing' ? 'Scanning...' : 'Indexing...'}
                    </span>
                  )}
                  {item.status === 'queued' && (
                    <span className="text-slate-400">Queued</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Upload History & Error Reports
          </h3>
        </div>
        {batches.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No upload batches recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="py-3 px-4">Batch Name</th>
                  <th className="py-3 px-4">Year</th>
                  <th className="py-3 px-4 text-right">Files</th>
                  <th className="py-3 px-4 text-right">Records</th>
                  <th className="py-3 px-4 text-right">Duplicates</th>
                  <th className="py-3 px-4 text-right">Errors</th>
                  <th className="py-3 px-4">Error Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">{b.batchName}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700">{b.year}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {b.processedFiles}/{b.totalFiles}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {b.recordsExtracted}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">
                      {b.duplicatesFound}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                      {b.failedFiles}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={b.errorSummary}>
                      {b.errorSummary || 'None'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
