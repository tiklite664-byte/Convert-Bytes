import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  FileCheck2,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trash2,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import type { ActiveModalType, StatsData } from '../types/converter';
import { formatBytes, formatNumberWithCommas } from '../utils/conversionLogic';
import type { SeoFaqItem, SeoHowToStep } from '../utils/seo';

interface SectionModalProps {
  onOpenModal: (modal: ActiveModalType) => void;
  onNavigate?: (path: string) => void;
}

const API_SNIPPET = `{
  "tasks": {
    "import-1": {
      "operation": "import/url",
      "url": "https://example.com/file.pdf"
    },
    "convert-1": {
      "operation": "convert",
      "input": "import-1",
      "output_format": "docx"
    },
    "export-1": {
      "operation": "export/url",
      "input": "convert-1"
    }
  }
}`;

export function SecuritySection({ onOpenModal, onNavigate }: SectionModalProps) {
  const handleRoute = (e: React.MouseEvent<HTMLAnchorElement>, path: string, modal: ActiveModalType) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (onNavigate) onNavigate(path);
    else onOpenModal(modal);
  };

  return (
    <section id="security" className="min-w-0">
      <div className="flex items-center gap-2.5">
        <ShieldCheck className="w-5 h-5 text-[#b5302d] shrink-0" />
        <h2 className="font-display text-[21px] sm:text-[23px] font-bold text-neutral-900 dark:text-white tracking-tight">
          Data Security
        </h2>
      </div>
      <p className="mt-2.5 text-[14px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
        Supported formats are processed in your browser when a local engine is available. If server
        processing is needed, the site asks before uploading. Server jobs use temporary files that
        are cleaned up after delivery; API download links follow their configured expiry period.
      </p>

      <div className="mt-6 space-y-4">
        <div className="flex items-start gap-3.5">
          <span className="w-8 h-8 rounded bg-[#f4e6e6] dark:bg-[#2a1c1c] text-[#e05b57] inline-flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </span>
          <p className="text-[13.5px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
            <strong className="font-semibold text-neutral-900 dark:text-white">
              Per-job temporary workspace:
            </strong>{' '}
            server jobs use a temporary directory; remote imports and archive extraction apply
            request and path checks
          </p>
        </div>

        <div className="flex items-start gap-3.5">
          <span className="w-8 h-8 rounded bg-[#f4e6e6] dark:bg-[#2a1c1c] text-[#e05b57] inline-flex items-center justify-center shrink-0">
            <Trash2 className="w-4 h-4" />
          </span>
          <p className="text-[13.5px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
            <strong className="font-semibold text-neutral-900 dark:text-white">
              Temporary file cleanup:
            </strong>{' '}
            website server-job files are cleaned up after delivery. API download links expire on
            their configured schedule (15 minutes by default).
          </p>
        </div>

        <div className="flex items-start gap-3.5">
          <span className="w-8 h-8 rounded bg-[#f4e6e6] dark:bg-[#2a1c1c] text-[#e05b57] inline-flex items-center justify-center shrink-0">
            <UserX className="w-4 h-4" />
          </span>
          <p className="text-[13.5px] text-neutral-700 dark:text-neutral-300 leading-relaxed">
            <strong className="font-semibold text-neutral-900 dark:text-white">
              Business model:
            </strong>{' '}
            Convert Bytes does not sell customer file data nor mine any data from it
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13.5px] font-medium">
        <a
          href="/security"
          onClick={(e) => handleRoute(e, '/security', 'security')}
          className="inline-flex items-center gap-1.5 text-[#e05b57] hover:underline"
        >
          <span>Read the security overview</span>
          <ArrowRight className="w-4 h-4" />
        </a>
        <a
          href="/privacy"
          onClick={(e) => handleRoute(e, '/privacy', 'privacy')}
          className="text-neutral-500 dark:text-neutral-400 hover:text-[#e05b57] hover:underline"
        >
          Privacy Policy
        </a>
        <a
          href="/status"
          onClick={(e) => handleRoute(e, '/status', 'status')}
          className="text-neutral-500 dark:text-neutral-400 hover:text-[#e05b57] hover:underline"
        >
          Engine Status
        </a>
      </div>
    </section>
  );
}

