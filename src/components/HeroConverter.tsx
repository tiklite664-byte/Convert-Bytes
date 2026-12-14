import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Download,
  Eye,
  FileAudio,
  FileCode2,
  FileImage,
  FilePlus,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { QueueItem } from '../types/converter';
import {
  formatBytes,
  getAllConvertibleSourceFormats,
  getCatalogSummary,
  getDefaultTargetForSource,
  getSupportedTargets,
  normalizeExtension,
} from '../utils/conversionLogic';
import { canConvertLocally } from '../utils/localConverter';

interface HeroConverterProps {
  heroTitle?: string;
  heroSubtitle?: string;
  sourceFormat: string;
  targetFormat: string;
  onChangeFormats: (from: string, to: string) => void;
  queue: QueueItem[];
  onAddFiles: (files: File[], preferredTarget?: string) => void;
  onUpdateItem: (id: string, patch: Partial<QueueItem>) => void;
  onRemoveItem: (id: string) => void;
  onConvertAll: () => void;
  onConvertSingle: (id: string) => void;
  onOpenOptions: (item: QueueItem) => void;
  onOpenPreview: (item: QueueItem) => void;
  onOpenUrlImport: () => void;
  onClearFinished: () => void;
  onDownloadAllZip: () => Promise<void> | void;
  isConvertingAny: boolean;
  autoShowcase?: boolean;
  onAutoShowcaseStep?: (from: string, to: string) => void;
  urlCaptureMode?: boolean;
  isMergePdfMode?: boolean;
  onCaptureUrl?: (url: string, toFormat: string, options: { captureDevice: 'desktop' | 'tablet' | 'mobile'; captureMode: 'viewport' | 'full-page'; captureWaitMs: number }) => Promise<void>;
  onMergePdfs?: () => Promise<void>;
  onSubmitFeedback?: (id: string, rating: number, comment: string) => Promise<void>;
  serverUploadMaxMb: number | undefined;
  onRefreshUploadLimit: () => void;
  onUploadConfirmed: (id: string) => void;
  globalBatchProgress?: number;
}

const SAMPLE_BUTTONS = [
  { id: 'txt', label: 'Sample TXT', ext: 'TXT' },
  { id: 'pdf', label: 'Sample PDF', ext: 'PDF' },
  { id: 'docx', label: 'Sample DOCX', ext: 'DOCX' },
  { id: 'png', label: 'Sample PNG', ext: 'PNG' },
  { id: 'mp4', label: 'Sample MP4', ext: 'MP4' },
  { id: 'wav', label: 'Sample WAV', ext: 'WAV' },
  { id: 'csv', label: 'Sample CSV', ext: 'CSV' },
  { id: 'pptx', label: 'Sample PPTX', ext: 'PPTX' },
  { id: 'epub', label: 'Sample EPUB', ext: 'EPUB' },
  { id: 'zip', label: 'Sample ZIP', ext: 'ZIP' },
  { id: 'svg', label: 'Sample SVG', ext: 'SVG' },
  { id: 'dxf', label: 'Sample DXF', ext: 'DXF' },
  { id: 'ttf', label: 'Sample TTF', ext: 'TTF' },
  { id: 'md', label: 'Sample MD', ext: 'MD' },
];

const PREVIEWABLE_FORMATS = new Set([
  'PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP', 'SVG', 'ICO',
  'MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS', 'M4A',
  'MP4', 'WEBM', 'OGV', 'MOV', 'PDF',
  'TXT', 'MD', 'CSV', 'TSV', 'JSON', 'YAML', 'XML', 'HTML', 'HTM', 'RTF',
]);

function FormatIcon({ ext, className }: { ext: string; className?: string }) {
  const upper = ext.toUpperCase();
  if (['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP', 'TIFF', 'ICO', 'AVIF', 'HEIC', 'SVG', 'EPS'].includes(upper)) {
    return <FileImage className={className} />;
  }
  if (['MP4', 'WEBM', 'MKV', 'AVI', 'MOV', 'FLV', 'WMV', 'OGV', 'TS'].includes(upper)) {
    return <FileVideo className={className} />;
  }
  if (['MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS', 'M4A', 'WMA', 'AIFF'].includes(upper)) {
    return <FileAudio className={className} />;
  }
  if (['CSV', 'XLSX', 'XLS', 'ODS', 'TSV', 'JSON', 'YAML', 'XML'].includes(upper)) {
    return <FileSpreadsheet className={className} />;
  }
  if (['ZIP', 'TAR', 'TGZ', 'TAR.GZ', 'GZ', 'BZ2'].includes(upper)) {
    return <Archive className={className} />;
  }
  if (['HTML', 'MD', 'TEX', 'RST', 'DXF'].includes(upper)) {
    return <FileCode2 className={className} />;
  }
  return <FileText className={className} />;
}

const HERO_CATALOG_SUMMARY = getCatalogSummary();

