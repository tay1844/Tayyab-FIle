import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Search,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  RECORD_STATUSES,
  type DocumentFile,
  type PhoneRecord,
} from '../types/dms';
import { downloadOriginalFile } from '../lib/vault';
import { exportRecordsToExcel } from '../lib/firestoreService';

interface SmartSearchViewProps {
  records: PhoneRecord[];
  documents: DocumentFile[];
  availableYears: number[];
  initialQuery: string;
  initialCategory: string;
  onSelectRecord: (record: PhoneRecord) => void;
  onOpenOriginal: (doc: DocumentFile, record: PhoneRecord) => void;
}

export function SmartSearchView({
  records,
  documents,
  availableYears,
  initialQuery,
  initialCategory,
  onSelectRecord,
  onOpenOriginal,
}: SmartSearchViewProps) {
  const [queryText, setQueryText] = useState(initialQuery);
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategory || 'all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [fileTypeFilter, setFileTypeFilter] = useState<string>('all');
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);

  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const filteredRecords = useMemo(() => {
    const tokens = queryText
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean);

    return records.filter((rec) => {
      if (yearFilter !== 'all' && String(rec.year) !== yearFilter) return false;
      if (categoryFilter !== 'all' && rec.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && rec.status !== statusFilter) return false;
      if (fileTypeFilter !== 'all' && rec.fileType !== fileTypeFilter) return false;
      if (duplicatesOnly && !rec.isDuplicate) return false;

      if (tokens.length > 0) {
        const hay = rec.searchableText || '';
        for (const tok of tokens) {
          if (!hay.includes(tok)) return false;
        }
      }
      return true;
    });
  }, [records, queryText, yearFilter, categoryFilter, statusFilter, fileTypeFilter, duplicatesOnly]);

  const resetFilters = () => {
    setQueryText('');
    setYearFilter('all');
    setCategoryFilter('all');
    setStatusFilter('all');
    setFileTypeFilter('all');
    setDuplicatesOnly(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
            Smart Search & Traceability
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Multi-keyword search across Employee, Serial, IP, MAC, Phone, Asset, Department, Location, Model, Date, and document text
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportRecordsToExcel(filteredRecords)}
          disabled={filteredRecords.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Export Results to Excel ({filteredRecords.length})
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Enter one or multiple keywords (e.g. Cisco 8841 192.168.10 Finance 2026)..."
            className="w-full pl-10 pr-10 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
          />
          {queryText && (
            <button
              type="button"
              onClick={() => setQueryText('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Clear search query"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Filter className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filter by year"
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Years</option>
            {availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                Year {yr}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Statuses</option>
            {RECORD_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={fileTypeFilter}
            onChange={(e) => setFileTypeFilter(e.target.value)}
            aria-label="Filter by file type"
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Formats</option>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="xls">Excel (.xls)</option>
            <option value="csv">CSV (.csv)</option>
            <option value="docx">Word (.docx)</option>
            <option value="doc">Word (.doc)</option>
            <option value="pdf">PDF (.pdf)</option>
          </select>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none px-2 py-1">
            <input
              type="checkbox"
              checked={duplicatesOnly}
              onChange={(e) => setDuplicatesOnly(e.target.checked)}
              className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            Duplicates Only
          </label>

          {(queryText || yearFilter !== 'all' || categoryFilter !== 'all' || statusFilter !== 'all' || fileTypeFilter !== 'all' || duplicatesOnly) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-blue-700 hover:underline cursor-pointer ml-auto"
            >
              Reset All
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            Showing <strong className="text-slate-900">{Math.min(filteredRecords.length, 300)}</strong> of{' '}
            <strong className="text-slate-900">{filteredRecords.length}</strong> matching records
          </span>
          <span>Every row links directly to its original source file</span>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching IP Phone records found. Adjust your search keywords or upload documents.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="py-3 px-4 whitespace-nowrap">Employee / Dept</th>
                  <th className="py-3 px-4 whitespace-nowrap">Serial / Asset</th>
                  <th className="py-3 px-4 whitespace-nowrap">IP / MAC / Ext</th>
                  <th className="py-3 px-4 whitespace-nowrap">Model / Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Original Source & Location</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRecords.slice(0, 300).map((rec) => {
                  const sourceDoc = docMap.get(rec.documentId);
                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50 transition-colors align-top"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {rec.employeeName || '—'}
                        </div>
                        <div className="text-slate-500 mt-0.5">
                          {rec.department || 'No Dept'}
                          {rec.location ? ` · ${rec.location}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono">
                        <div className="text-slate-900">{rec.serialNumber || '—'}</div>
                        <div className="text-slate-500 mt-0.5">{rec.assetNumber || '—'}</div>
                      </td>

                      <td className="py-3 px-4 font-mono">
                        <div className="text-slate-900">{rec.ipAddress || '—'}</div>
                        <div className="text-slate-500 mt-0.5">
                          {rec.macAddress || '—'}
                          {rec.phoneNumber ? ` · Ext ${rec.phoneNumber}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {rec.modelNumber || '—'}
                        </div>
                        <div className="text-slate-600 mt-0.5 flex items-center gap-1.5">
                          <span
                            className={
                              rec.status === 'Active'
                                ? 'text-emerald-700 font-medium'
                                : rec.status === 'Faulty' || rec.status === 'DOA'
                                  ? 'text-red-700 font-medium'
                                  : rec.status === 'Under Repair' || rec.status === 'Warranty Expired'
                                    ? 'text-amber-700 font-medium'
                                    : 'text-slate-600'
                            }
                          >
                            {rec.status}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{rec.category}</span>
                        </div>
                        {rec.isDuplicate && (
                          <div className="inline-flex items-center gap-1 text-amber-700 mt-1 font-medium">
                            <AlertCircle className="w-3 h-3" />
                            <span>Duplicate Flagged</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 truncate" title={rec.documentName}>
                          {rec.documentName}
                        </div>
                        <div className="text-slate-500 truncate mt-0.5" title={rec.folderPath}>
                          {rec.folderPath || 'Root'} · <span className="tabular-nums">{rec.year}</span>
                          {rec.sheetName ? ` · ${rec.sheetName}` : ''}
                          {rec.rowNumber ? ` · Row ${rec.rowNumber}` : ''}
                          {rec.pageNumber ? ` · Page ${rec.pageNumber}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectRecord(rec)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            Details
                          </button>
                          {sourceDoc && (
                            <button
                              type="button"
                              onClick={() => onOpenOriginal(sourceDoc, rec)}
                              className="p-1.5 text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md cursor-pointer"
                              title="Open original document at this row/page"
                              aria-label="Open original document"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => downloadOriginalFile(rec.documentId, rec.documentName)}
                            className="p-1.5 text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Download original file"
                            aria-label="Download original file"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