export function ApiSection({ onOpenModal, onNavigate }: SectionModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(API_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section id="api" className="min-w-0">
      <div className="flex items-center gap-2.5">
        <Terminal className="w-5 h-5 text-[#b5302d] shrink-0" />
        <h2 className="font-display text-[21px] sm:text-[23px] font-bold text-neutral-900 dark:text-white tracking-tight">
          API &amp; Integrations
        </h2>
      </div>
      <p className="mt-2.5 text-[14px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
        Build jobs from import, convert and export tasks, then connect them to your own storage and
        application logic. File-size limits depend on the processing route and deployment; direct
        uploads are limited by the server request-size setting.{' '}
        <a
          href="/apis/file-conversion"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            if (onNavigate) onNavigate('/apis/file-conversion');
            else onOpenModal('api');
          }}
          className="inline-flex items-center gap-1 font-medium text-[#e05b57] hover:underline"
        >
          <span>Explore the API</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </p>

      <div className="mt-6 rounded-lg border border-neutral-200 dark:border-white/[0.08] bg-white dark:bg-[#191919] overflow-hidden">
        <div className="px-4 py-2.5 bg-neutral-50 dark:bg-[#222222] border-b border-neutral-200 dark:border-white/[0.06] flex items-center justify-between gap-2">
          <span className="font-mono text-[10.5px] font-semibold tracking-wider text-neutral-500 dark:text-neutral-400 uppercase">
            POST /V2/JOBS
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenModal('api')}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-neutral-200 dark:border-white/10 text-[#e05b57] hover:bg-[#b5302d] hover:text-white transition-colors"
            >
              <Play className="w-3 h-3" />
              <span>Try Live</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy API request JSON"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-white/10 transition-colors"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>

        <pre className="p-4 sm:p-5 text-[12px] leading-[1.6] font-mono overflow-x-auto text-neutral-800 dark:text-neutral-300">
          <code>
            <span className="text-neutral-400">{'{\n  '}</span>
            <span className="text-[#2563eb] dark:text-[#7aa2f7]">&quot;tasks&quot;</span>
            <span className="text-neutral-400">{': {\n    '}</span>
            <span className="text-[#2563eb] dark:text-[#7aa2f7]">&quot;import-1&quot;</span>
            <span className="text-neutral-400">{': {\n      '}</span>
            <span className="text-[#059669] dark:text-[#9ece6a]">&quot;operation&quot;</span>
            <span className="text-neutral-400">{': '}</span>
            <span className="text-[#d97706] dark:text-[#ff9e64]">&quot;import/url&quot;</span>
            <span className="text-neutral-400">{',\n      '}</span>
            <span className="text-[#059669] dark:text-[#9ece6a]">&quot;url&quot;</span>
            <span className="text-neutral-400">{': '}</span>
            <span className="text-[#d97706] dark:text-[#ff9e64]">&quot;https://example.com/file.pdf&quot;</span>
            <span className="text-neutral-400">{'\n    },\n    '}</span>
            <span className="text-[#2563eb] dark:text-[#7aa2f7]">&quot;convert-1&quot;</span>
            <span className="text-neutral-400">{': {\n      '}</span>
            <span className="text-[#059669] dark:text-[#9ece6a]">&quot;operation&quot;</span>
            <span className="text-neutral-400">{': '}</span>
            <span className="text-[#d97706] dark:text-[#ff9e64]">&quot;convert&quot;</span>
            <span className="text-neutral-400">{',\n      '}</span>
            <span className="text-[#059669] dark:text-[#9ece6a]">&quot;input&quot;</span>
            <span className="text-neutral-400">{': '}</span>
            <span className="text-[#d97706] dark:text-[#ff9e64]">&quot;import-1&quot;</span>
            <span className="text-neutral-400">{',\n      '}</span>
            <span className="text-[#059669] dark:text-[#9ece6a]">&quot;output_format&quot;</span>
            <span className="text-neutral-400">{': '}</span>
            <span className="text-[#d97706] dark:text-[#ff9e64]">&quot;docx&quot;</span>
            <span className="text-neutral-400">{'\n    },\n    '}</span>
            <span className="text-[#2563eb] dark:text-[#7aa2f7]">&quot;export-1&quot;</span>
            <span className="text-neutral-400">{': {\n      '}</span>
            <span className="text-[#059669] dark:text-[#9ece6a]">&quot;operation&quot;</span>
            <span className="text-neutral-400">{': '}</span>
            <span className="text-[#d97706] dark:text-[#ff9e64]">&quot;export/url&quot;</span>
            <span className="text-neutral-400">{',\n      '}</span>
            <span className="text-[#059669] dark:text-[#9ece6a]">&quot;input&quot;</span>
            <span className="text-neutral-400">{': '}</span>
            <span className="text-[#d97706] dark:text-[#ff9e64]">&quot;convert-1&quot;</span>
            <span className="text-neutral-400">{'\n    }\n  }\n}'}</span>
          </code>
        </pre>
      </div>
    </section>
  );
}

