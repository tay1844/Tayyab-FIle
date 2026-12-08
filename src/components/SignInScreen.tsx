import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { FolderArchive, Lock, Search, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

export function SignInScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    setLoading(true);
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center px-6 py-12">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="lg:col-span-7 p-8 lg:p-10 space-y-6 border-b lg:border-b-0 lg:border-r border-slate-200">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-blue-700">
              Enterprise Asset & Record Governance
            </p>
            <h1 className="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight text-balance">
              IP Phone Centralized Document Management & Smart Search System
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Upload multi-year IP Phone folders in bulk, automatically extract and categorize inventory, warranty, repair, DOA, and CAPEX records, and trace every search result back to its exact original file, sheet, and row.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-medium text-sm">
                <FolderArchive className="w-4 h-4 text-blue-700 shrink-0" />
                <span>Bulk Folder Ingestion</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Supports Excel (.xlsx, .xls, .csv), Word (.docx, .doc), and PDF files across unlimited years.
              </p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-medium text-sm">
                <Search className="w-4 h-4 text-blue-700 shrink-0" />
                <span>Exact Source Traceability</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Search by serial, MAC, IP, employee, asset ID, or keyword and open the original sheet or page.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 p-8 lg:p-10 flex flex-col justify-center bg-white space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              Protected Workspace Access
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Sign in with your verified Google account to protect confidential corporate IP Phone and employee records.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 break-words">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            {loading ? 'Signing in...' : 'Sign in with Google'}
          </button>

          <p className="text-xs text-slate-500 leading-relaxed">
            Original documents remain untouched and preserved with their original folder paths and filenames.
          </p>
        </div>
      </div>
    </div>
  );
}
