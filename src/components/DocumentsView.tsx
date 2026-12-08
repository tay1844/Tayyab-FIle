import { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Search,
} from 'lucide-react';
import { CATEGORIES, type DocumentFile } from '../types/dms';
import { downloadOriginalFile } from '../lib/vault';

interface DocumentsViewProps {
  documents: DocumentFile[];
  availableYears: number[];
  vaultIds: Set<string>;
  onPreviewDocument: (doc: DocumentFile) => void;
  onUpdateDocumentCategory: (doc: DocumentFile, category: string, year: number) => Promise<void>;
}

export function DocumentsView({
  documents,
  availableYears,
  vaultIds,
  onPreviewDocument,
  onUpdateDocumentCategory,
}: DocumentsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');

  const uniqueFolders = useMemo(() => {
    const set = new Set<string>();
    for (const d of documents) {
      set.add(d.folderPath || 'Root');
    }
    return Array.from(set).sort();
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return documents.filter((doc) => {
      if (yearFilter !== 'all' && String(doc.year) !== yearFilter) return false;
      if (formatFilter !== 'all' && doc.fileType !== formatFilter) return false;
      if (folderFilter !== 'all' && (doc.folderPath || 'Root') !== folderFilter) return false;
      if (q) {
        const hay = `${doc.fileName} ${doc.folderPath} ${doc.category} ${doc.sheetNames.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, searchTerm, yearFilter, formatFilter, folderFilter]);

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
          Original Document Repository
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          All uploaded Excel, Word, CSV, and PDF originals preserved with exact folder structure and filenames
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter by filename, folder path, or sheet name..."
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
        >
          <option value="all">All Years</option>
          {availableYears.map((yr) => (
            <option key={yr} value={String(yr)}>
              Year {yr}
            </option>
          ))}
        </select>

        <select
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 max-w-xs"
        >
          <option value="all">All Folders ({uniqueFolders.length})</option>
          {uniqueFolders.map((folder) => (
            <option key={folder} value={folder}>
              {folder}
            </option>
          ))}
        </select>

        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
        >
          <option value="all">All Formats</option>
          <option value="xlsx">.xlsx</option>
          <option value="xls">.xls</option>
          <option value="csv">.csv</option>
          <option value="docx">.docx</option>
          <option value="doc">.doc</option>
          <option value="pdf">.pdf</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No documents match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="py-3 px-4">Original Document & Folder</th>
                  <th className="py-3 px-4 whitespace-nowrap">Year</th>
                  <th className="py-3 px-4 whitespace-nowrap">Category</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Records</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Size</th>
                  <th className="py-3 px-4 whitespace-nowrap">Vault Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredDocs.map((doc) => {
                  const hasLocalBinary = vaultIds.has(doc.id);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 max-w-sm">
                        <div className="flex items-center gap-2 font-medium text-slate-900">
                          {doc.fileType === 'pdf' || doc.fileType === 'docx' || doc.fileType === 'doc' ? (
                            <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                          ) : (
                            <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                          )}
                          <span className="truncate" title={doc.fileName}>
                            {doc.fileName}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-slate-500 mt-0.5 truncate">
                          <FolderOpen className="w-3 h-3 shrink-0" />
                          <span className="truncate" title={doc.folderPath || 'Root'}>
                            {doc.folderPath || 'Root'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase">{doc.fileType}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono tabular-nums text-slate-800">
                        {doc.year}
                      </td>

                      <td className="py-3 px-4">
                        <select
                          value={doc.category}
                          onChange={(e) => onUpdateDocumentCategory(doc, e.target.value, doc.year)}
                          aria-label={`Category for ${doc.fileName}`}
                          className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {doc.recordCount}
                      </td>

                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {formatBytes(doc.fileSize)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={hasLocalBinary ? 'text-emerald-700 font-medium' : 'text-amber-700'}>
                          {hasLocalBinary ? 'Original Cached' : 'Index Synced'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPreviewDocument(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadOriginalFile(doc.id, doc.fileName)}
                            disabled={!hasLocalBinary}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 rounded-md cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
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
