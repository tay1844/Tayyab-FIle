import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  CalendarRange,
  FileText,
  FolderUp,
  Layers,
  LogOut,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  acknowledgeDuplicateRecord,
  ensureUserProfile,
  fetchWorkspaceData,
  registerYear,
  removeCustomYear,
  saveParsedDocumentAndRecords,
  saveUploadBatch,
  updateDocumentCategory,
  updateRecordFields,
  updateUploadBatchProgress,
} from './lib/firestoreService';
import {
  createSafeId,
  parseAndExtractFile,
  type DuplicateLookup,
} from './lib/extractor';
import { listVaultDocumentIds, saveOriginalFile } from './lib/vault';
import type {
  AppView,
  DocumentFile,
  PhoneRecord,
  RecordStatus,
  UploadBatch,
  UploadProgressItem,
  YearEntry,
} from './types/dms';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignInScreen } from './components/SignInScreen';
import { DashboardView } from './components/DashboardView';
import { SmartSearchView } from './components/SmartSearchView';
import { DocumentsView } from './components/DocumentsView';
import { CategoriesView } from './components/CategoriesView';
import { BulkUploadView } from './components/BulkUploadView';
import { YearsAnalyticsView } from './components/YearsAnalyticsView';
import { SettingsView } from './components/SettingsView';
import { DocumentPreviewModal } from './components/DocumentPreviewModal';
import { RecordDetailModal } from './components/RecordDetailModal';

