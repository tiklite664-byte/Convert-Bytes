import { Download, FileText, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { QueueItem } from '../types/converter';
import { formatBytes } from '../utils/conversionLogic';

interface PreviewModalProps {
  item: QueueItem;
  onClose: () => void;
}

export function PreviewModal({ item, onClose }: PreviewModalProps) {
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const fmt = (item.outputFormat || item.toFormat).toUpperCase();
  const isImage = ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP', 'SVG', 'ICO'].includes(fmt);
  const isAudio = ['MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS', 'M4A'].includes(fmt);
  const isVideo = ['MP4', 'WEBM', 'OGV', 'MOV'].includes(fmt);
  const isPdf = fmt === 'PDF';
  const isText = ['TXT', 'MD', 'CSV', 'TSV', 'JSON', 'YAML', 'XML', 'HTML', 'HTM', 'RTF'].includes(fmt);

  useEffect(() => {
    if (!isText || !item.previewUrl) return;
    let active = true;
    fetch(item.previewUrl)
      .then((r) => r.text())
      .then((txt) => {
        if (active) setTextPreview(txt.slice(0, 32000));
      })
      .catch(() => {
        if (active) setTextPreview('Unable to load text preview.');
      });
    return () => {
      active = false;
    };
  }, [isText, item.previewUrl]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-[#1e1e1e] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 id="preview-modal-title" className="text-base font-semibold text-neutral-900 dark:text-white truncate">
              {item.outputFilename || item.filename}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              {fmt} · {formatBytes(item.outputSizeBytes || 0)} · {item.engineUsed} · {item.durationMs}ms
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {item.downloadUrl && (
              <a
                href={item.downloadUrl}
                download={item.outputFilename}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="w-9 h-9 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-auto flex-1 bg-neutral-50 dark:bg-[#141414] flex items-center justify-center">
          {isImage && item.previewUrl && (
            <img
              src={item.previewUrl}
              alt={item.outputFilename || 'Converted preview'}
              className="max-w-full max-h-[62vh] object-contain rounded border border-neutral-200 dark:border-neutral-800 bg-white"
            />
          )}

          {isAudio && item.previewUrl && (
            <div className="w-full max-w-md p-6 bg-white dark:bg-[#1e1e1e] rounded-lg border border-neutral-200 dark:border-neutral-800 text-center space-y-4">
              <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">{item.outputFilename}</p>
              <audio controls src={item.previewUrl} className="w-full" />
            </div>
          )}

          {isVideo && item.previewUrl && (
            <video
              controls
              src={item.previewUrl}
              className="max-w-full max-h-[62vh] rounded border border-neutral-200 dark:border-neutral-800 bg-black"
            />
          )}

          {isPdf && item.previewUrl && (
            <iframe
              title={item.outputFilename || 'PDF Preview'}
              src={item.previewUrl}
              className="w-full h-[64vh] rounded border border-neutral-200 dark:border-neutral-800 bg-white"
            />
          )}

          {isText && (
            <pre className="w-full h-[60vh] overflow-auto p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#1c1c1c] text-xs font-mono text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap break-words">
              {textPreview ?? 'Loading preview...'}
            </pre>
          )}

          {!isImage && !isAudio && !isVideo && !isPdf && !isText && (
            <div className="text-center space-y-3 py-8">
              <FileText className="w-10 h-10 text-neutral-400 mx-auto" />
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Inline browser preview is not supported for {fmt} files. Use Download to open locally.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
