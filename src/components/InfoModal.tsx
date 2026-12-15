import { Activity, CheckCircle2, Loader2, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ActiveModalType } from '../types/converter';
import { CONTACT_SECTIONS } from '../utils/infoContent';
import { SUPPORT_EMAIL } from '../utils/legalContent';

interface InfoModalProps {
  type: Exclude<ActiveModalType, null | 'api'>;
  onClose: () => void;
}

interface HealthResponse {
  status: string;
  timestamp: string;
  uptimeSeconds: number;
  activeJobsInRetention: number;
  engines: Record<string, { available: boolean; version: string; checkMode?: 'runtime' | 'configured' }>;
}

export function InfoModal({ type, onClose }: InfoModalProps) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [contactStatus, setContactStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (type !== 'status') return;
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => setHealth(data))
      .catch(() => setHealthError('Unable to reach backend health probe.'));
  }, [type]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setContactStatus(null);
    try {
      const resp = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: contactName, email: contactEmail, message: contactMsg }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setContactStatus({ ok: false, text: data.error || 'Failed to submit inquiry.' });
      } else {
        setContactStatus({ ok: true, text: data.message || 'Your message was sent to support.' });
        setContactName('');
        setContactEmail('');
        setContactMsg('');
      }
    } catch {
      setContactStatus({ ok: false, text: 'Network error submitting inquiry.' });
    } finally {
      setSubmitting(false);
    }
  };

  const titles: Record<Exclude<ActiveModalType, null | 'api'>, string> = {
    pricing: 'Pricing & Usage Plans',
    security: 'Security & Data Retention Overview',
    status: 'Live Conversion Engine Status',
    about: 'About Convert Bytes',
    blog: 'Engineering & Format Notes',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    cookies: 'Cookie Policy',
    dmca: 'DMCA & Copyright Policy',
    imprint: 'Imprint',
    contact: 'Contact Us',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#1e1e1e] border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {type === 'status' ? (
              <Activity className="w-5 h-5 text-[#b5302d]" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-[#b5302d]" />
            )}
            <h3 id="info-modal-title" className="text-base font-semibold text-neutral-900 dark:text-white">
              {titles[type]}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-9 h-9 rounded-md inline-flex items-center justify-center text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 text-sm text-neutral-700 dark:text-neutral-300 space-y-4 max-h-[70vh] overflow-y-auto">
          {type === 'pricing' && (
            <div className="space-y-4">
              <p>
                The public converter is currently available without a subscription and is supported by
                advertising on eligible public pages. Supported formats may run in the browser, while server
                processing requires your approval. API access is documented separately.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#161616]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Interactive Web App
                  </p>
                  <p className="mt-1 text-xl font-bold text-neutral-900 dark:text-white">
                    Free · No Signup
                  </p>
                  <ul className="mt-2.5 text-xs text-neutral-600 dark:text-neutral-400 space-y-1">
                    <li>Browser-only conversions: supported formats, limited by device memory</li>
                    <li>Current server-upload limit is shown before you approve an upload; URL-import limits depend on configuration</li>
                    <li>Batch queue &amp; ZIP download</li>
                    <li>API download links expire on their configured schedule</li>
                  </ul>
                </div>
                <div className="p-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#161616]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#b5302d]">
                    REST v2 Jobs API
                  </p>
                  <p className="mt-1 text-xl font-bold text-neutral-900 dark:text-white">
                    Open Workspace API
                  </p>
                  <ul className="mt-2.5 text-xs text-neutral-600 dark:text-neutral-400 space-y-1">
                    <li>POST /api/v2/jobs import, convert &amp; export</li>
                    <li>Live interactive API console included</li>
                    <li>Per-job codec, DPI &amp; quality parameters</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {type === 'security' && (
            <>
              <p>
                Supported pairs can convert in your browser without a server upload. Approved server
                jobs use a temporary workspace; website files are cleaned up after delivery, and API
                download links expire according to the configured retention period, which defaults to
                15 minutes.
              </p>
              <ul className="list-disc pl-5 space-y-1.5 text-neutral-600 dark:text-neutral-400">
                <li>Strict URL import validation blocks private network and loopback SSRF targets.</li>
                <li>Archive extraction enforces path-traversal checks (ZipSlip protection).</li>
                <li>File contents are not used for advertising or model training.</li>
                <li>Google AdSense may process advertising identifiers on eligible public pages; see the Privacy and Cookie policies.</li>
                <li>Independent free workspace (no ISO 27001 certification or commercial DPA).</li>
              </ul>
            </>
          )}

          {type === 'status' && (
            <>
              {!health && !healthError && (
                <div className="flex items-center gap-2 text-neutral-500 py-4">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Probing conversion engines...</span>
                </div>
              )}
              {healthError && <p className="text-red-600">{healthError}</p>}
              {health && (
                <div className="space-y-4">
                  <div className={`flex items-center justify-between p-3 rounded-lg ${health.status === 'operational' ? 'bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900' : 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900'}`}>
                    <span className={`inline-flex items-center gap-2 font-semibold ${health.status === 'operational' ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>
                      {health.status === 'operational' ? <CheckCircle2 className="w-4 h-4" /> : <Activity className="w-4 h-4" />}
                      <span>{health.status === 'operational' ? 'API available · runtime probes passed' : 'API available · a runtime probe failed'}</span>
                    </span>
                    <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                      Uptime: {health.uptimeSeconds}s · Active jobs: {health.activeJobsInRetention}
                    </span>
                  </div>

                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                    {Object.entries(health.engines).map(([key, info]) => (
                      <div key={key} className="px-4 py-2.5 flex items-center justify-between gap-4">
                        <div>
                          <p className="font-medium text-neutral-900 dark:text-white capitalize">
                            {key.replace(/([A-Z])/g, ' $1')}
                          </p>
                          <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono truncate max-w-xs">
                            {info.version}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            info.checkMode === 'configured'
                              ? 'text-amber-600 dark:text-amber-400'
                              : info.available
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {info.checkMode === 'configured' ? 'Configured · not runtime-tested' : info.available ? 'Online' : 'Unavailable'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {type === 'about' && (
            <div className="space-y-3">
              <p>
                Convert Bytes is an independent, ad-supported file-conversion service with format
                guides, browser conversion for supported pairs, approved server jobs, and a REST v2
                Jobs API. Archive-only formats are labeled as packaging or compatibility rather than
                direct conversion.
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Operator domain: https://www.convertb.com · Free independent web conversion platform.
              </p>
            </div>
          )}

          {type === 'blog' && (
            <div className="space-y-3">
              <div className="pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <h4 className="font-semibold text-neutral-900 dark:text-white">
                  Direct SVG-to-Raster Pipelines via Sharp &amp; libvips
                </h4>
                <p className="text-xs text-neutral-500 mt-1">
                  Vector inputs are rasterized cleanly with alpha preservation before conversion to
                  WEBP, AVIF, PNG, or multi-resolution ICO icons.
                </p>
              </div>
              <div>
                <h4 className="font-semibold text-neutral-900 dark:text-white">
                  Multi-Page PDF Extraction &amp; Canvas Rendering
                </h4>
                <p className="text-xs text-neutral-500 mt-1">
                  Choose between editable DOCX/Markdown text extraction or print-grade 300 DPI page
                  rasterization packaged as ZIP archives.
                </p>
              </div>
            </div>
          )}

          {type === 'privacy' && (
            <div className="space-y-2.5">
              <p>
                Supported pairs can convert in your browser. Approved server uploads use a temporary
                workspace to fulfill the requested job, and website temporary files are cleaned up
                after delivery. API output links expire according to their configured retention, 15
                minutes by default, or when deleted through the API.
              </p>
              <p>
                ConvertB.com uses Google AdSense, including Auto ads, on eligible public pages. Google
                and its partners may use cookies, web beacons, IP addresses, and similar identifiers
                for personalized or non-personalized advertising. File contents are not used for ads.
              </p>
              <p>
                Read the full <a href="/privacy" className="font-semibold text-[#c84844] hover:underline">Privacy Policy</a> and{' '}
                <a href="/cookies" className="font-semibold text-[#c84844] hover:underline">Cookie Policy</a>.
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Personal conversion history, filenames, and file contents are not stored in account
                records. Account sign-in is handled by the configured authentication provider; API
                keys and webhook URLs are processed only when you use those account features.
              </p>
            </div>
          )}

          {type === 'terms' && (
            <p>
              This conversion workspace is provided on a best-effort basis for lawful document,
              media, and archive processing. Browser-only conversions depend on format and device
              memory; the current server-upload limit is shown before approval, and URL imports use the
              configured deployment limit. Automated abuse or private-network URL probing is prohibited.
            </p>
          )}

          {type === 'cookies' && (
            <div className="space-y-2.5">
              <p>
                Essential browser storage supports theme, optional sign-in, display name, and presets.
                Google AdSense and its partners may use cookies, web beacons, IP addresses, and similar
                identifiers on eligible public pages to serve, limit, and measure ads.
              </p>
              <p>
                Manage personalized ads at{' '}
                <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-[#c84844] hover:underline">Google Ad Settings</a>{' '}
                or read the full <a href="/cookies" className="font-semibold text-[#c84844] hover:underline">Cookie Policy</a>.
              </p>
            </div>
          )}

          {type === 'dmca' && (
            <p>
              Server-processed files use temporary folders that are cleaned up after delivery. API
              download links expire according to the configured retention period. Report copyright or abuse concerns with exact details to
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-[#c84844] hover:underline">{SUPPORT_EMAIL}</a>.
            </p>
          )}

          {type === 'imprint' && (
            <p>
              Convert Bytes · Independent ad-supported file-conversion platform (www.convertb.com)
              · Support: <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-[#c84844] hover:underline">{SUPPORT_EMAIL}</a> or the{' '}
              <a href="/contact" className="font-semibold text-[#c84844] hover:underline">Contact form</a>.
            </p>
          )}

          {type === 'contact' && (
            <form onSubmit={handleContactSubmit} className="space-y-3.5">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Email <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-[#c84844] hover:underline">{SUPPORT_EMAIL}</a> or use this form. {CONTACT_SECTIONS[1].paragraphs[0]}
              </p>
              <div>
                <label htmlFor="contact-name" className="block text-xs font-medium mb-1">
                  Your Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-medium mb-1">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="contact-msg" className="block text-xs font-medium mb-1">
                  Message
                </label>
                <textarea
                  id="contact-msg"
                  rows={3}
                  required
                  value={contactMsg}
                  onChange={(e) => setContactMsg(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#141414] text-neutral-900 dark:text-white"
                />
              </div>
              {contactStatus && (
                <p
                  role="status"
                  className={`text-xs px-3 py-2 rounded-md ${
                    contactStatus.ok
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                  }`}
                >
                  {contactStatus.text}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-[#b5302d] hover:bg-[#9c2724] text-white"
              >
                {submitting ? 'Sending...' : 'Send Message'}
              </button>
            </form>
          )}
        </div>

        <div className="px-6 py-3.5 bg-neutral-50 dark:bg-[#161616] border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium rounded-md border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
