import { useRef, useState } from 'react';
import { Archive, CheckCircle2, Cloud, Globe, Upload } from 'lucide-react';
import type { DocumentFile } from '../types/dms';
import { exportVaultAsZip, restoreVaultFromZip } from '../lib/vault';

interface SettingsViewProps {
  documents: DocumentFile[];
  vaultCount: number;
  userEmail: string;
  onVaultUpdated: () => Promise<void>;
}

export function SettingsView({
  documents,
  vaultCount,
  userEmail,
  onVaultUpdated,
}: SettingsViewProps) {
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const handleExportVault = async () => {
    setBusy(true);
    setStatusMessage('');
    try {
      const zipBlob = await exportVaultAsZip(documents);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ip_phone_original_documents_vault_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatusMessage('Original document vault exported as ZIP preserving all folder structures.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreVault = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setStatusMessage('');
    try {
      const res = await restoreVaultFromZip(file, documents);
      await onVaultUpdated();
      setStatusMessage(`Restored ${res.restored} original document(s) into this browser's local vault.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl lg:text-2xl font-bold text-slate-900 tracking-tight">
          Vault Backup & Hosting Configuration
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage your original document vault backups and public hosting configuration
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Cloud className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Active Workspace Security
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Signed in as <span className="font-medium text-slate-900">{userEmail}</span>. All indexed records, document metadata, and upload history are stored privately in your Firebase Firestore workspace with strict owner-only security rules.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Archive className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900">
              Original Document Binary Vault ({vaultCount} of {documents.length} cached locally)
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Full unmodified Excel, Word, and PDF binaries are saved locally in IndexedDB so previews and downloads work instantaneously with zero file-size limits. Export a ZIP backup to transfer original binaries to another workstation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={busy || vaultCount === 0}
            onClick={handleExportVault}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 rounded-lg cursor-pointer transition-colors"
          >
            <Archive className="w-4 h-4" />
            Export Original Documents (.zip)
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => restoreInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4" />
            Restore Vault Backup (.zip)
          </button>

          <input
            ref={restoreInputRef}
            type="file"
            accept=".zip"
            className="hidden"
            onChange={(e) => {
              handleRestoreVault(e.target.files?.[0]);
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

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-start gap-3">
          <Globe className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
          <div className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-900">
              GitHub & Netlify Public Hosting Checklist
            </h2>
            <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>Download or export this complete project folder and upload all files to a new GitHub repository.</li>
              <li>In Netlify, choose <strong>Add new site &rarr; Import an existing project</strong> and connect your GitHub repository.</li>
              <li>Netlify automatically detects <code className="font-mono bg-slate-100 px-1 rounded">netlify.toml</code> (Build command: <code className="font-mono bg-slate-100 px-1 rounded">npm run build</code>, Publish directory: <code className="font-mono bg-slate-100 px-1 rounded">dist</code>).</li>
              <li>After Netlify gives you a public URL (for example <code className="font-mono bg-slate-100 px-1 rounded">your-site.netlify.app</code>), open the Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains and add your Netlify domain so Google Sign-In works on your live site.</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
