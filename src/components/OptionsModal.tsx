import { RotateCcw, Scissors, Sliders, X } from 'lucide-react';
import { useState } from 'react';
import type { QueueItem } from '../types/converter';
import {
  type ConversionOptions,
  getOptionGroupForTarget,
  parseTrimTimestampSeconds,
} from '../utils/conversionLogic';

interface OptionsModalProps {
  item: QueueItem;
  onClose: () => void;
  onSave: (id: string, options: ConversionOptions) => void;
}

export function OptionsModal({ item, onClose, onSave }: OptionsModalProps) {
  const [opts, setOpts] = useState<ConversionOptions>({ ...item.options });
  const [trimError, setTrimError] = useState('');
  const group = getOptionGroupForTarget(item.fromFormat, item.toFormat);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setTrimError('');
    const nextOpts: ConversionOptions = { ...opts };

    if (group === 'video' || group === 'audio') {
      const rawStart = nextOpts.trimStart?.trim() || '';
      const rawEnd = nextOpts.trimEnd?.trim() || '';
      const parsedStart = rawStart ? parseTrimTimestampSeconds(rawStart) : undefined;
      const parsedEnd = rawEnd ? parseTrimTimestampSeconds(rawEnd) : undefined;

      if (rawStart && parsedStart === undefined) {
        setTrimError('Start time must be seconds (e.g. 5 or 12.5) or MM:SS (e.g. 01:30).');
        return;
      }
      if (rawEnd && parsedEnd === undefined) {
        setTrimError('End time must be seconds (e.g. 25) or MM:SS (e.g. 02:15).');
        return;
      }
      if (parsedEnd !== undefined && parsedEnd <= (parsedStart ?? 0)) {
        setTrimError('End time must be greater than start time.');
        return;
      }

      if (parsedStart !== undefined && parsedStart > 0) {
        nextOpts.trimStart = rawStart;
      } else {
        delete nextOpts.trimStart;
      }

      if (parsedEnd !== undefined) {
        nextOpts.trimEnd = rawEnd;
      } else {
        delete nextOpts.trimEnd;
      }
    }

    onSave(item.id, nextOpts);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="options-modal-title"
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-lg bg-white dark:bg-[#1e1e1e] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-[#b5302d]/10 text-[#b5302d] flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </span>
            <div>
              <h3 id="options-modal-title" className="text-base font-semibold text-neutral-900 dark:text-white">
                Conversion Options
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {item.filename} ({item.fromFormat} → {item.toFormat})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close options"
            className="w-9 h-9 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[68vh] overflow-y-auto text-sm">
          {group === 'image' && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="opt-width" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Max Width (px)
                  </label>
                  <input
                    id="opt-width"
                    type="number"
                    min={16}
                    max={8000}
                    placeholder="Original"
                    value={opts.width ?? ''}
                    onChange={(e) => setOpts({ ...opts, width: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="opt-height" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Max Height (px)
                  </label>
                  <input
                    id="opt-height"
                    type="number"
                    min={16}
                    max={8000}
                    placeholder="Original"
                    value={opts.height ?? ''}
                    onChange={(e) => setOpts({ ...opts, height: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="opt-quality" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Compression Quality ({opts.quality ?? 90}%)
                  </label>
                  <input
                    id="opt-quality"
                    type="range"
                    min={10}
                    max={100}
                    value={opts.quality ?? 90}
                    onChange={(e) => setOpts({ ...opts, quality: Number(e.target.value) })}
                    className="w-full accent-[#b5302d]"
                  />
                </div>
                <div>
                  <label htmlFor="opt-rotate" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Rotation
                  </label>
                  <select
                    id="opt-rotate"
                    value={opts.rotate ?? 0}
                    onChange={(e) => setOpts({ ...opts, rotate: Number(e.target.value) as 0 | 90 | 180 | 270 })}
                    className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                  >
                    <option value={0}>0° (No rotation)</option>
                    <option value={90}>90° Clockwise</option>
                    <option value={180}>180°</option>
                    <option value={270}>270° Clockwise</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer text-neutral-700 dark:text-neutral-300">
                  <input
                    type="checkbox"
                    checked={Boolean(opts.grayscale)}
                    onChange={(e) => setOpts({ ...opts, grayscale: e.target.checked })}
                    className="accent-[#b5302d] w-4 h-4"
                  />
                  <span>Convert to Grayscale</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-neutral-700 dark:text-neutral-300">
                  <input
                    type="checkbox"
                    checked={Boolean(opts.stripMetadata)}
                    onChange={(e) => setOpts({ ...opts, stripMetadata: e.target.checked })}
                    className="accent-[#b5302d] w-4 h-4"
                  />
                  <span>Strip EXIF / Metadata</span>
                </label>
              </div>
            </>
          )}

          {group === 'video' && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="opt-res" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Resolution
                  </label>
                  <select
                    id="opt-res"
                    value={opts.resolution ?? 'original'}
                    onChange={(e) => setOpts({ ...opts, resolution: e.target.value as ConversionOptions['resolution'] })}
                    className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                  >
                    <option value="original">Original</option>
                    <option value="1080p">1080p (Full HD)</option>
                    <option value="720p">720p (HD)</option>
                    <option value="480p">480p (SD)</option>
                    <option value="360p">360p (Compact)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="opt-fps" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Frame Rate (FPS)
                  </label>
                  <select
                    id="opt-fps"
                    value={opts.fps ?? ''}
                    onChange={(e) => setOpts({ ...opts, fps: e.target.value ? Number(e.target.value) : undefined })}
                    className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                  >
                    <option value="">Original FPS</option>
                    <option value="60">60 fps</option>
                    <option value="30">30 fps</option>
                    <option value="24">24 fps</option>
                    <option value="12">12 fps (Compact GIF)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="opt-vcodec" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Video Codec
                  </label>
                  <select
                    id="opt-vcodec"
                    value={opts.videoCodec ?? 'auto'}
                    onChange={(e) => setOpts({ ...opts, videoCodec: e.target.value as ConversionOptions['videoCodec'] })}
                    className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                  >
                    <option value="auto">Auto (Recommended)</option>
                    <option value="libx264">H.264 (libx264)</option>
                    <option value="libx265">H.265 / HEVC (libx265)</option>
                    <option value="libvpx-vp9">VP9 (WebM)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="opt-crf" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    CRF Quality ({opts.crf ?? 23} — lower is sharper)
                  </label>
                  <input
                    id="opt-crf"
                    type="range"
                    min={16}
                    max={34}
                    value={opts.crf ?? 23}
                    onChange={(e) => setOpts({ ...opts, crf: Number(e.target.value) })}
                    className="w-full accent-[#b5302d]"
                  />
                </div>
              </div>
            </>
          )}

          {group === 'audio' && (
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label htmlFor="opt-abitrate" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Bitrate
                </label>
                <select
                  id="opt-abitrate"
                  value={opts.audioBitrate ?? '192k'}
                  onChange={(e) => setOpts({ ...opts, audioBitrate: e.target.value as ConversionOptions['audioBitrate'] })}
                  className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                >
                  <option value="96k">96 kbps</option>
                  <option value="128k">128 kbps</option>
                  <option value="192k">192 kbps</option>
                  <option value="256k">256 kbps</option>
                  <option value="320k">320 kbps</option>
                </select>
              </div>
              <div>
                <label htmlFor="opt-sr" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Sample Rate
                </label>
                <select
                  id="opt-sr"
                  value={opts.sampleRate ?? 44100}
                  onChange={(e) => setOpts({ ...opts, sampleRate: Number(e.target.value) as 22050 | 44100 | 48000 })}
                  className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                >
                  <option value={22050}>22,050 Hz</option>
                  <option value={44100}>44,100 Hz</option>
                  <option value={48000}>48,000 Hz</option>
                </select>
              </div>
              <div>
                <label htmlFor="opt-ch" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Channels
                </label>
                <select
                  id="opt-ch"
                  value={opts.channels ?? 2}
                  onChange={(e) => setOpts({ ...opts, channels: Number(e.target.value) as 1 | 2 })}
                  className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                >
                  <option value={2}>Stereo (2)</option>
                  <option value={1}>Mono (1)</option>
                </select>
              </div>
            </div>
          )}

          {(group === 'video' || group === 'audio') && (
            <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                <Scissors className="w-3.5 h-3.5 text-[#b5302d]" />
                <span>Trim / Cut Clip (Optional)</span>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor="opt-trim-start" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Trim Start (sec or MM:SS)
                  </label>
                  <input
                    id="opt-trim-start"
                    type="text"
                    placeholder="00:00"
                    value={opts.trimStart ?? ''}
                    onChange={(e) => {
                      setTrimError('');
                      setOpts({ ...opts, trimStart: e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white font-mono text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="opt-trim-end" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                    Trim End (sec or MM:SS)
                  </label>
                  <input
                    id="opt-trim-end"
                    type="text"
                    placeholder="Full length"
                    value={opts.trimEnd ?? ''}
                    onChange={(e) => {
                      setTrimError('');
                      setOpts({ ...opts, trimEnd: e.target.value });
                    }}
                    className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white font-mono text-xs tabular-nums"
                  />
                </div>
              </div>
              {trimError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {trimError}
                </p>
              )}
            </div>
          )}

          {(group === 'document' || group === 'spreadsheet') && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="opt-pagesize" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  PDF Page Size
                </label>
                <select
                  id="opt-pagesize"
                  value={opts.pageSize ?? 'A4'}
                  onChange={(e) => setOpts({ ...opts, pageSize: e.target.value as 'A4' | 'Letter' | 'Legal' })}
                  className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="Letter">US Letter (8.5 × 11 in)</option>
                  <option value="Legal">US Legal (8.5 × 14 in)</option>
                </select>
              </div>
              <div>
                <label htmlFor="opt-dpi" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                  Render DPI (PDF Raster)
                </label>
                <select
                  id="opt-dpi"
                  value={opts.dpi ?? 150}
                  onChange={(e) => setOpts({ ...opts, dpi: Number(e.target.value) as 72 | 150 | 300 })}
                  className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                >
                  <option value={72}>72 DPI (Screen)</option>
                  <option value={150}>150 DPI (Standard)</option>
                  <option value={300}>300 DPI (Print Quality)</option>
                </select>
              </div>
            </div>
          )}

          {group === 'archive' && (
            <p className="text-neutral-600 dark:text-neutral-400">
              Archive packaging preserves original directory structure and file permissions using zlib level 6 compression.
            </p>
          )}
        </div>

        <div className="px-6 py-4 bg-neutral-50 dark:bg-[#161616] border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setTrimError('');
              setOpts({});
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] text-white transition-colors"
            >
              Apply Options
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
