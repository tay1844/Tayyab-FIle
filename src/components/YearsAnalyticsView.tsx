import { useMemo, useState } from 'react';
import { CalendarPlus, Trash2 } from 'lucide-react';
import type { DocumentFile, PhoneRecord, YearEntry } from '../types/dms';

interface YearsAnalyticsViewProps {
  years: YearEntry[];
  documents: DocumentFile[];
  records: PhoneRecord[];
  onAddYear: (year: number, label: string) => Promise<void>;
  onRemoveYear: (yearId: string) => Promise<void>;
  onSelectYearDashboard: (year: number) => void;
}

export function YearsAnalyticsView({
  years,
  documents,
  records,
  onAddYear,
  onRemoveYear,
  onSelectYearDashboard,
}: YearsAnalyticsViewProps) {
  const [newYear, setNewYear] = useState<string>('2027');
  const [newLabel, setNewLabel] = useState<string>('');
  const [adding, setAdding] = useState(false);

  const yearStats = useMemo(() => {
    const yearSet = new Set<number>(years.map((y) => y.year));
    for (const d of documents) yearSet.add(d.year);
    for (const r of records) yearSet.add(r.year);

    const registeredMap = new Map(years.map((y) => [y.year, y]));
    return Array.from(yearSet)
      .sort((a, b) => a - b)
      .map((yr) => {
        const docs = documents.filter((d) => d.year === yr);
        const recs = records.filter((r) => r.year === yr);
        const active = recs.filter((r) => r.status === 'Active').length;
        const faulty = recs.filter((r) => r.status === 'Faulty' || r.status === 'DOA').length;
        const repair = recs.filter((r) => r.status === 'Under Repair').length;
        const expired = recs.filter((r) => r.status === 'Warranty Expired').length;
        const replaced = recs.filter((r) => r.status === 'Replaced').length;
        const duplicates = recs.filter((r) => r.isDuplicate).length;
        const reg = registeredMap.get(yr);

        return {
          year: yr,
          label: reg?.label || `FY ${yr}`,
          isRegistered: Boolean(reg),
          docsCount: docs.length,
          recordsCount: recs.length,
          active,
          faulty,
          repair,
          expired,
          replaced,
          duplicates,
        };
      });
  }, [years, documents, records]);

  const handleAddYear = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(newYear);
    if (!Number.isInteger(parsed) || parsed < 1990 || parsed > 2100) return;
    setAdding(true);
    try {
      await onAddYear(parsed, newLabel.trim() || `FY ${parsed}`);
      setNewLabel('');
      setNewYear(String(parsed + 1));
    } finally {
      setAdding(false);
    }
  };

  const maxRecords = Math.max(1, ...yearStats.map((y) => y.recordsCount));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
          Unlimited Year Management & Analytics
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Add any past, present, or future year (2025, 2026, 2027, 2028, 2029, 2030+) or let folder uploads register new years automatically
        </p>
      </div>

      <form
        onSubmit={handleAddYear}
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-end gap-4"
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Year (1990–2100)
          </label>
          <input
            type="number"
            min={1990}
            max={2100}
            required
            value={newYear}
            onChange={(e) => setNewYear(e.target.value)}
            className="w-32 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Year Label (Optional)
          </label>
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="e.g. FY 2027 IP Phone Rollout"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <button
          type="submit"
          disabled={adding}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
        >
          <CalendarPlus className="w-4 h-4" />
          {adding ? 'Adding...' : 'Add Year'}
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Multi-Year Comparison Chart
        </h2>
        {yearStats.length === 0 ? (
          <p className="text-xs text-slate-500">
            Add a year or upload a folder to begin multi-year comparison.
          </p>
        ) : (
          <div className="space-y-4">
            {yearStats.map((item) => {
              const totalW = Math.round((item.recordsCount / maxRecords) * 100);
              return (
                <div key={item.year} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => onSelectYearDashboard(item.year)}
                      className="font-semibold text-blue-700 hover:underline tabular-nums cursor-pointer"
                    >
                      {item.year} — {item.label}
                    </button>
                    <span className="text-slate-600 tabular-nums">
                      {item.recordsCount} total · {item.active} active · {item.faulty + item.repair} faulty/repair
                    </span>
                  </div>
                  <div className="h-3 bg-slate-100 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-blue-700 transition-all"
                      style={{ width: `${item.recordsCount === 0 ? 0 : Math.max(2, totalW)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">
            Year-by-Year Comparison Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="py-3 px-4">Year</th>
                <th className="py-3 px-4 text-right">Docs</th>
                <th className="py-3 px-4 text-right">Records</th>
                <th className="py-3 px-4 text-right">Active</th>
                <th className="py-3 px-4 text-right">Faulty / DOA</th>
                <th className="py-3 px-4 text-right">Under Repair</th>
                <th className="py-3 px-4 text-right">Warranty Exp.</th>
                <th className="py-3 px-4 text-right">Replaced</th>
                <th className="py-3 px-4 text-right">Duplicates</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {yearStats.map((row) => (
                <tr key={row.year} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => onSelectYearDashboard(row.year)}
                      className="font-semibold text-blue-700 hover:underline tabular-nums cursor-pointer"
                    >
                      {row.year}
                    </button>
                    <div className="text-slate-500">{row.label}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{row.docsCount}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">{row.recordsCount}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">{row.active}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">{row.faulty}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{row.repair}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{row.expired}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-blue-700">{row.replaced}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{row.duplicates}</td>
                  <td className="py-3 px-4 text-right">
                    {row.isRegistered && row.docsCount === 0 && row.recordsCount === 0 ? (
                      <button
                        type="button"
                        onClick={() => onRemoveYear(String(row.year))}
                        className="p-1.5 text-slate-500 hover:text-red-700 rounded-md cursor-pointer"
                        title="Remove unused year tag"
                        aria-label={`Remove unused year ${row.year}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectYearDashboard(row.year)}
                        className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        Open
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