const NAV_ITEMS: { id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'search', label: 'Smart Search', icon: Search },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'categories', label: 'Categories', icon: Layers },
  { id: 'upload', label: 'Bulk Upload', icon: FolderUp },
  { id: 'years', label: 'Years & Analytics', icon: CalendarRange },
  { id: 'settings', label: 'Vault & Hosting', icon: Settings },
];

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  const [years, setYears] = useState<YearEntry[]>([]);
  const [documents, setDocuments] = useState<DocumentFile[]>([]);
  const [records, setRecords] = useState<PhoneRecord[]>([]);
  const [batches, setBatches] = useState<UploadBatch[]>([]);
  const [vaultIds, setVaultIds] = useState<Set<string>>(new Set());

  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [searchQueryInit, setSearchQueryInit] = useState('');
  const [searchCategoryInit, setSearchCategoryInit] = useState('all');
  const [selectedCategoryTab, setSelectedCategoryTab] = useState('all');

  const [isUploading, setIsUploading] = useState(false);
  const [progressItems, setProgressItems] = useState<UploadProgressItem[]>([]);

  const [previewTarget, setPreviewTarget] = useState<{
    doc: DocumentFile;
    sheetName?: string;
    rowNumber?: number;
    pageNumber?: number;
  } | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<PhoneRecord | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshVault = useCallback(async () => {
    const ids = await listVaultDocumentIds();
    setVaultIds(ids);
  }, []);

  const loadWorkspace = useCallback(async (currentUser: User) => {
    setLoadingData(true);
    try {
      await ensureUserProfile(currentUser);
      const [data, ids] = await Promise.all([
        fetchWorkspaceData(currentUser.uid),
        listVaultDocumentIds(),
      ]);
      setYears(data.years);
      setDocuments(data.documents);
      setRecords(data.records);
      setBatches(data.batches);
      setVaultIds(ids);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    loadWorkspace(user);
  }, [authReady, user, loadWorkspace]);

  const availableYears = useMemo(() => {
    const set = new Set<number>(years.map((y) => y.year));
    for (const d of documents) set.add(d.year);
    for (const r of records) set.add(r.year);
    return Array.from(set).sort((a, b) => b - a);
  }, [years, documents, records]);

  const docMap = useMemo(() => new Map(documents.map((d) => [d.id, d])), [documents]);

  const handleStartUpload = async (
    files: { file: File; folderPath: string }[],
    options: {
      mode: 'auto' | 'manual';
      fallbackYear: number;
      manualYear: number;
      batchName: string;
    },
  ) => {
    if (!user || files.length === 0) return;
    setIsUploading(true);

    const batchId = createSafeId('batch');
    const initialYear = options.mode === 'manual' ? options.manualYear : options.fallbackYear;

    const initialProgress: UploadProgressItem[] = files.map((f) => ({
      fileName: f.file.name,
      folderPath: f.folderPath,
      status: 'queued',
      year: initialYear,
      recordsFound: 0,
      duplicatesFound: 0,
    }));
    setProgressItems(initialProgress);

    await saveUploadBatch(user.uid, {
      id: batchId,
      ownerId: user.uid,
      batchName: options.batchName.slice(0, 255),
      year: initialYear,
      totalFiles: files.length,
      processedFiles: 0,
      failedFiles: 0,
      recordsExtracted: 0,
      duplicatesFound: 0,
      errorSummary: '',
    });

    const duplicateLookup: DuplicateLookup = {
      fileHashes: new Map(),
      serials: new Map(),
      macs: new Map(),
      assets: new Map(),
    };
    for (const d of documents) {
      if (d.sha256) {
        duplicateLookup.fileHashes.set(d.sha256, `${d.fileName} (${d.year})`);
      }
    }
    for (const r of records) {
      const label = `${r.documentName} (${r.year})`;
      if (r.serialNumber) duplicateLookup.serials.set(r.serialNumber.toUpperCase(), label);
      if (r.macAddress) duplicateLookup.macs.set(r.macAddress.toUpperCase().replace(/[-.]/g, ':'), label);
      if (r.assetNumber) duplicateLookup.assets.set(r.assetNumber.toUpperCase(), label);
    }

    const knownYears = new Set<number>(availableYears);
    let processedFiles = 0;
    let failedFiles = 0;
    let totalRecords = 0;
    let totalDuplicates = 0;
    const errorNotes: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const item = files[i];
      setProgressItems((prev) =>
        prev.map((p, idx) => (idx === i ? { ...p, status: 'parsing' } : p)),
      );

      try {
        const parsed = await parseAndExtractFile({
          file: item.file,
          folderPath: item.folderPath,
          ownerId: user.uid,
          batchId,
          defaultYear: options.fallbackYear,
          manualYearOverride: options.mode === 'manual' ? options.manualYear : null,
          duplicateLookup,
        });

        setProgressItems((prev) =>
          prev.map((p, idx) =>
            idx === i ? { ...p, status: 'saving', year: parsed.detectedYear } : p,
          ),
        );

        await saveOriginalFile(parsed.document.id, item.file, item.folderPath);

        if (!knownYears.has(parsed.detectedYear)) {
          await registerYear(user.uid, parsed.detectedYear, `FY ${parsed.detectedYear}`);
          knownYears.add(parsed.detectedYear);
        }

        await saveParsedDocumentAndRecords(user.uid, parsed.document, parsed.records);

        processedFiles += 1;
        totalRecords += parsed.records.length;
        totalDuplicates += parsed.duplicatesCount;
        if (parsed.document.processingStatus === 'error') {
          failedFiles += 1;
          errorNotes.push(`${item.file.name}: ${parsed.document.errorMessage}`);
        }

        setProgressItems((prev) =>
          prev.map((p, idx) =>
            idx === i
              ? {
                  ...p,
                  status: parsed.document.processingStatus === 'error' ? 'error' : 'done',
                  year: parsed.detectedYear,
                  recordsFound: parsed.records.length,
                  duplicatesFound: parsed.duplicatesCount,
                  error: parsed.document.errorMessage || undefined,
                }
              : p,
          ),
        );
      } catch (err) {
        failedFiles += 1;
        processedFiles += 1;
        const msg = err instanceof Error ? err.message : 'Processing failed';
        errorNotes.push(`${item.file.name}: ${msg}`);
        setProgressItems((prev) =>
          prev.map((p, idx) =>
            idx === i ? { ...p, status: 'error', error: msg } : p,
          ),
        );
      }
    }

    await updateUploadBatchProgress(user.uid, batchId, {
      processedFiles,
      failedFiles,
      recordsExtracted: totalRecords,
      duplicatesFound: totalDuplicates,
      errorSummary: errorNotes.join(' | ').slice(0, 2000),
    });

    await loadWorkspace(user);
    setIsUploading(false);
  };

  const handleUpdateDocumentCategory = async (
    docItem: DocumentFile,
    category: string,
    year: number,
  ) => {
    if (!user) return;
    await updateDocumentCategory(user.uid, docItem.id, category, year);
    setDocuments((prev) =>
      prev.map((d) => (d.id === docItem.id ? { ...d, category, year } : d)),
    );
  };

  const handleSaveRecordCorrection = async (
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
  ) => {
    if (!user) return;
    const updated = await updateRecordFields(user.uid, record, patch);
    setRecords((prev) => prev.map((r) => (r.id === record.id ? updated : r)));
    setSelectedRecord(updated);
  };

  const handleAcknowledgeDuplicate = async (record: PhoneRecord) => {
    if (!user) return;
    await acknowledgeDuplicateRecord(user.uid, record.id, false, '');
    setRecords((prev) =>
      prev.map((r) =>
        r.id === record.id ? { ...r, isDuplicate: false, duplicateReason: '' } : r,
      ),
    );
    if (selectedRecord?.id === record.id) {
      setSelectedRecord({ ...selectedRecord, isDuplicate: false, duplicateReason: '' });
    }
  };

  const handleAddYear = async (year: number, label: string) => {
    if (!user) return;
    const entry = await registerYear(user.uid, year, label);
    setYears((prev) => {
      const filtered = prev.filter((y) => y.year !== year);
      return [entry, ...filtered].sort((a, b) => b.year - a.year);
    });
  };

  const handleRemoveYear = async (yearId: string) => {
    if (!user) return;
    await removeCustomYear(user.uid, yearId);
    setYears((prev) => prev.filter((y) => y.id !== yearId));
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Initializing workspace...
      </div>
    );
  }

  if (!user) {
    return <SignInScreen />;
  }

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeView)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 border-b border-slate-200 flex items-center">
          <span className="font-display font-bold text-base text-slate-900 tracking-tight whitespace-nowrap">
            IP Phone DMS
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="px-2">
            <p className="text-xs font-medium text-slate-900 truncate">
              {user.displayName || 'Workspace User'}
            </p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-white h-full border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display font-bold text-base text-slate-900">
                IP Phone DMS
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 rounded-lg cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-600 truncate">
              <span className="font-medium text-slate-900 whitespace-nowrap">
                IP Phone Repository
              </span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('search')}
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              Smart Search
            </button>
            <button
              type="button"
              onClick={() => setActiveView('upload')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <FolderUp className="w-3.5 h-3.5" />
              Upload Folders
            </button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loadingData && documents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Loading your IP Phone document index...
            </div>
          ) : (
            <>
              {activeView === 'dashboard' && (
                <DashboardView
                  documents={documents}
                  records={records}
                  availableYears={availableYears}
                  selectedYear={selectedYear}
                  onSelectYear={setSelectedYear}
                  onNavigate={setActiveView}
                  onQuickSearch={(q) => {
                    setSearchQueryInit(q);
                    setSearchCategoryInit('all');
                    setActiveView('search');
                  }}
                  onFilterCategory={(cat) => {
                    setSearchQueryInit('');
                    setSearchCategoryInit(cat);
                    setActiveView('search');
                  }}
                />
              )}

              {activeView === 'search' && (
                <SmartSearchView
                  key={`${searchQueryInit}__${searchCategoryInit}`}
                  records={records}
                  documents={documents}
                  availableYears={availableYears}
                  initialQuery={searchQueryInit}
                  initialCategory={searchCategoryInit}
                  onSelectRecord={setSelectedRecord}
                  onOpenOriginal={(doc, rec) =>
                    setPreviewTarget({
                      doc,
                      sheetName: rec.sheetName || undefined,
                      rowNumber: rec.rowNumber || undefined,
                      pageNumber: rec.pageNumber || undefined,
                    })
                  }
                />
              )}

              {activeView === 'documents' && (
                <DocumentsView
                  documents={documents}
                  availableYears={availableYears}
                  vaultIds={vaultIds}
                  onPreviewDocument={(doc) => setPreviewTarget({ doc })}
                  onUpdateDocumentCategory={handleUpdateDocumentCategory}
                />
              )}

              {activeView === 'categories' && (
                <CategoriesView
                  records={records}
                  documents={documents}
                  selectedCategory={selectedCategoryTab}
                  onSelectCategory={setSelectedCategoryTab}
                  onInspectRecord={setSelectedRecord}
                  onOpenOriginal={(doc, rec) =>
                    setPreviewTarget({
                      doc,
                      sheetName: rec.sheetName || undefined,
                      rowNumber: rec.rowNumber || undefined,
                      pageNumber: rec.pageNumber || undefined,
                    })
                  }
                  onAcknowledgeDuplicate={handleAcknowledgeDuplicate}
                />
              )}

              {activeView === 'upload' && (
                <BulkUploadView
                  availableYears={availableYears}
                  batches={batches}
                  isUploading={isUploading}
                  progressItems={progressItems}
                  onStartUpload={handleStartUpload}
                />
              )}

              {activeView === 'years' && (
                <YearsAnalyticsView
                  years={years}
                  documents={documents}
                  records={records}
                  onAddYear={handleAddYear}
                  onRemoveYear={handleRemoveYear}
                  onSelectYearDashboard={(yr) => {
                    setSelectedYear(yr);
                    setActiveView('dashboard');
                  }}
                />
              )}

              {activeView === 'settings' && (
                <SettingsView
                  documents={documents}
                  vaultCount={vaultIds.size}
                  userEmail={user.email || ''}
                  onVaultUpdated={refreshVault}
                />
              )}
            </>
          )}
        </main>
      </div>

      <DocumentPreviewModal
        document={previewTarget?.doc || null}
        highlightSheetName={previewTarget?.sheetName}
        highlightRowNumber={previewTarget?.rowNumber}
        highlightPageNumber={previewTarget?.pageNumber}
        onClose={() => setPreviewTarget(null)}
      />

      {selectedRecord && (
        <RecordDetailModal
          key={selectedRecord.id}
          record={selectedRecord}
          sourceDoc={docMap.get(selectedRecord.documentId)}
          onClose={() => setSelectedRecord(null)}
          onOpenOriginal={(doc, rec) => {
            setSelectedRecord(null);
            setPreviewTarget({
              doc,
              sheetName: rec.sheetName || undefined,
              rowNumber: rec.rowNumber || undefined,
              pageNumber: rec.pageNumber || undefined,
            });
          }}
          onSaveCorrection={handleSaveRecordCorrection}
          onAcknowledgeDuplicate={handleAcknowledgeDuplicate}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
