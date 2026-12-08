import { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  X,
} from 'lucide-react';
import type { DocumentFile } from '../types/dms';
import { downloadOriginalFile, getOriginalFile } from '../lib/vault';

interface DocumentPreviewModalProps {
  document: DocumentFile | null;
  highlightSheetName?: string;
  highlightRowNumber?: number;
  highlightPageNumber?: number;
  onClose: () => void;
}

export function DocumentPreviewModal({
  document: docMeta,
  highlightSheetName,
  highlightRowNumber,
  highlightPageNumber,
  onClose,
}: DocumentPreviewModalProps) {
  const [loading, setLoading] = useState(false);
  const [inVault, setInVault] = useState(false);
  const [sheets, setSheets] = useState<{ name: string; rows: string[][] }[]>([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [wordHtml, setWordHtml] = useState('');
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [error, setError] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const highlightedRowRef = useRef<HTMLTableRowElement | null>(null);

  useEffect(() => {
    if (!docMeta) return;
    let cancelled = false;

    const loadPreview = async () => {
      setLoading(true);
      setError('');
      setSheets([]);
      setWordHtml('');
      setPdfBytes(null);
      setPdfTotalPages(0);

      try {
        const vaultRecord = await getOriginalFile(docMeta.id);
        if (cancelled) return;

        if (!vaultRecord) {
          setInVault(false);
          setLoading(false);
          return;
        }

        setInVault(true);
        const buffer = await vaultRecord.blob.arrayBuffer();
        if (cancelled) return;

        if (docMeta.fileType === 'xlsx' || docMeta.fileType === 'xls' || docMeta.fileType === 'csv') {
          const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
          const parsedSheets = wb.SheetNames.map((name) => {
            const sheet = wb.Sheets[name];
            const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
            const stringRows = rawRows.map((r) =>
              Array.isArray(r)
                ? r.map((c) => {
                    if (c instanceof Date && !Number.isNaN(c.getTime())) {
                      return c.toISOString().slice(0, 10);
                    }
                    return c === null || c === undefined ? '' : String(c);
                  })
                : [],
            );
            return { name, rows: stringRows };
          });
          setSheets(parsedSheets);
          const initialSheet =
            highlightSheetName && parsedSheets.some((s) => s.name === highlightSheetName)
              ? highlightSheetName
              : parsedSheets[0]?.name || '';
          setActiveSheet(initialSheet);
        } else if (docMeta.fileType === 'docx') {
          const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
          if (!cancelled) setWordHtml(result.value);
        } else if (docMeta.fileType === 'pdf') {
          const bytes = new Uint8Array(buffer);
          setPdfBytes(bytes);
          setPdfPage(highlightPageNumber && highlightPageNumber > 0 ? highlightPageNumber : 1);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to preview file.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadPreview();
    return () => {
      cancelled = true;
    };
  }, [docMeta, highlightSheetName, highlightPageNumber]);

  useEffect(() => {
    if (!pdfBytes || !canvasRef.current) return;
    let cancelled = false;

    const renderPage = async () => {
      try {
        const pdf = await pdfjsLib.getDocument({ data: pdfBytes.slice() }).promise;
        if (cancelled) return;
        setPdfTotalPages(pdf.numPages);
        const safePage = Math.min(Math.max(1, pdfPage), pdf.numPages);
        const page = await pdf.getPage(safePage);
        const viewport = page.getViewport({ scale: 1.35 });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render PDF page.');
        }
      }
    };

    renderPage();
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, pdfPage]);

  useEffect(() => {
    if (highlightedRowRef.current) {
      highlightedRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeSheet, sheets, highlightRowNumber]);

  if (!docMeta) return null;

  const currentSheetData = sheets.find((s) => s.name === activeSheet);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${docMeta.fileName}`}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-white">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2.5">
              {docMeta.fileType === 'pdf' || docMeta.fileType === 'docx' || docMeta.fileType === 'doc' ? (
                <FileText className="w-5 h-5 text-blue-700 shrink-0" />
              ) : (
                <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
              )}
              <h2 className="text-base font-semibold text-slate-900 truncate">
                {docMeta.fileName}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <FolderOpen className="w-3.5 h-3.5" />
                {docMeta.folderPath || 'Root Folder'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Year {docMeta.year}</span>
              <span aria-hidden="true">·</span>
              <span>{docMeta.category}</span>
              {highlightSheetName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-700 font-medium">
                    Sheet: {highlightSheetName}
                    {highlightRowNumber ? `, Row ${highlightRowNumber}` : ''}
                  </span>
                </>
              )}
              {highlightPageNumber ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-700 font-medium">Page {highlightPageNumber}</span>
                </>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadOriginalFile(docMeta.id, docMeta.fileName)}
              disabled={!inVault}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 disabled:text-slate-600 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download Original
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Close document preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 p-6">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              Loading original document preview...
            </div>
          ) : error ? (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {error}
            </div>
          ) : !inVault ? (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900">
                  Original Binary Stored on Uploading Device
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  All extracted records and searchable text are synced in your cloud database, while the full original binary file is stored in the uploading browser&apos;s local document vault. You can restore the vault backup ZIP from Settings if switching devices.
                </p>
              </div>
              <div className="border-t border-slate-200 pt-4">
                <p className="text-xs font-medium text-slate-700 mb-2">
                  Extracted Document Text Preview
                </p>
                <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap bg-slate-50 p-4 rounded-lg border border-slate-200 max-h-96 overflow-auto">
                  {docMeta.rawTextPreview || 'No text preview available.'}
                </pre>
              </div>
            </div>
          ) : sheets.length > 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col h-full">
              <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 flex items-center gap-1 overflow-x-auto">
                {sheets.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setActiveSheet(s.name)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activeSheet === s.name
                        ? 'bg-white text-blue-700 border border-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-auto">
                {currentSheetData && (
                  <table className="w-full border-collapse text-xs">
                    <tbody>
                      {currentSheetData.rows.slice(0, 500).map((row, rIdx) => {
                        const excelRowNum = rIdx + 1;
                        const isMatched =
                          highlightRowNumber === excelRowNum &&
                          (!highlightSheetName || highlightSheetName === currentSheetData.name);
                        return (
                          <tr
                            key={rIdx}
                            ref={isMatched ? highlightedRowRef : undefined}
                            className={
                              isMatched
                                ? 'bg-amber-50 font-medium text-slate-900'
                                : rIdx === 0
                                  ? 'bg-slate-100 font-semibold text-slate-800'
                                  : 'hover:bg-slate-50 text-slate-700'
                            }
                          >
                            <td className="px-3 py-2 border-b border-r border-slate-200 bg-slate-50 text-slate-400 font-mono tabular-nums text-right w-12 select-none">
                              {excelRowNum}
                            </td>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-2 border-b border-r border-slate-200 max-w-xs truncate"
                                title={cell}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          ) : wordHtml ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-4xl mx-auto">
              <div
                className="prose prose-sm prose-slate max-w-none [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-200 [&_td]:p-2 [&_th]:border [&_th]:border-slate-200 [&_th]:p-2 [&_th]:bg-slate-50"
                dangerouslySetInnerHTML={{ __html: wordHtml }}
              />
            </div>
          ) : pdfBytes ? (
            <div className="flex flex-col items-center space-y-4">
              <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg px-4 py-2">
                <button
                  type="button"
                  onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                  disabled={pdfPage <= 1}
                  className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                  aria-label="Previous PDF page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-medium text-slate-700 tabular-nums">
                  Page {pdfPage} of {pdfTotalPages || 1}
                </span>
                <button
                  type="button"
                  onClick={() => setPdfPage((p) => Math.min(pdfTotalPages || 1, p + 1))}
                  disabled={pdfPage >= pdfTotalPages}
                  className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                  aria-label="Next PDF page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-3 overflow-auto max-w-full">
                <canvas ref={canvasRef} className="block mx-auto" />
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-6">
              <p className="text-xs font-medium text-slate-700 mb-2">Extracted Content</p>
              <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap">
                {docMeta.rawTextPreview || 'No preview available.'}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
