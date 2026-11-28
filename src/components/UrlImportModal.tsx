import { Globe, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { getFormatEntry, getSupportedTargets, normalizeExtension } from '../utils/conversionLogic';

interface UrlImportModalProps {
  defaultTarget: string;
  onClose: () => void;
  onConverted: (result: {
    jobId: string;
    inputFilename: string;
    inputFormat: string;
    inputSizeBytes: number;
    outputFilename: string;
    outputFormat: string;
    sizeBytes: number;
    mimeType: string;
    engineUsed: string;
    durationMs: number;
    downloadUrl: string;
    previewUrl: string;
    inlineDataBase64?: string;
  }) => void;
}

export function UrlImportModal({ defaultTarget, onClose, onConverted }: UrlImportModalProps) {
  const [url, setUrl] = useState('');
  const [toFormat, setToFormat] = useState(defaultTarget);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const cleanedUrl = url.split('?')[0].split('#')[0] || '';
  const lastSegment = cleanedUrl.replace(/^https?:\/\/[^/]+/i, '').split('/').pop() || '';
  const detectedExt = lastSegment.includes('.') ? normalizeExtension(lastSegment) : '';
  const validFormat = detectedExt ? getFormatEntry(detectedExt) : undefined;
  const targets = validFormat
    ? getSupportedTargets(validFormat.ext)
    : ['PDF', 'PNG', 'JPG', 'WEBP', 'DOCX', 'TXT', 'MD', 'ZIP'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!url.trim()) {
      setError('Please enter a valid HTTP or HTTPS file URL.');
      return;
    }
    setLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('cc_token') : null;
      const resp = await fetch('/api/convert/url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ url: url.trim(), toFormat }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'URL import failed.');
      }
      onConverted(data);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="url-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white dark:bg-[#1e1e1e] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-[#b5302d]/10 text-[#b5302d] flex items-center justify-center">
              <Globe className="w-4 h-4" />
            </span>
            <h3 id="url-modal-title" className="text-base font-semibold text-neutral-900 dark:text-white">
              Import &amp; Convert by URL
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close URL import"
            className="w-9 h-9 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label htmlFor="import-url-input" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Remote File URL (HTTPS or S3 / GCS / Azure presigned URL)
            </label>
            <input
              id="import-url-input"
              type="url"
              required
              placeholder="https://example.com/document.pdf"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5302d]"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setUrl(`${window.location.origin}/api/samples/pdf`);
                  setToFormat('DOCX');
                }}
                className="text-xs text-[#b5302d] hover:underline"
              >
                Use Sample PDF URL
              </button>
              <span className="text-neutral-300 dark:text-neutral-700">·</span>
              <button
                type="button"
                onClick={() => {
                  setUrl(`${window.location.origin}/api/samples/svg`);
                  setToFormat('PNG');
                }}
                className="text-xs text-[#b5302d] hover:underline"
              >
                Use Sample SVG URL
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="url-target-format" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Convert To Format
            </label>
            <select
              id="url-target-format"
              value={toFormat}
              onChange={(e) => setToFormat(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
            >
              {(targets.length > 0 ? targets : ['DOCX', 'PDF', 'PNG', 'TXT', 'ZIP']).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-3 py-2 rounded-md border border-red-200 dark:border-red-900">
              {error}
            </p>
          )}
        </div>

        <div className="px-6 py-4 bg-neutral-50 dark:bg-[#161616] border-t border-neutral-200 dark:border-neutral-800 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] disabled:opacity-60 text-white"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{loading ? 'Importing & Converting...' : 'Import & Convert'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
