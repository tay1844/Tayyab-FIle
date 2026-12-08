import { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, ExternalLink } from 'lucide-react';
import { CATEGORIES, type DocumentFile, type PhoneRecord } from '../types/dms';

interface CategoriesViewProps {
  records: PhoneRecord[];
  documents: DocumentFile[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  onInspectRecord: (rec: PhoneRecord) => void;
  onOpenOriginal: (doc: DocumentFile, rec: PhoneRecord) => void;
  onAcknowledgeDuplicate: (rec: PhoneRecord) => Promise<void>;
}

export function CategoriesView({
  records,
  documents,
  selectedCategory,
  onSelectCategory,
  onInspectRecord,
  onOpenOriginal,
  onAcknowledgeDuplicate,
}: CategoriesViewProps) {
  const [tab, setTab] = useState<'categories' | 'duplicates'>('categories');

  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of CATEGORIES) map.set(c, 0);
    for (const r of records) {
      map.set(r.category, (map.get(r.category) || 0) + 1);
    }
    return map;
  }, [records]);

  const duplicateRecords = useMemo(
    () => records.filter((r) => r.isDuplicate),
    [records],
  );

  const visibleRecords = useMemo(() => {
    if (tab === 'duplicates') return duplicateRecords;
    if (!selectedCategory || selectedCategory === 'all') return records;
    return records.filter((r) => r.category === selectedCategory);
  }, [tab, duplicateRecords, records, selectedCategory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
            Automated Categories & Duplicate Audit
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            16 standardized IP Phone categories with non-destructive duplicate detection and manual correction
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'categories' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            16 Categories
          </button>
          <button
            type="button"
            onClick={() => setTab('duplicates')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              tab === 'duplicates' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Duplicate Alerts ({duplicateRecords.length})
          </button>
        </div>
      </div>

      {tab === 'categories' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 gap-3">
          {CATEGORIES.map((cat) => {
            const count = categoryCounts.get(cat) || 0;
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(active ? 'all' : cat)}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-50 border-blue-300 text-blue-900'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
                }`}
              >
                <div className="text-xs font-semibold truncate">{cat}</div>
                <div className="text-lg font-bold tabular-nums mt-1">
                  {count.toLocaleString()}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900">
            {tab === 'duplicates'
              ? `Flagged Duplicate Records (${duplicateRecords.length})`
              : selectedCategory && selectedCategory !== 'all'
                ? `${selectedCategory} (${visibleRecords.length})`
                : `All Categorized Records (${visibleRecords.length})`}
          </span>
          {tab === 'categories' && selectedCategory && selectedCategory !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className="text-blue-700 hover:underline cursor-pointer"
            >
              Show All Categories
            </button>
          )}
        </div>

        {visibleRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {tab === 'duplicates'
              ? 'No duplicate serials, MAC addresses, asset numbers, or files detected.'
              : 'No records in this category yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="py-3 px-4">Category & Status</th>
                  <th className="py-3 px-4">Serial / MAC / IP</th>
                  <th className="py-3 px-4">Employee / Dept</th>
                  <th className="py-3 px-4">Source File</th>
                  {tab === 'duplicates' && <th className="py-3 px-4">Duplicate Reason</th>}
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleRecords.slice(0, 250).map((rec) => {
                  const sourceDoc = docMap.get(rec.documentId);
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{rec.category}</div>
                        <div className="text-slate-500 mt-0.5">{rec.status}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <div className="text-slate-900">{rec.serialNumber || '—'}</div>
                        <div className="text-slate-500 mt-0.5">
                          {rec.macAddress || '—'} · {rec.ipAddress || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900">{rec.employeeName || '—'}</div>
                        <div className="text-slate-500 mt-0.5">{rec.department || '—'}</div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 truncate">{rec.documentName}</div>
                        <div className="text-slate-500 truncate mt-0.5">
                          Year {rec.year}
                          {rec.sheetName ? ` · ${rec.sheetName}` : ''}
                          {rec.rowNumber ? ` · Row ${rec.rowNumber}` : ''}
                        </div>
                      </td>
                      {tab === 'duplicates' && (
                        <td className="py-3 px-4 max-w-xs text-amber-800">
                          <div className="flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{rec.duplicateReason}</span>
                          </div>
                        </td>
                      )}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspectRecord(rec)}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            Edit
                          </button>
                          {tab === 'duplicates' && (
                            <button
                              type="button"
                              onClick={() => onAcknowledgeDuplicate(rec)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Clear Flag
                            </button>
                          )}
                          {sourceDoc && (
                            <button
                              type="button"
                              onClick={() => onOpenOriginal(sourceDoc, rec)}
                              className="p-1.5 text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md cursor-pointer"
                              aria-label="Open original document"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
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
