import { Moon, Sun } from 'lucide-react';
import { POPULAR_CONVERSION_LINKS } from '../utils/seo';

interface FooterProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}

export function Footer({ darkMode, onToggleTheme, onNavigate }: FooterProps) {
  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="bg-[#ededed] dark:bg-[#191919] border-t border-neutral-200/80 dark:border-white/[0.06] py-12 px-5 sm:px-8 text-sm">
      <div className="max-w-[1140px] mx-auto flex flex-col md:flex-row items-start justify-between gap-10">
        <div className="space-y-1.5 shrink-0">
          <p className="text-[13px] font-semibold text-neutral-900 dark:text-white">
            &copy; 2026 Convert Bytes
          </p>
          <p className="text-[12.5px] text-neutral-500 dark:text-neutral-400">
            Convert files across supported formats in your browser or with an approved server job.
          </p>
          <p className="text-[12.5px]">
            <a href="mailto:support@convertb.com" className="text-[#c84844] hover:underline">
              support@convertb.com
            </a>
          </p>
        </div>

        <nav aria-label="Footer navigation" className="grid grid-cols-2 sm:grid-cols-4 gap-8 sm:gap-12 text-left flex-1 md:max-w-[560px]">
          <div>
            <h3 className="font-semibold text-neutral-900 dark:text-white mb-3 text-[13px]">
              Company
            </h3>
            <ul className="space-y-2 text-[13px]">
              <li>
                <a
                  href="/about"
                  onClick={(e) => handleLink(e, '/about')}
                  className="text-[#c84844] hover:underline"
                >
                  About Us
                </a>
              </li>
              <li>
                <a
                  href="/security"
                  onClick={(e) => handleLink(e, '/security')}
                  className="text-[#c84844] hover:underline"
                >
                  Security
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-neutral-900 dark:text-white mb-3 text-[13px]">
              Resources
            </h3>
            <ul className="space-y-2 text-[13px]">
              <li>
                <a
                  href="/blog"
                  onClick={(e) => handleLink(e, '/blog')}
                  className="text-[#c84844] hover:underline"
                >
                  Blog
                </a>
              </li>
              <li>
                <a
                  href="/pricing"
                  onClick={(e) => handleLink(e, '/pricing')}
                  className="text-[#c84844] hover:underline"
                >
                  Pricing
                </a>
              </li>
              <li>
                <a
                  href="/status"
                  onClick={(e) => handleLink(e, '/status')}
                  className="text-[#c84844] hover:underline"
                >
                  Status
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-neutral-900 dark:text-white mb-3 text-[13px]">
              Legal
            </h3>
            <ul className="space-y-2 text-[13px]">
              <li>
                <a
                  href="/privacy"
                  onClick={(e) => handleLink(e, '/privacy')}
                  className="text-[#c84844] hover:underline"
                >
                  Privacy
                </a>
              </li>
              <li>
                <a
                  href="/terms"
                  onClick={(e) => handleLink(e, '/terms')}
                  className="text-[#c84844] hover:underline"
                >
                  Terms
                </a>
              </li>
              <li>
                <a
                  href="/cookies"
                  onClick={(e) => handleLink(e, '/cookies')}
                  className="text-[#c84844] hover:underline"
                >
                  Cookie Policy
                </a>
              </li>
              <li>
                <a
                  href="/dmca"
                  onClick={(e) => handleLink(e, '/dmca')}
                  className="text-[#c84844] hover:underline"
                >
                  DMCA
                </a>
              </li>
              <li>
                <a
                  href="/about#imprint"
                  onClick={(e) => handleLink(e, '/about#imprint')}
                  className="text-[#c84844] hover:underline"
                >
                  Imprint
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-neutral-900 dark:text-white mb-3 text-[13px]">
              Contact
            </h3>
            <ul className="space-y-2 text-[13px]">
              <li>
                <a
                  href="/contact"
                  onClick={(e) => handleLink(e, '/contact')}
                  className="text-[#c84844] hover:underline"
                >
                  Contact Us
                </a>
              </li>
              <li>
                <a href="mailto:support@convertb.com" className="text-[#c84844] hover:underline">
                  support@convertb.com
                </a>
              </li>
              <li>
                <a
                  href="/sitemap.xml"
                  className="text-neutral-500 dark:text-neutral-400 hover:text-[#c84844] hover:underline"
                >
                  Sitemap
                </a>
              </li>
            </ul>
          </div>
        </nav>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="w-9 h-9 rounded-full inline-flex items-center justify-center text-neutral-700 dark:text-neutral-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0 self-end md:self-start"
        >
          {darkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </div>

      <div className="max-w-[1140px] mx-auto mt-8 pt-6 border-t border-neutral-300/70 dark:border-white/[0.06] space-y-3 text-[12px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400 mr-1">
            Popular Converters
          </span>
          {[
            ['/document-converter', 'Document Converter'],
            ['/pdf-converter', 'PDF Converter'],
            ['/image-converter', 'Image Converter'],
            ['/video-converter', 'Video Converter'],
            ['/audio-converter', 'Audio Converter'],
            ['/spreadsheet-converter', 'Spreadsheet Converter'],
            ['/blog', 'Format Guides'],
            ['/compress-video', 'Compress Video'],
            ['/save-website-pdf', 'Save Website PDF'],
            ['/compress-png', 'Compress PNG'],
            ['/compress-jpg', 'Compress JPG'],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              onClick={(e) => handleLink(e, href)}
              className="text-neutral-600 dark:text-neutral-400 hover:text-[#c84844] transition-colors whitespace-nowrap"
            >
              {label}
            </a>
          ))}
        </div>

        <nav aria-label="Popular Conversions" className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-neutral-500 dark:text-neutral-400 mr-1">
            Popular Conversions
          </span>
          {POPULAR_CONVERSION_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleLink(e, item.href)}
              className="text-neutral-600 dark:text-neutral-400 hover:text-[#c84844] transition-colors whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
