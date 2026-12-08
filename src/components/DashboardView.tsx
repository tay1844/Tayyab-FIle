import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  FolderUp,
  Search,
} from 'lucide-react';
import { CATEGORIES, type AppView, type DocumentFile, type PhoneRecord } from '../types/dms';

interface DashboardViewProps {
  documents: DocumentFile[];
  records: PhoneRecord[];
  availableYears: number[];
  selectedYear: number | 'all';
  onSelectYear: (year: number | 'all') => void;
  onNavigate: (view: AppView) => void;
  onQuickSearch: (query: string) => void;
  onFilterCategory: (category: string) => void;
}

export function DashboardView({
  documents,
  records,
  availableYears,
  selectedYear,
  onSelectYear,
  onNavigate,
  onQuickSearch,
  onFilterCategory,
}: DashboardViewProps) {
  const [quickQuery, setQuickQuery] = useState('');

  const filteredDocs = useMemo(
    () =>
      selectedYear === 'all'
        ? documents
        : documents.filter((d) => d.year === selectedYear),
    [documents, selectedYear],
  );

  const filteredRecords = useMemo(
    () =>
      selectedYear === 'all'
        ? records
        : records.filter((r) => r.year === selectedYear),
    [records, selectedYear],
  );

  const metrics = useMemo(() => {
    const uniquePhones = new Set<string>();
    let activeCount = 0;
    let faultyCount = 0;
    let warrantyExpiredCount = 0;
    let underRepairCount = 0;
    let replacementCount = 0;
    let duplicateCount = 0;

    for (const r of filteredRecords) {
      const hardwareId = r.serialNumber || r.macAddress || r.assetNumber || r.id;
      uniquePhones.add(hardwareId.toUpperCase());

      if (r.status === 'Active') activeCount += 1;
      if (r.status === 'Faulty' || r.status === 'DOA' || r.category === 'Faulty/Damaged Phones') {
        faultyCount += 1;
      }
      if (
        r.status === 'Warranty Expired' ||
        /expired/i.test(r.warrantyStatus)
      ) {
        warrantyExpiredCount += 1;
      }
      if (r.status === 'Under Repair' || r.category === 'Repair & Maintenance') {
        underRepairCount += 1;
      }
      if (r.status === 'Replaced' || r.category === 'Replacement Records') {
        replacementCount += 1;
      }
      if (r.isDuplicate) duplicateCount += 1;
    }

    return {
      totalPhones: uniquePhones.size,
      totalRecords: filteredRecords.length,
      totalDocuments: filteredDocs.length,
      yearWiseRecords:
        selectedYear === 'all' ? records.length : filteredRecords.length,
      activeCount,
      faultyCount,
      warrantyExpiredCount,
      underRepairCount,
      replacementCount,
      duplicateCount,
    };
  }, [filteredRecords, filteredDocs, records.length, selectedYear]);

  const yearBreakdown = useMemo(() => {
    const map = new Map<number, { year: number; docs: number; records: number; active: number; issues: number }>();
    for (const y of availableYears) {
      map.set(y, { year: y, docs: 0, records: 0, active: 0, issues: 0 });
    }
    for (const d of documents) {
      const cur = map.get(d.year) || { year: d.year, docs: 0, records: 0, active: 0, issues: 0 };
      cur.docs += 1;
      map.set(d.year, cur);
    }
    for (const r of records) {
      const cur = map.get(r.year) || { year: r.year, docs: 0, records: 0, active: 0, issues: 0 };
      cur.records += 1;
      if (r.status === 'Active') cur.active += 1;
      if (r.status === 'Faulty' || r.status === 'Under Repair' || r.status === 'DOA' || r.status === 'Warranty Expired') {
        cur.issues += 1;
      }
      map.set(r.year, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.year - b.year);
  }, [availableYears, documents, records]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of CATEGORIES) counts.set(c, 0);
    for (const r of filteredRecords) {
      counts.set(r.category, (counts.get(r.category) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [filteredRecords]);

  const maxYearRecords = Math.max(1, ...yearBreakdown.map((y) => y.records));
  const maxCatRecords = Math.max(1, ...categoryBreakdown.map((c) => c.count));

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(quickQuery.trim());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
            IP Phone Operations Overview
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {selectedYear === 'all'
              ? `Consolidated metrics across ${availableYears.length} registered year${availableYears.length === 1 ? '' : 's'}`
              : `Filtered metrics for Year ${selectedYear}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 overflow-x-auto">
            <button
              type="button"
              onClick={() => onSelectYear('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                selectedYear === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Years
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => onSelectYear(yr)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedYear === yr
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {yr}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FolderUp className="w-4 h-4" />
            Upload Folders
          </button>
        </div>
      </div>

      <form
        onSubmit={handleQuickSearchSubmit}
        className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Quick smart search: Employee name, Serial number, IP address, MAC, Asset ID, Model, or keyword..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Search All Records
        </button>
      </form>

      {metrics.duplicateCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong className="tabular-nums font-semibold">{metrics.duplicateCount}</strong>{' '}
              duplicate serial, MAC, asset, or file records detected. All original files and entries are preserved safely.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('categories')}
            className="text-xs font-medium text-amber-900 hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            Review Duplicates
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total IP Phones</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            {metrics.totalPhones.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Unique serial, MAC, or asset units</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Records</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            {metrics.totalRecords.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Indexed rows & document entries</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Uploaded Documents</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            {metrics.totalDocuments.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Excel, CSV, Word, and PDF originals</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Year-wise Records</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1.5">
            {metrics.yearWiseRecords.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {availableYears.length} active year{availableYears.length === 1 ? '' : 's'} tracked
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active IP Phones</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1.5">
            {metrics.activeCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Verified operational status</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Faulty IP Phones</p>
          <p className="text-2xl font-bold text-red-700 tabular-nums mt-1.5">
            {metrics.faultyCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Faulty, damaged, or DOA flagged</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Warranty Expired</p>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1.5">
            {metrics.warrantyExpiredCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Out-of-warranty units recorded</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Under Repair</p>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1.5">
            {metrics.underRepairCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">RMA & maintenance workflow</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Replacement Records</p>
          <p className="text-2xl font-bold text-blue-700 tabular-nums mt-1.5">
            {metrics.replacementCount.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 mt-1">Swapped & replacement entries</p>
        </div>
      </div>

      {documents.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto text-slate-600">
            <FolderUp className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">
              No IP Phone Documents Uploaded Yet
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Upload your 2025, 2026, or future year IP Phone folders containing Excel, CSV, Word, or PDF files. Real records will be extracted and indexed automatically without any simulated placeholder data.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('upload')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
          >
            <FolderUp className="w-4 h-4" />
            Upload IP Phone Folders
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Year-wise Records Comparison
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automatically expands when new year folders are uploaded
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('years')}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                Manage Years
              </button>
            </div>

            <div className="space-y-3 pt-2">
              {yearBreakdown.map((item) => {
                const widthPct = Math.max(4, Math.round((item.records / maxYearRecords) * 100));
                return (
                  <div key={item.year} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-900 tabular-nums">
                        {item.year}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {item.docs} docs · {item.records} records · {item.active} active · {item.issues} issues
                      </span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-700 rounded-full transition-all"
                        style={{ width: `${item.records === 0 ? 0 : widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Top Indexed Categories
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any category to inspect matching records
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('categories')}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer whitespace-nowrap"
              >
                All 16 Categories
              </button>
            </div>

            <div className="space-y-2.5 pt-2">
              {categoryBreakdown.slice(0, 8).map((cat) => {
                const widthPct = Math.max(3, Math.round((cat.count / maxCatRecords) * 100));
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => onFilterCategory(cat.name)}
                    className="w-full text-left group space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 group-hover:text-blue-700 transition-colors">
                        {cat.name}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {cat.count.toLocaleString()}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-700 group-hover:bg-blue-700 rounded-full transition-colors"
                        style={{ width: `${cat.count === 0 ? 0 : widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
