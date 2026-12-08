import { useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Globe,
  HardDrive,
  Lock,
  ShieldOff,
  Upload,
} from 'lucide-react';
import type { DocumentFile } from '../types/dms';
import {
  clearWorkspacePasscode,
  exportFullWorkspaceBackup,
  hasWorkspacePasscode,
  restoreFullWorkspaceBackup,
  setWorkspacePasscode,
} from '../lib/localStore';

interface SettingsViewProps {
  documents: DocumentFile[];
  recordsCount: number;
  vaultCount: number;
  onWorkspaceRestored: () => Promise<void>;
  onPasscodeChanged: () => void;
}

export function SettingsView({
  documents,
  recordsCount,
  vaultCount,
  onWorkspaceRestored,
  onPasscodeChanged,
}: SettingsViewProps) {
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeEnabled, setPasscodeEnabled] = useState(hasWorkspacePasscode());
  const [passcodeNotice, setPasscodeNotice] = useState('');

  const handleExportFullBackup = async () => {
    setBusy(true);
    setStatusMessage('');
    try {
      const zipBlob = await exportFullWorkspaceBackup();
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ip_phone_dms_full_backup_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMessage(
        'Complete workspace backup (.zip) exported including all indexed records, categories, and original documents.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFullBackup = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setStatusMessage('');
    try {
      const res = await restoreFullWorkspaceBackup(file);
      await onWorkspaceRestored();
      setStatusMessage(
        `Restored ${res.restoredDocs} documents, ${res.restoredRecords} records, and ${res.restoredFiles} original files into local storage.`,
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Failed to restore backup archive.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSavePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passcodeInput.trim().length < 4) {
      setPasscodeNotice('Please enter at least 4 characters.');
      return;
    }
    await setWorkspacePasscode(passcodeInput.trim());
    setPasscodeInput('');
    setPasscodeEnabled(true);
    setPasscodeNotice('Local workspace passcode lock enabled.');
    onPasscodeChanged();
  };

  const handleRemovePasscode = () => {
    clearWorkspacePasscode();
    setPasscodeEnabled(false);
    setPasscodeNotice('Local workspace passcode lock removed.');
    onPasscodeChanged();
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
          Local Storage, Backup & Free Hosting
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          100% browser-local storage with zero paid APIs, zero monthly fees, and permanent free GitHub Pages compatibility
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-start gap-3">
          <HardDrive className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              100% Free Local-Only Architecture
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Currently storing <strong className="text-slate-900 tabular-nums">{documents.length}</strong> document metadata records,{' '}
              <strong className="text-slate-900 tabular-nums">{recordsCount}</strong> extracted IP Phone records, and{' '}
              <strong className="text-slate-900 tabular-nums">{vaultCount}</strong> full original files directly in your browser&apos;s IndexedDB and localStorage. No cloud billing, no API keys, and no external servers are required.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Archive className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900">
              Full Workspace Backup & Restore (.zip)
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Export your entire local database (all years, categories, search index, manual corrections, and original Excel/Word/PDF files preserving folder structure) into one ZIP archive to transfer to another computer or keep an offline backup.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={busy || (documents.length === 0 && recordsCount === 0)}
            onClick={handleExportFullBackup}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 rounded-lg cursor-pointer transition-colors"
          >
            <Archive className="w-4 h-4" />
            Export Complete Backup (.zip)
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4" />
            Restore Backup (.zip)
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={(e) => {
              handleRestoreFullBackup(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>

        {statusMessage && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Lock className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900">
              Optional Local Passcode Lock ({passcodeEnabled ? 'Active' : 'Off'})
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Protect confidential office IP Phone records on shared workstations using a local passcode stored safely as a SHA-256 hash in browser storage.
            </p>
          </div>
        </div>

        <form onSubmit={handleSavePasscode} className="flex flex-wrap items-center gap-3">
          <input
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder={passcodeEnabled ? 'Enter new passcode to change...' : 'Set passcode (min 4 chars)...'}
            className="w-64 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
          >
            {passcodeEnabled ? 'Update Passcode' : 'Enable Passcode'}
          </button>
          {passcodeEnabled && (
            <button
              type="button"
              onClick={handleRemovePasscode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer transition-colors"
            >
              <ShieldOff className="w-3.5 h-3.5" />
              Remove Lock
            </button>
          )}
        </form>

        {passcodeNotice && (
          <p className="text-xs text-slate-700">{passcodeNotice}</p>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Globe className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Free Permanent GitHub Pages Hosting Guide
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Download the complete ready-to-upload project ZIP file below and upload its extracted contents to a GitHub repository to publish for free.
            </p>
            <div className="pt-1">
              <a
                href={`${import.meta.env.BASE_URL}ip-phone-dms-free-hosting.zip`}
                download="ip-phone-dms-free-hosting.zip"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
              >
                <Download className="w-4 h-4" />
                Download Free Hosting Project (.zip)
              </a>
            </div>
            <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed pt-2">
              <li>Download and extract the project ZIP file above, then upload all extracted files and folders to your GitHub repository (including <code className="font-mono bg-slate-100 px-1 rounded">.github/workflows/deploy.yml</code> and <code className="font-mono bg-slate-100 px-1 rounded">public/.nojekyll</code>).</li>
              <li>In <code className="font-mono bg-slate-100 px-1 rounded">.github/workflows/</code>, keep only <code className="font-mono bg-slate-100 px-1 rounded">deploy.yml</code> and delete any <code className="font-mono bg-slate-100 px-1 rounded">static.yml</code> or <code className="font-mono bg-slate-100 px-1 rounded">jekyll-gh-pages.yml</code> files.</li>
              <li>In your GitHub repository, open <strong>Settings &rarr; Pages</strong> and set <strong>Source</strong> to <strong>GitHub Actions</strong>.</li>
              <li>GitHub automatically builds <code className="font-mono bg-slate-100 px-1 rounded">dist/</code> and publishes your live website at <code className="font-mono bg-slate-100 px-1 rounded">https://tay1844.github.io/Tayyab-FIle/</code> completely free.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