export function HeroConverter({
  heroTitle = 'Convert Bytes File Converter',
  heroSubtitle = `Choose a file and an output format. ${HERO_CATALOG_SUMMARY.directConversionPairsCount.toLocaleString('en-US')} listed source-to-target pairs cover ${HERO_CATALOG_SUMMARY.uniqueFormatsCount} formats across documents, images, audio, video, spreadsheets, vector graphics, CAD, and archives. Processing location depends on the format; server uploads require your approval.`,
  sourceFormat,
  targetFormat,
  onChangeFormats,
  queue,
  onAddFiles,
  onUpdateItem,
  onRemoveItem,
  onConvertAll,
  onConvertSingle,
  onOpenOptions,
  onOpenPreview,
  onOpenUrlImport,
  onClearFinished,
  onDownloadAllZip,
  isConvertingAny,
  autoShowcase = false,
  onAutoShowcaseStep,
  urlCaptureMode = false,
  isMergePdfMode = false,
  onCaptureUrl,
  onMergePdfs,
  onSubmitFeedback,
  serverUploadMaxMb,
  onRefreshUploadLimit,
  onUploadConfirmed,
  globalBatchProgress,
}: HeroConverterProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [openPicker, setOpenPicker] = useState<'from' | 'to' | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [splitMenuOpen, setSplitMenuOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);
  const [pasteMode, setPasteMode] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [pastedExt, setPastedExt] = useState('TXT');
  const [captureUrl, setCaptureUrl] = useState('');
  const [captureDevice, setCaptureDevice] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [captureMode, setCaptureMode] = useState<'viewport' | 'full-page'>('full-page');
  const [captureWaitMs, setCaptureWaitMs] = useState(0);
  const [capturingUrl, setCapturingUrl] = useState(false);
  const [captureError, setCaptureError] = useState('');
  const [mergingPdfs, setMergingPdfs] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [actionError, setActionError] = useState('');
  const [feedbackDrafts, setFeedbackDrafts] = useState<
    Record<string, { rating: number; hover: number; comment: string; editing: boolean; error?: string }>
  >({});

  const allSources = useMemo(() => getAllConvertibleSourceFormats(), []);
  const availableTargets = useMemo(() => getSupportedTargets(sourceFormat), [sourceFormat]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setOpenPicker(null);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setSplitMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filteredSources = useMemo(() => {
    const q = pickerSearch.trim().toUpperCase();
    if (!q) return allSources;
    return allSources.filter((f) => f.ext.includes(q) || f.name.toUpperCase().includes(q));
  }, [allSources, pickerSearch]);

  const filteredTargets = useMemo(() => {
    const q = pickerSearch.trim().toUpperCase();
    if (!q) return availableTargets;
    return availableTargets.filter((ext) => ext.includes(q));
  }, [availableTargets, pickerSearch]);

  useEffect(() => {
    if (!autoShowcase || openPicker !== null || queue.length > 0 || !onAutoShowcaseStep) {
      return;
    }
    const SHOWCASE_PAIRS: Array<[string, string]> = [
      ['PDF', 'JPG'],
      ['MOV', 'MP4'],
      ['MP4', 'MP3'],
      ['WEBP', 'PNG'],
      ['PNG', 'WEBP'],
      ['MP4', 'GIF'],
      ['DOCX', 'PDF'],
      ['CSV', 'XLSX'],
    ];
    let idx = Math.max(
      0,
      SHOWCASE_PAIRS.findIndex(([f, t]) => f === sourceFormat && t === targetFormat)
    );
    const timer = window.setInterval(() => {
      idx = (idx + 1) % SHOWCASE_PAIRS.length;
      const [nextFrom, nextTo] = SHOWCASE_PAIRS[idx];
      onAutoShowcaseStep(nextFrom, nextTo);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [autoShowcase, openPicker, queue.length, sourceFormat, targetFormat, onAutoShowcaseStep]);

  const handleSwapFormats = () => {
    const nextTargets = getSupportedTargets(targetFormat);
    if (nextTargets.includes(sourceFormat)) {
      onChangeFormats(targetFormat, sourceFormat);
    } else if (nextTargets.length > 0) {
      onChangeFormats(targetFormat, nextTargets[0]);
    }
  };

  const handleLoadSample = async (sampleId: string) => {
    setLoadingSampleId(sampleId);
    setSplitMenuOpen(false);
    setActionError('');
    try {
      const resp = await fetch(`/api/samples/${sampleId}`);
      if (!resp.ok) throw new Error('Failed to load sample file.');
      const blob = await resp.blob();
      const disp = resp.headers.get('Content-Disposition') || '';
      const nameMatch = disp.match(/filename="([^"]+)"/);
      const filename = nameMatch ? nameMatch[1] : `sample.${sampleId}`;
      const file = new File([blob], filename, { type: blob.type });
      const ext = normalizeExtension(filename);
      const nextTarget = ext === sourceFormat ? targetFormat : getDefaultTargetForSource(ext);
      onChangeFormats(ext, nextTarget);
      onAddFiles([file], nextTarget);
    } catch (err) {
      setActionError((err as Error).message || 'Could not load sample file. Please try again.');
    } finally {
      setLoadingSampleId(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      onAddFiles(dropped);
    }
  };

  const handleAddPastedText = () => {
    const content = pastedText.trim();
    if (!content) return;
    const extLower = pastedExt.toLowerCase();
    const mime =
      extLower === 'md'
        ? 'text/markdown'
        : extLower === 'html'
          ? 'text/html'
          : extLower === 'csv'
            ? 'text/csv'
            : extLower === 'json'
              ? 'application/json'
              : 'text/plain';
    const file = new File([content], `pasted-input.${extLower}`, { type: mime });
    const nextTargets = getSupportedTargets(pastedExt);
    const nextTo = nextTargets.includes(targetFormat) ? targetFormat : getDefaultTargetForSource(pastedExt);
    onChangeFormats(pastedExt, nextTo);
    onAddFiles([file], nextTo);
    setPastedText('');
    setPasteMode(false);
  };

  const handleUrlCaptureSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCaptureUrl) return;
    const trimmed = captureUrl.trim();
    if (!trimmed) {
      setCaptureError('Please enter a valid HTTP or HTTPS webpage URL.');
      return;
    }
    setCaptureError('');
    setCapturingUrl(true);
    try {
      await onCaptureUrl(trimmed, targetFormat, { captureDevice, captureMode, captureWaitMs });
      setCaptureUrl('');
    } catch (err) {
      setCaptureError((err as Error).message || 'Website capture failed.');
    } finally {
      setCapturingUrl(false);
    }
  };

  const handleMergeClick = async () => {
    if (!onMergePdfs) return;
    setMergingPdfs(true);
    setActionError('');
    try {
      await onMergePdfs();
    } catch (err) {
      setActionError((err as Error).message || 'PDF merge failed.');
    } finally {
      setMergingPdfs(false);
    }
  };

  const handleDownloadAllZipClick = async () => {
    setDownloadingZip(true);
    setActionError('');
    try {
      await onDownloadAllZip();
    } catch (err) {
      setActionError((err as Error).message || 'Failed to download ZIP archive.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const readyCount = queue.filter((q) => q.status === 'ready').length;
  const finishedCount = queue.filter((q) => q.status === 'finished').length;
  const pdfQueueCount = queue.filter((q) => q.fromFormat === 'PDF').length;

  const RATING_LABELS: Record<number, string> = {
    1: 'Poor',
    2: 'Fair',
    3: 'Good',
    4: 'Great',
    5: 'Excellent',
  };

  const handleSelectStar = (item: QueueItem, star: number) => {
    setFeedbackDrafts((prev) => ({
      ...prev,
      [item.id]: {
        rating: star,
        hover: 0,
        comment: prev[item.id]?.comment ?? item.feedback?.comment ?? '',
        editing: true,
        error: undefined,
      },
    }));
  };

  const handleSubmitItemFeedback = async (item: QueueItem) => {
    if (!onSubmitFeedback) return;
    const draft = feedbackDrafts[item.id];
    const rating = draft?.rating || item.feedback?.rating || 0;
    if (rating < 1 || rating > 5) return;
    const comment = draft?.comment ?? item.feedback?.comment ?? '';
    try {
      await onSubmitFeedback(item.id, rating, comment);
      setFeedbackDrafts((prev) => ({
        ...prev,
        [item.id]: {
          rating,
          hover: 0,
          comment,
          editing: false,
          error: undefined,
        },
      }));
    } catch (err) {
      setFeedbackDrafts((prev) => ({
        ...prev,
        [item.id]: {
          rating,
          hover: 0,
          comment,
          editing: true,
          error: (err as Error).message || 'Could not save feedback.',
        },
      }));
    }
  };

  return (
    <section id="converter" className="hero-radial-backdrop pt-8 sm:pt-10 pb-0 px-5 sm:px-8 relative">
      <div className="max-w-[1140px] mx-auto">
        {/* Two-Column Upper Hero matching reference design */}
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-6 lg:gap-8 pb-4 sm:pb-5">
          {/* Left Headline & Intro */}
          <div className="lg:col-span-6 text-center lg:text-left">
            <h1
              className="font-display text-[36px] sm:text-[44px] font-bold tracking-tight text-white leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              {heroTitle}
            </h1>
            <p className="mt-4 text-[15px] sm:text-[16.5px] text-[#a6a6a6] max-w-[500px] mx-auto lg:mx-0 leading-[1.6]">
              {heroSubtitle}
            </p>
          </div>

          {/* Right FROM -> TO Format Selector Cards over Animated Orbital Rings */}
          <div className="lg:col-span-6 relative flex items-center justify-center py-6 sm:py-8">
            <div className="relative flex w-full max-w-md items-center justify-center">
              <div
                className="pointer-events-none absolute inset-0 hero-concentric-rings opacity-80"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute size-[280px] sm:size-[320px] rounded-full border border-white/[0.06] animate-orbit-slow"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute size-[200px] sm:size-[230px] rounded-full border border-white/[0.08] animate-orbit-fast"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute size-40 rounded-full bg-[#b5302d]/20 blur-3xl"
                aria-hidden="true"
              />

              <div ref={pickerRef} className="relative z-30 flex items-center justify-center gap-3 sm:gap-4">
                {/* Source Format Card */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSearch('');
                      setOpenPicker((prev) => (prev === 'from' ? null : 'from'));
                    }}
                    aria-label={`Source format ${sourceFormat}`}
                    aria-expanded={openPicker === 'from'}
                    className="group/card relative flex h-[6.75rem] w-24 sm:h-[7.5rem] sm:w-28 cursor-pointer items-center justify-center rounded-[0.85rem] border border-white/10 bg-gradient-to-br from-white/[0.07] to-white/[0.02] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-md transition duration-300 ease-out hover:-translate-y-0.5 hover:border-white/20 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_12px_30px_rgba(0,0,0,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d] active:translate-y-0"
                  >
                    <div
                      key={sourceFormat}
                      className="relative flex h-full w-full flex-col items-center justify-center gap-2 px-2 animate-card-swap"
                    >
                      <FormatIcon
                        ext={sourceFormat}
                        className="w-7 h-7 text-neutral-200 transition-transform duration-300 group-hover/card:scale-110"
                      />
                      <span className="max-w-full truncate font-display text-xs sm:text-sm font-bold tracking-wider text-neutral-100">
                        {sourceFormat}
                      </span>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-neutral-400 group-hover/card:text-white absolute right-2.5 bottom-2.5 transition-colors" />
                  </button>

                  {openPicker === 'from' && (
                    <div className="absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 w-72 bg-[#232323] border border-white/15 rounded-xl shadow-2xl p-3 z-50 text-left">
                      <div className="relative mb-2.5">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          autoFocus
                          placeholder="Search source format..."
                          value={pickerSearch}
                          onChange={(e) => setPickerSearch(e.target.value)}
                          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-[#161616] border border-white/10 text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#b5302d]"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 max-h-[50vh] overflow-y-auto pr-1">
                        {filteredSources.map((fmt) => (
                          <button
                            key={fmt.ext}
                            type="button"
                            onClick={() => {
                              const targets = getSupportedTargets(fmt.ext);
                              const nextTo = targets.includes(targetFormat) ? targetFormat : targets[0] || 'ZIP';
                              onChangeFormats(fmt.ext, nextTo);
                              setOpenPicker(null);
                            }}
                            className={`px-2 py-1.5 rounded text-xs font-mono font-semibold text-center transition-colors ${
                              fmt.ext === sourceFormat
                                ? 'bg-[#b5302d] text-white'
                                : 'bg-[#1a1a1a] text-neutral-200 hover:bg-white/10'
                            }`}
                          >
                            {fmt.ext}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Center Animated Swap Connector */}
                <div className="flex flex-col items-center gap-2">
                  <div className="flex items-center">
                    <div
                      className="relative h-px w-5 sm:w-7 overflow-hidden bg-gradient-to-r from-neutral-700 to-[#b5302d]/70"
                      aria-hidden="true"
                    >
                      <div className="absolute inset-0 h-px animate-arrow-sweep bg-gradient-to-r from-transparent via-[#f08b88] to-transparent" />
                    </div>

                    <button
                      type="button"
                      onClick={handleSwapFormats}
                      aria-label="Swap source and target formats"
                      title="Swap source and target formats"
                      className="group/op relative mx-1 flex size-9 sm:size-10 cursor-pointer items-center justify-center rounded-full border border-[#b5302d]/45 bg-[#b5302d]/15 backdrop-blur-sm transition duration-300 ease-out hover:scale-110 hover:border-[#b5302d]/75 hover:bg-[#b5302d]/25 text-[#e25753] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d]"
                    >
                      <RefreshCw className="w-4 h-4 animate-spin-pulse group-hover/op:animate-none" />
                      <div
                        className="pointer-events-none absolute inset-0 animate-ping rounded-full ring-1 ring-[#e05b57]/25"
                        aria-hidden="true"
                      />
                    </button>

                    <div
                      className="relative h-px w-5 sm:w-7 overflow-hidden bg-gradient-to-r from-[#b5302d]/70 to-neutral-700"
                      aria-hidden="true"
                    >
                      <div className="absolute inset-0 h-px animate-arrow-sweep bg-gradient-to-r from-transparent via-[#f08b88] to-transparent" />
                    </div>
                  </div>
                  <span className="text-[10px] font-medium uppercase tracking-[0.28em] text-neutral-400 pl-[0.28em]">
                    TO
                  </span>
                </div>

                {/* Target Format Card */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSearch('');
                      setOpenPicker((prev) => (prev === 'to' ? null : 'to'));
                    }}
                    aria-label={`Target format ${targetFormat}`}
                    aria-expanded={openPicker === 'to'}
                    className="group/card relative flex h-[6.75rem] w-24 sm:h-[7.5rem] sm:w-28 cursor-pointer items-center justify-center rounded-[0.85rem] border border-[#b5302d]/40 bg-gradient-to-br from-white/[0.07] to-white/[0.02] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_8px_32px_rgba(190,50,50,0.18)] backdrop-blur-md transition duration-300 ease-out animate-output-pulse hover:-translate-y-0.5 hover:border-[#b5302d]/65 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_38px_rgba(220,80,80,0.32)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d] active:translate-y-0"
                  >
                    <div
                      key={targetFormat}
                      className="relative flex h-full w-full flex-col items-center justify-center gap-2 px-2 animate-card-swap"
                    >
                      <FormatIcon
                        ext={targetFormat}
                        className="w-7 h-7 text-[#e0706c] transition-transform duration-300 group-hover/card:scale-110"
                      />
                      <span className="max-w-full truncate font-display text-xs sm:text-sm font-bold tracking-wider text-neutral-100">
                        {targetFormat}
                      </span>
                    </div>
                    <ChevronDown className="w-3.5 h-3.5 text-neutral-400 group-hover/card:text-white absolute right-2.5 bottom-2.5 transition-colors" />
                  </button>

                  {openPicker === 'to' && (
                    <div className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 w-72 bg-[#232323] border border-white/15 rounded-xl shadow-2xl p-3 z-50 text-left">
                      <div className="relative mb-2.5">
                        <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          autoFocus
                          placeholder={`Convert ${sourceFormat} to...`}
                          value={pickerSearch}
                          onChange={(e) => setPickerSearch(e.target.value)}
                          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-[#161616] border border-white/10 text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#b5302d]"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 max-h-[50vh] overflow-y-auto pr-1">
                        {filteredTargets.map((ext) => (
                          <button
                            key={ext}
                            type="button"
                            onClick={() => {
                              onChangeFormats(sourceFormat, ext);
                              setOpenPicker(null);
                            }}
                            className={`px-2 py-1.5 rounded text-xs font-mono font-semibold text-center transition-colors ${
                              ext === targetFormat
                                ? 'bg-[#b5302d] text-white'
                                : 'bg-[#1a1a1a] text-neutral-200 hover:bg-white/10'
                            }`}
                          >
                            {ext}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">
          Supported files convert on your device, subject to browser and device limits.
          {serverUploadMaxMb === undefined ? ' Server uploads are unavailable until the upload limit can be checked.' :
            ` Server conversion requires approval before upload and accepts up to ${serverUploadMaxMb} MB.`}
          {serverUploadMaxMb === undefined && (
            <button type="button" onClick={onRefreshUploadLimit} className="ml-2 underline">
              Refresh upload limit
            </button>
          )}
        </p>

        {/* Full-Width Dropzone / Active Queue Card */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-4 mb-3 relative z-20 w-full bg-white dark:bg-[#191919] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.25)] border ${
            isDragging
              ? 'border-[#b5302d] ring-4 ring-[#b5302d]/20'
              : 'border-neutral-200/80 dark:border-white/[0.08]'
          }`}
        >
          {actionError && (
            <div
              role="alert"
              className="mx-5 mt-4 px-3.5 py-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{actionError}</span>
              </span>
              <button
                type="button"
                onClick={() => setActionError('')}
                aria-label="Dismiss error"
                className="shrink-0 p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/40"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {queue.length === 0 ? (
            urlCaptureMode ? (
              <div className="px-6 py-10 sm:py-11 flex flex-col items-center text-center">
                <Globe className="w-10 h-10 text-[#b5302d] mb-3.5" strokeWidth={2} />
                <h2 className="font-display text-[21px] sm:text-[24px] font-bold text-neutral-900 dark:text-white tracking-tight">
                  Enter Website URL to Capture
                </h2>
                <p className="mt-1 text-[14px] text-neutral-500 dark:text-neutral-400">
                  Capture any public webpage straight to {targetFormat} or upload an HTML file below.
                </p>

                <form
                  onSubmit={handleUrlCaptureSubmit}
                  className="mt-6 w-full max-w-[760px] flex flex-col items-stretch gap-2.5"
                >
                  <input
                    id="website-capture-url"
                    type="url"
                    required
                    aria-label="Website URL to capture"
                    placeholder="https://example.com"
                    value={captureUrl}
                    onChange={(e) => setCaptureUrl(e.target.value)}
                    className="flex-1 px-4 py-2.5 text-sm rounded-md border border-neutral-300 dark:border-white/15 bg-neutral-50 dark:bg-[#141414] text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#b5302d]"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="flex flex-col gap-1 text-left text-xs text-neutral-500 dark:text-neutral-400">
                      Output format
                      <select aria-label="Capture output format" value={targetFormat} onChange={(e) => onChangeFormats('HTML', e.target.value)} className="px-3.5 py-2.5 text-xs font-mono font-semibold rounded-md border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white">
                        {['PDF', 'PNG', 'JPG', 'WEBP'].map((fmt) => <option key={fmt} value={fmt}>{fmt}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-left text-xs text-neutral-500 dark:text-neutral-400">
                      Device viewport
                      <select aria-label="Capture device viewport" value={captureDevice} onChange={(e) => setCaptureDevice(e.target.value as typeof captureDevice)} className="px-3.5 py-2.5 text-xs font-semibold rounded-md border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white">
                        <option value="desktop">Desktop · 1365 px</option><option value="tablet">Tablet · 768 px</option><option value="mobile">Mobile · 390 px</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 text-left text-xs text-neutral-500 dark:text-neutral-400">
                      Capture area
                      <select aria-label="Capture area" value={captureMode} onChange={(e) => setCaptureMode(e.target.value as typeof captureMode)} className="px-3.5 py-2.5 text-xs font-semibold rounded-md border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white">
                        <option value="full-page">Full page (max 14,000 px)</option><option value="viewport">Visible viewport</option>
                      </select>
                    </label>
                  </div>
                  <label className="flex items-center gap-2 self-start text-xs text-neutral-500 dark:text-neutral-400">
                    Wait after page load
                    <select aria-label="Extra wait after page load" value={captureWaitMs} onChange={(e) => setCaptureWaitMs(Number(e.target.value))} className="px-2.5 py-2 text-xs rounded-md border border-neutral-300 dark:border-white/15 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white">
                      <option value={0}>None</option><option value={1000}>1 second</option><option value={2000}>2 seconds</option><option value={3000}>3 seconds</option>
                    </select>
                  </label>
                  <button
                    type="submit"
                    disabled={capturingUrl}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] disabled:opacity-60 text-white transition-colors whitespace-nowrap"
                  >
                    {capturingUrl ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Capturing...</span>
                      </>
                    ) : (
                      <span>Capture Website</span>
                    )}
                  </button>
                </form>

                <p className="mt-2 max-w-[760px] text-left text-xs text-neutral-500 dark:text-neutral-400">
                  Captures public pages only. Full-page image captures are limited to 14,000 px; pages requiring sign-in may not render.
                </p>

                {captureError && (
                  <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">
                    {captureError}
                  </p>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                  <label
                    htmlFor="file-upload"
                    className="relative overflow-hidden cursor-pointer inline-flex items-center gap-1.5 font-medium text-[#e05b57] hover:underline"
                  >
                    <input
                      ref={fileInputRef}
                      id="file-upload"
                      data-testid="file-upload-input"
                      type="file"
                      multiple
                      className="absolute inset-0 z-10 w-full h-full opacity-[0.01] text-[0px] text-transparent file:text-transparent file:bg-transparent file:border-0 cursor-pointer"
                      aria-label="Select File"
                      onChange={(e) => {
                        const selected = Array.from(e.target.files || []);
                        if (selected.length > 0) {
                          onAddFiles(selected, targetFormat);
                        }
                        e.target.value = '';
                      }}
                    />
                    <FilePlus className="w-3.5 h-3.5 pointer-events-none" />
                    <span className="pointer-events-none">Or upload an HTML / document file</span>
                  </label>
                </div>
              </div>
            ) : (
            <div className="px-6 py-11 sm:py-12 flex flex-col items-center text-center">
              <CloudUpload className="w-10 h-10 text-[#b5302d] mb-3.5" strokeWidth={2} />
              <h2 className="font-display text-[21px] sm:text-[24px] font-bold text-neutral-900 dark:text-white tracking-tight">
                Select your file to convert
              </h2>
              <p className="mt-1 text-[14px] text-neutral-500 dark:text-neutral-400">
                or drop your file here.
              </p>

              {/* Split Primary CTA Button */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <div ref={menuRef} className="relative inline-flex items-stretch rounded-md shadow-sm">
                  <label
                    htmlFor="file-upload"
                    className="relative overflow-hidden cursor-pointer inline-flex items-center gap-2.5 bg-[#b5302d] hover:bg-[#9c2724] text-white font-semibold text-[14px] px-5 py-2.5 rounded-l-md transition-colors focus-within:ring-2 focus-within:ring-[#b5302d]"
                  >
                    <input
                      ref={fileInputRef}
                      id="file-upload"
                      data-testid="file-upload-input"
                      type="file"
                      multiple
                      className="absolute inset-0 z-10 w-full h-full opacity-[0.01] text-[0px] text-transparent file:text-transparent file:bg-transparent file:border-0 cursor-pointer"
                      aria-label="Select File"
                      onChange={(e) => {
                        const selected = Array.from(e.target.files || []);
                        if (selected.length > 0) {
                          onAddFiles(selected);
                        }
                        e.target.value = '';
                      }}
                    />
                    <FilePlus className="w-4 h-4 pointer-events-none" />
                    <span className="whitespace-nowrap pointer-events-none">Select File</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setSplitMenuOpen((prev) => !prev)}
                    aria-label="More file input sources"
                    aria-expanded={splitMenuOpen}
                    className="inline-flex items-center justify-center bg-[#a32926] hover:bg-[#8d2220] text-white px-2.5 rounded-r-md border-l border-white/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d]"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>

                  {splitMenuOpen && (
                    <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-64 bg-white dark:bg-[#222222] border border-neutral-200 dark:border-white/10 rounded-lg shadow-2xl py-1.5 z-40 text-left text-sm max-h-80 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setSplitMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="w-full px-4 py-2 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center gap-2.5"
                      >
                        <FilePlus className="w-4 h-4 text-[#b5302d]" />
                        <span>From my Computer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSplitMenuOpen(false);
                          onOpenUrlImport();
                        }}
                        className="w-full px-4 py-2 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center gap-2.5"
                      >
                        <Globe className="w-4 h-4 text-[#b5302d]" />
                        <span>By URL</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSplitMenuOpen(false);
                          setPastedExt(['TXT', 'MD', 'HTML', 'CSV', 'JSON', 'YAML', 'XML'].includes(sourceFormat) ? sourceFormat : 'TXT');
                          setPasteMode(true);
                        }}
                        className="w-full px-4 py-2 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 flex items-center gap-2.5"
                      >
                        <FileText className="w-4 h-4 text-[#b5302d]" />
                        <span>Paste Text / Data</span>
                      </button>
                      <div className="my-1 border-t border-neutral-200 dark:border-white/10" />
                      <div className="px-4 py-1 text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
                        Try a real sample file
                      </div>
                      <div className="px-3 py-1.5 grid grid-cols-3 gap-1.5">
                        {SAMPLE_BUTTONS.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handleLoadSample(s.id)}
                            disabled={loadingSampleId === s.id}
                            className="px-2 py-1 rounded text-xs font-mono font-semibold bg-neutral-100 dark:bg-[#161616] text-neutral-800 dark:text-neutral-200 hover:bg-[#b5302d] hover:text-white transition-colors"
                          >
                            {loadingSampleId === s.id ? '...' : s.ext}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {pasteMode && (
                <div className="mt-5 w-full max-w-[560px] text-left p-4 rounded-lg border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-[#141414] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="paste-text-area" className="text-xs font-semibold text-neutral-700 dark:text-neutral-200">
                      Paste text or code to convert
                    </label>
                    <select
                      aria-label="Pasted content format"
                      value={pastedExt}
                      onChange={(e) => setPastedExt(e.target.value)}
                      className="px-2 py-1 text-xs font-mono font-semibold rounded border border-neutral-300 dark:border-white/10 bg-white dark:bg-[#222222] text-neutral-900 dark:text-white"
                    >
                      {['TXT', 'MD', 'HTML', 'CSV', 'JSON', 'YAML', 'XML'].map((ext) => (
                        <option key={ext} value={ext}>
                          {ext}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    id="paste-text-area"
                    rows={3}
                    placeholder="Type or paste plain text, Markdown, HTML, CSV, or JSON..."
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-md border border-neutral-300 dark:border-white/10 bg-white dark:bg-[#222222] text-neutral-900 dark:text-white focus:outline-none focus:border-[#b5302d]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPasteMode(false)}
                      className="px-3 py-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddPastedText}
                      disabled={!pastedText.trim()}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded bg-[#b5302d] hover:bg-[#9c2724] disabled:opacity-50 text-white"
                    >
                      Add to Queue
                    </button>
                  </div>
                </div>
              )}
            </div>
            )
          ) : (
            <div className="text-left">
              {/* Queue Header */}
              <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-neutral-50/70 dark:bg-[#1e1e1e] rounded-t-lg">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                    Conversion Queue
                  </span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {queue.length} {queue.length === 1 ? 'file' : 'files'}
                  </span>

                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="queue-file-upload"
                    className="relative overflow-hidden cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-neutral-300 dark:border-white/10 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10"
                  >
                    <input
                      ref={fileInputRef}
                      id="queue-file-upload"
                      data-testid="queue-file-upload-input"
                      type="file"
                      multiple
                      className="absolute inset-0 z-10 w-full h-full opacity-[0.01] text-[0px] text-transparent file:text-transparent file:bg-transparent file:border-0 cursor-pointer"
                      aria-label="Add Files"
                      onChange={(e) => {
                        const selected = Array.from(e.target.files || []);
                        if (selected.length > 0) {
                          onAddFiles(selected);
                        }
                        e.target.value = '';
                      }}
                    />
                    <FilePlus className="w-3.5 h-3.5 text-[#b5302d] pointer-events-none" />
                    <span className="pointer-events-none">Add Files</span>
                  </label>
                  <button
                    type="button"
                    onClick={onOpenUrlImport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-neutral-300 dark:border-white/10 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#b5302d]" />
                    <span>By URL</span>
                  </button>
                </div>
              </div>

              {/* Sticky Global Conversion Progress Bar */}
              {isConvertingAny && (
                <div
                  className="sticky top-0 z-20 px-5 py-3.5 bg-neutral-900/95 dark:bg-[#191919]/95 backdrop-blur-md border-b border-neutral-200 dark:border-white/[0.08] flex flex-col gap-2 shadow-md transition-all"
                  data-testid="global-progress-bar"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#b5302d] animate-pulse" />
                      <span>Global Conversion Progress</span>
                    </span>
                    <span className="font-mono font-bold text-white tabular-nums text-sm">
                      {globalBatchProgress ?? 0}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#b5302d] transition-all duration-300 ease-out rounded-full shadow-[0_0_12px_rgba(181,48,45,0.5)]"
                      style={{ width: `${globalBatchProgress ?? 0}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Queue Rows */}
              <div className="divide-y divide-neutral-200 dark:divide-white/[0.06] overflow-y-auto">
                {queue.map((item) => {
                  const targets = getSupportedTargets(item.fromFormat);
                  const hasCustomOpts = Object.keys(item.options).length > 0;
                  const isLocalEligible =
                    canConvertLocally(item.fromFormat, item.toFormat, item.options);

                  return (
                    <div
                      key={item.id}
                      data-testid="queue-row"
                      className="px-5 py-3.5 bg-white dark:bg-[#191919] hover:bg-neutral-50 dark:hover:bg-[#212121]"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="w-9 h-9 rounded-md bg-neutral-100 dark:bg-[#242424] text-neutral-700 dark:text-neutral-200 flex items-center justify-center shrink-0">
                            <FormatIcon ext={item.fromFormat} className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-neutral-900 dark:text-white truncate">
                              {item.filename}
                            </p>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                              {item.fromFormat} · {formatBytes(item.sizeBytes)}
                              {item.status === 'finished' && item.outputSizeBytes
                                ? ` → ${item.outputFormat} (${formatBytes(item.outputSizeBytes)})`
                                : ''}
                            </p>
                            {(item.processedLocally || (item.status === 'ready' && isLocalEligible)) && (
                              <p
                                data-testid="local-privacy-indicator"
                                className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-emerald-700 dark:text-emerald-400"
                              >
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {item.processedLocally
                                    ? 'Processed on your device'
                                    : 'Browser conversion available'}
                                </span>
                              </p>
                            )}
                            {item.status === 'error' && item.error && (
                              <p className="text-xs text-red-600 dark:text-red-400 mt-1 flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{item.error}</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-neutral-500 dark:text-neutral-400">to</span>
                            <select
                              aria-label={`Target format for ${item.filename}`}
                              disabled={item.status === 'converting' || item.status === 'finished'}
                              value={item.toFormat}
                              onChange={(e) =>
                                onUpdateItem(item.id, { toFormat: e.target.value, status: 'ready', error: undefined })
                              }
                              className="px-2.5 py-1.5 text-xs font-mono font-semibold rounded border border-neutral-300 dark:border-white/10 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white disabled:opacity-60"
                            >
                              {(targets.length > 0 ? targets : [item.toFormat]).map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenOptions(item)}
                            disabled={item.status === 'converting' || item.status === 'finished'}
                            aria-label={`Conversion options for ${item.filename}`}
                            title="Conversion options"
                            className={`w-8 h-8 rounded border inline-flex items-center justify-center transition-colors disabled:opacity-40 ${
                              hasCustomOpts
                                ? 'border-[#b5302d] text-[#b5302d] bg-[#b5302d]/10'
                                : 'border-neutral-300 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10'
                            }`}
                          >
                            <Wrench className="w-3.5 h-3.5" />
                          </button>

                          {item.status === 'ready' && (
                            <button
                              type="button"
                              onClick={() => onConvertSingle(item.id)}
                              className="px-3 py-1.5 text-xs font-semibold rounded bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:opacity-90"
                            >
                              Convert
                            </button>
                          )}

                          {item.status === 'converting' && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#e05b57] bg-[#b5302d]/10 rounded">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Converting</span>
                            </span>
                          )}

                          {item.status === 'finished' && (
                            <>
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Finished</span>
                              </span>
                              {item.previewUrl &&
                                PREVIEWABLE_FORMATS.has((item.outputFormat || item.toFormat).toUpperCase()) && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenPreview(item)}
                                    aria-label={`Preview ${item.outputFilename}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-neutral-300 dark:border-white/10 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Preview</span>
                                  </button>
                                )}
                              {item.downloadUrl && (
                                <a
                                  href={item.downloadUrl}
                                  download={item.outputFilename}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download</span>
                                </a>
                              )}
                            </>
                          )}

                          {item.status === 'error' && (
                            <button
                              type="button"
                              onClick={() => onConvertSingle(item.id)}
                              className="px-3 py-1.5 text-xs font-semibold rounded bg-[#b5302d] text-white hover:bg-[#9c2724]"
                            >
                              Retry
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.id)}
                            aria-label={`Remove ${item.filename}`}
                            title={item.jobId ? 'Delete from server and queue' : 'Remove from queue'}
                            className="w-8 h-8 rounded inline-flex items-center justify-center text-neutral-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            {item.jobId ? <Trash2 className="w-3.5 h-3.5" /> : <X className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      {item.status === 'awaiting-consent' && (
                        <div className="mt-3 space-y-2 text-sm">
                          <p role="status">
                            {serverUploadMaxMb === undefined
                              ? 'Server uploads are unavailable until the upload limit can be checked.'
                              : item.file.size > serverUploadMaxMb * 1024 * 1024
                              ? `This file could not be converted locally and exceeds the ${serverUploadMaxMb} MB server upload limit.`
                              : 'This file could not be converted locally. Upload it to the server to continue. Temporary files are removed after delivery.'}
                          </p>
                          <div className="flex flex-wrap gap-3">
                            <button type="button" onClick={() => onUploadConfirmed(item.id)}
                              disabled={serverUploadMaxMb === undefined || item.file.size > serverUploadMaxMb * 1024 * 1024}
                              className="rounded bg-[#b5302d] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                              Upload file and convert on server
                            </button>
                            <button type="button"
                              onClick={() => onUpdateItem(item.id, { status: 'ready', error: undefined })}
                              className="px-2 py-1.5 text-xs font-semibold underline">
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {item.status === 'finished' && onSubmitFeedback && (
                        <div
                          data-testid="conversion-feedback"
                          className="mt-3 pt-2.5 border-t border-neutral-200/80 dark:border-white/[0.06]"
                        >
                          {(() => {
                            const draft = feedbackDrafts[item.id];
                            const submitted = Boolean(item.feedback?.submitted);
                            const isEditing = draft?.editing ?? !submitted;
                            const activeRating = draft?.rating || item.feedback?.rating || 0;
                            const displayRating = draft?.hover || activeRating;
                            const isSubmitting = Boolean(item.feedback?.submitting);
                            const commentValue = draft?.comment ?? item.feedback?.comment ?? '';
                            const feedbackError = draft?.error || item.feedback?.error;

                            if (submitted && !isEditing) {
                              return (
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="flex flex-wrap items-center gap-2 text-neutral-600 dark:text-neutral-300 min-w-0">
                                    <div className="inline-flex items-center gap-0.5" aria-label={`Rated ${item.feedback?.rating} out of 5 stars`}>
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <Star
                                          key={star}
                                          className={`w-3.5 h-3.5 ${
                                            star <= (item.feedback?.rating || 0)
                                              ? 'text-amber-400 fill-amber-400'
                                              : 'text-neutral-300 dark:text-neutral-700'
                                          }`}
                                        />
                                      ))}
                                    </div>
                                    <span className="font-medium text-emerald-700 dark:text-emerald-400">
                                      Thanks for rating ({item.feedback?.rating}/5)
                                    </span>
                                    {item.feedback?.comment && (
                                      <span className="text-neutral-500 dark:text-neutral-400 truncate max-w-[380px]">
                                        — &ldquo;{item.feedback.comment}&rdquo;
                                      </span>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFeedbackDrafts((prev) => ({
                                        ...prev,
                                        [item.id]: {
                                          rating: item.feedback?.rating || 5,
                                          hover: 0,
                                          comment: item.feedback?.comment || '',
                                          editing: true,
                                        },
                                      }))
                                    }
                                    className="text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white underline"
                                  >
                                    Edit feedback
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <div className="space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                                      Rate conversion quality:
                                    </span>
                                    <div
                                      role="radiogroup"
                                      aria-label={`Rate conversion quality for ${item.outputFilename || item.filename}`}
                                      className="inline-flex items-center gap-1"
                                    >
                                      {[1, 2, 3, 4, 5].map((star) => {
                                        const filled = star <= displayRating;
                                        return (
                                          <button
                                            key={star}
                                            type="button"
                                            data-testid={`feedback-star-${star}`}
                                            aria-label={`Rate ${star} out of 5 stars`}
                                            aria-pressed={activeRating === star}
                                            disabled={isSubmitting}
                                            onMouseEnter={() =>
                                              setFeedbackDrafts((prev) => ({
                                                ...prev,
                                                [item.id]: {
                                                  rating: prev[item.id]?.rating ?? item.feedback?.rating ?? 0,
                                                  hover: star,
                                                  comment: prev[item.id]?.comment ?? item.feedback?.comment ?? '',
                                                  editing: true,
                                                  error: prev[item.id]?.error,
                                                },
                                              }))
                                            }
                                            onMouseLeave={() =>
                                              setFeedbackDrafts((prev) => ({
                                                ...prev,
                                                [item.id]: {
                                                  rating: prev[item.id]?.rating ?? item.feedback?.rating ?? 0,
                                                  hover: 0,
                                                  comment: prev[item.id]?.comment ?? item.feedback?.comment ?? '',
                                                  editing: true,
                                                  error: prev[item.id]?.error,
                                                },
                                              }))
                                            }
                                            onClick={() => handleSelectStar(item, star)}
                                            className="p-0.5 rounded hover:scale-110 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d] disabled:opacity-50"
                                          >
                                            <Star
                                              className={`w-4 h-4 transition-colors ${
                                                filled
                                                  ? 'text-amber-400 fill-amber-400'
                                                  : 'text-neutral-300 dark:text-neutral-600 hover:text-amber-300'
                                              }`}
                                            />
                                          </button>
                                        );
                                      })}
                                    </div>
                                    {displayRating > 0 && (
                                      <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums">
                                        {displayRating}/5 · {RATING_LABELS[displayRating]}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {activeRating > 0 && (
                                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                    <input
                                      type="text"
                                      maxLength={500}
                                      disabled={isSubmitting}
                                      aria-label="Optional feedback comment"
                                      placeholder="Optional comment on layout, speed, or output quality..."
                                      value={commentValue}
                                      onChange={(e) =>
                                        setFeedbackDrafts((prev) => ({
                                          ...prev,
                                          [item.id]: {
                                            rating: activeRating,
                                            hover: 0,
                                            comment: e.target.value,
                                            editing: true,
                                            error: undefined,
                                          },
                                        }))
                                      }
                                      className="flex-1 px-3 py-1.5 text-xs rounded-md border border-neutral-300 dark:border-white/10 bg-neutral-50 dark:bg-[#141414] text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#b5302d]"
                                    />
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        disabled={isSubmitting}
                                        onClick={() => {
                                          void handleSubmitItemFeedback(item);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] disabled:opacity-60 text-white transition-colors"
                                      >
                                        {isSubmitting && <Loader2 className="w-3 h-3 animate-spin" />}
                                        <span>{isSubmitting ? 'Saving...' : 'Submit Feedback'}</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isSubmitting}
                                        onClick={() =>
                                          setFeedbackDrafts((prev) => {
                                            if (submitted) {
                                              return {
                                                ...prev,
                                                [item.id]: {
                                                  rating: item.feedback?.rating || 5,
                                                  hover: 0,
                                                  comment: item.feedback?.comment || '',
                                                  editing: false,
                                                },
                                              };
                                            }
                                            const copy = { ...prev };
                                            delete copy[item.id];
                                            return copy;
                                          })
                                        }
                                        className="px-2.5 py-1.5 text-xs font-medium text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {feedbackError && (
                                  <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                                    {feedbackError}
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Queue Footer */}
              <div className="px-5 py-3.5 bg-neutral-50 dark:bg-[#1e1e1e] border-t border-neutral-200 dark:border-white/[0.08] rounded-b-lg flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                  <span>
                    {queue.length > 0 && queue.every((q) => q.processedLocally)
                      ? 'Processed on your device'
                      : 'Server uploads require approval'}
                  </span>
                  {finishedCount > 0 && (
                    <>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={onClearFinished}
                        className="text-neutral-700 dark:text-neutral-300 hover:underline font-medium"
                      >
                        Clear finished
                      </button>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  {isMergePdfMode && pdfQueueCount >= 2 && onMergePdfs && (
                    <button
                      type="button"
                      onClick={handleMergeClick}
                      disabled={mergingPdfs || serverUploadMaxMb === undefined}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 disabled:opacity-60"
                    >
                      {mergingPdfs && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{mergingPdfs ? 'Merging PDFs...' : `Merge ${pdfQueueCount} PDFs`}</span>
                    </button>
                  )}
                  {finishedCount >= 2 && (
                    <button
                      type="button"
                      onClick={handleDownloadAllZipClick}
                      disabled={downloadingZip}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md border border-neutral-300 dark:border-white/10 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 disabled:opacity-60"
                    >
                      {downloadingZip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
                      <span>{downloadingZip ? 'Archiving...' : 'Download All (ZIP)'}</span>
                    </button>
                  )}
                  {readyCount > 0 && (
                    <button
                      type="button"
                      onClick={onConvertAll}
                      disabled={isConvertingAny}
                      className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] disabled:opacity-60 text-white transition-colors"
                    >
                      {isConvertingAny ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Converting...</span>
                        </>
                      ) : (
                        <span>{readyCount > 1 ? `Convert All (${readyCount})` : 'Convert File'}</span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
