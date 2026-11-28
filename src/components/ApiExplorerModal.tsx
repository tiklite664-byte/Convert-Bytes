import { Download, Loader2, Play, Terminal, X } from 'lucide-react';
import { useState } from 'react';
import { buildApiJobPayload } from '../utils/conversionLogic';

interface ApiExplorerModalProps {
  onClose: () => void;
  onJobCompleted: () => void;
}

export function ApiExplorerModal({ onClose, onJobCompleted }: ApiExplorerModalProps) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const [payloadText, setPayloadText] = useState(() =>
    JSON.stringify(buildApiJobPayload(`${origin}/api/samples/pdf`, 'docx'), null, 2)
  );
  const [running, setRunning] = useState(false);
  const [responseJson, setResponseJson] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadName, setDownloadName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPreset = (sampleId: string, outputFormat: string) => {
    setPayloadText(
      JSON.stringify(buildApiJobPayload(`${origin}/api/samples/${sampleId}`, outputFormat), null, 2)
    );
    setResponseJson(null);
    setDownloadUrl(null);
    setError(null);
  };

  const handleExecute = async () => {
    setError(null);
    setResponseJson(null);
    setDownloadUrl(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(payloadText);
    } catch {
      setError('Invalid JSON payload.');
      return;
    }

    setRunning(true);
    try {
      const resp = await fetch('/api/v2/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await resp.json();
      setResponseJson(JSON.stringify(data, null, 2));
      if (!resp.ok) {
        setError(data.error || `HTTP ${resp.status}`);
      } else {
        const tasks = (data?.data?.tasks || []) as Array<{
          operation?: string;
          result?: { files?: Array<{ url?: string; filename?: string }> };
        }>;
        const exportTask = tasks.find((t) => t.operation === 'export/url');
        const exportedFile = exportTask?.result?.files?.[0];
        if (exportedFile?.url) {
          setDownloadUrl(exportedFile.url);
          setDownloadName(exportedFile.filename || 'converted-output');
        }
        onJobCompleted();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-modal-title"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-[#1e1e1e] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-[#b5302d]/10 text-[#b5302d] flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </span>
            <div>
              <h3 id="api-modal-title" className="text-base font-semibold text-neutral-900 dark:text-white">
                Live API v2 Job Runner
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                POST /api/v2/jobs — executes real import, convert &amp; export tasks
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API console"
            className="w-9 h-9 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
              Presets:
            </span>
            <button
              type="button"
              onClick={() => loadPreset('pdf', 'docx')}
              className="px-2.5 py-1 text-xs font-mono rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#b5302d] text-neutral-700 dark:text-neutral-200"
            >
              PDF → DOCX
            </button>
            <button
              type="button"
              onClick={() => loadPreset('svg', 'png')}
              className="px-2.5 py-1 text-xs font-mono rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#b5302d] text-neutral-700 dark:text-neutral-200"
            >
              SVG → PNG
            </button>
            <button
              type="button"
              onClick={() => loadPreset('csv', 'xlsx')}
              className="px-2.5 py-1 text-xs font-mono rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#b5302d] text-neutral-700 dark:text-neutral-200"
            >
              CSV → XLSX
            </button>
            <button
              type="button"
              onClick={() => loadPreset('md', 'epub')}
              className="px-2.5 py-1 text-xs font-mono rounded border border-neutral-300 dark:border-neutral-700 hover:border-[#b5302d] text-neutral-700 dark:text-neutral-200"
            >
              MD → EPUB
            </button>
          </div>

          <div>
            <label htmlFor="api-payload-editor" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
              Request Body (JSON)
            </label>
            <textarea
              id="api-payload-editor"
              rows={11}
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              spellCheck={false}
              className="w-full p-3.5 font-mono text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-[#141414] text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-[#b5302d]"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 px-3 py-2 rounded-md border border-red-200 dark:border-red-900">
              {error}
            </p>
          )}

          {responseJson && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Response (201 Created)
                </span>
                {downloadUrl && (
                  <a
                    href={downloadUrl}
                    download={downloadName || undefined}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download {downloadName}</span>
                  </a>
                )}
              </div>
              <pre className="p-3.5 font-mono text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-900 text-neutral-100 overflow-x-auto max-h-56">
                {responseJson}
              </pre>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-neutral-50 dark:bg-[#161616] border-t border-neutral-200 dark:border-neutral-800 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleExecute}
            disabled={running}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] disabled:opacity-60 text-white"
          >
            {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? 'Running Job...' : 'Execute POST /api/v2/jobs'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