export function QualitySection() {
  return (
    <section id="quality" className="min-w-0">
      <div className="flex items-center gap-2.5">
        <Award className="w-5 h-5 text-[#b5302d] shrink-0" />
        <h2 className="font-display text-[21px] sm:text-[23px] font-bold text-neutral-900 dark:text-white tracking-tight">
          Conversion Options & Output Quality
        </h2>
      </div>
      <p className="mt-2.5 text-[14px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
        The available options change with the selected operation, so image, document, video and
        audio jobs expose the controls that matter for that output.
      </p>

      <div className="mt-6 space-y-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <span className="w-8 h-8 rounded bg-[#f4e6e6] dark:bg-[#2a1c1c] text-[#e05b57] inline-flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </span>
          <p className="text-[13.5px] text-neutral-700 dark:text-neutral-300">
            Open-source engines and native libraries selected per file type
          </p>
        </div>

        <div className="flex items-start sm:items-center gap-3.5">
          <span className="w-8 h-8 rounded bg-[#f4e6e6] dark:bg-[#2a1c1c] text-[#e05b57] inline-flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </span>
          <p className="text-[13.5px] text-neutral-700 dark:text-neutral-300">
            Per-conversion controls for codec, bitrate, resolution and quality
          </p>
        </div>

        <div className="flex items-start sm:items-center gap-3.5">
          <span className="w-8 h-8 rounded bg-[#f4e6e6] dark:bg-[#2a1c1c] text-[#e05b57] inline-flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </span>
          <p className="text-[13.5px] text-neutral-700 dark:text-neutral-300">
            Output appearance and feature preservation vary by source format, target format, and conversion route
          </p>
        </div>
      </div>
    </section>
  );
}

export function ConversionGuideFaqSection({
  howToTitle,
  howToSteps,
  faqTitle,
  faqItems,
}: {
  howToTitle: string;
  howToSteps: SeoHowToStep[];
  faqTitle: string;
  faqItems: SeoFaqItem[];
}) {
  if (!howToSteps.length && !faqItems.length) return null;

  return (
    <section
      aria-label={howToTitle}
      className="py-14 px-5 sm:px-8 border-t border-neutral-200/70 dark:border-white/[0.06] bg-[#fafafa] dark:bg-[#141414]"
    >
      <div className="max-w-[1140px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5">
          <h2 className="font-display text-[20px] sm:text-[22px] font-bold text-neutral-900 dark:text-white tracking-tight">
            {howToTitle}
          </h2>
          <ol className="mt-5 space-y-4">
            {howToSteps.map((step, index) => (
              <li
                key={step.name}
                className="flex items-start gap-3.5 rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] p-4"
              >
                <span className="w-7 h-7 rounded-full bg-[#b5302d] text-white font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-[14px] font-semibold text-neutral-900 dark:text-white">
                    {step.name}
                  </h3>
                  <p className="mt-1 text-[13px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {step.text}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="lg:col-span-7">
          <h2 className="font-display text-[20px] sm:text-[22px] font-bold text-neutral-900 dark:text-white tracking-tight">
            {faqTitle}
          </h2>
          <div className="mt-5 space-y-3">
            {faqItems.map((item, idx) => (
              <details
                key={item.question}
                open={idx === 0}
                className="group rounded-lg bg-white dark:bg-[#191919] border border-neutral-200/80 dark:border-white/[0.08] px-5 py-4"
              >
                <summary className="cursor-pointer list-none flex items-center justify-between gap-4 text-[14px] font-semibold text-neutral-900 dark:text-white select-none">
                  <span>{item.question}</span>
                  <span className="text-neutral-400 group-open:rotate-45 transition-transform text-lg leading-none">
                    +
                  </span>
                </summary>
                <p className="mt-2.5 text-[13.5px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function TrustedStatsStrip({ stats }: { stats: StatsData }) {
  return (
    <section className="py-12 px-5 sm:px-8 text-center border-t border-neutral-200/70 dark:border-white/[0.06] bg-[#fafafa] dark:bg-[#141414]">
      <p className="text-[10.5px] font-semibold tracking-[0.22em] text-neutral-500 dark:text-neutral-500 uppercase">
        LIVE WORKSPACE TELEMETRY
      </p>
      <p className="mt-3 text-[15px] text-neutral-700 dark:text-neutral-400 leading-relaxed">
        <span
          data-testid="stats-files-count"
          className="inline-block px-2 py-0.5 rounded bg-white dark:bg-[#1c1c1c] border border-neutral-200 dark:border-white/10 font-mono font-semibold text-neutral-900 dark:text-white tabular-nums mx-1"
        >
          {formatNumberWithCommas(stats.filesConverted)}
        </span>
        real files converted on this workspace —
        <span
          data-testid="stats-bytes-count"
          className="inline-block px-2 py-0.5 rounded bg-white dark:bg-[#1c1c1c] border border-neutral-200 dark:border-white/10 font-mono font-semibold text-neutral-900 dark:text-white tabular-nums mx-1"
        >
          {formatBytes(stats.bytesProcessed, 2)}
        </span>
        processed with automatic 15-minute purge.
      </p>
    </section>
  );
}
