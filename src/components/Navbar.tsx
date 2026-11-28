import {
  Activity,
  ChevronDown,
  FileCode2,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  LogOut,
  Menu,
  Moon,
  Sun,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ActiveModalType } from '../types/converter';
import { API_PAGE_ROUTES, CATEGORY_CONVERTER_ROUTES, TOOL_ROUTES } from '../utils/seo';

interface NavbarProps {
  darkMode: boolean;
  onToggleTheme: () => void;
  onOpenModal: (modal: ActiveModalType) => void;
  onNavigate: (path: string) => void;
  currentUser?: { email: string; username?: string; role?: 'admin' | 'user'; credits?: number } | null;
  onLogout?: () => void;
}

const TOOL_SECTIONS: Array<'Capture Websites' | 'PDF Tools' | 'Archives' | 'Compress Media'> = [
  'Capture Websites',
  'PDF Tools',
  'Archives',
  'Compress Media',
];

const API_SECTIONS: Array<
  'Convert Files' | 'Capture Websites' | 'Optimize Files' | 'Other APIs' | 'Integrations' | 'Documentation'
> = [
  'Convert Files',
  'Capture Websites',
  'Optimize Files',
  'Other APIs',
  'Integrations',
  'Documentation',
];

export function Navbar({ darkMode, onToggleTheme, onOpenModal, onNavigate, currentUser, onLogout }: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<'tools' | 'api' | 'user' | null>(null);
  const navGroupRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!navGroupRef.current?.contains(target) && !userMenuRef.current?.contains(target)) {
        setOpenDropdown(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMenuOpen(false);
    setOpenDropdown(null);
    onNavigate(path);
  };

  return (
    <header className="relative z-40 bg-[#1b1b1b] text-white border-b border-white/[0.06]">
      <div className="max-w-[1140px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-8">
        <div className="flex items-center gap-4 sm:gap-8 min-w-0">
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d] rounded"
          >
            <span className="relative inline-flex items-center justify-center w-8 h-8" aria-hidden="true">
              <svg viewBox="0 0 64 64" className="w-8 h-8">
                <rect width="64" height="64" rx="16" fill="#262626" />
                <rect x="2" y="2" width="60" height="60" rx="14" fill="none" stroke="#b5302d" strokeOpacity="0.6" strokeWidth="2.5" />
                <rect x="12" y="12" width="40" height="40" rx="11" fill="#b5302d" />
                <path
                  d="M21 23h21l-18 18h20"
                  stroke="#ffffff"
                  strokeWidth="4.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
                <path
                  d="M38 19l5 4-5 4M26 37l-5 4 5 4"
                  stroke="#ffffff"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </svg>
            </span>
            <span className="font-display text-[18px] sm:text-[20px] tracking-tight leading-none flex items-baseline">
              <span className="font-medium text-neutral-200">zelo</span>
              <span className="font-bold text-white">convert</span>
            </span>
          </a>

          <nav
            ref={navGroupRef}
            aria-label="Header navigation"
            className="hidden md:flex items-center gap-6 text-[13.5px] font-medium text-neutral-300"
          >
            {/* Tools Mega-Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'tools' ? null : 'tools'))}
                aria-expanded={openDropdown === 'tools'}
                className={`inline-flex items-center gap-1 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  openDropdown === 'tools' ? 'text-white' : ''
                }`}
              >
                <span>Tools</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 ${
                    openDropdown === 'tools' ? 'rotate-180 text-white' : ''
                  }`}
                />
              </button>

              {openDropdown === 'tools' && (
                <div className="absolute left-0 top-full mt-3 w-[730px] max-w-[92vw] bg-[#222222] border border-white/10 rounded-xl shadow-2xl p-5 z-50 text-left space-y-5">
                  <a
                    href="/"
                    onClick={(e) => handleLink(e, '/')}
                    className="flex items-start gap-3 p-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] transition-colors"
                  >
                    <span className="w-8 h-8 rounded-md bg-[#b5302d]/20 text-[#e05b57] flex items-center justify-center shrink-0">
                      <Layers className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-[13.5px] font-semibold text-white">File Converter</div>
                      <p className="text-[12px] text-neutral-400 mt-0.5">
                        Convert between 200+ formats: documents, images, audio, video and more.
                      </p>
                    </div>
                  </a>

                  <div className="grid grid-cols-3 gap-5">
                    {TOOL_SECTIONS.map((section) => {
                      const items = TOOL_ROUTES.filter((t) => t.section === section);
                      return (
                        <div key={section}>
                          <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-neutral-400 mb-2 flex items-center gap-1.5">
                            {section === 'Capture Websites' && <Globe className="w-3 h-3 text-[#e05b57]" />}
                            {section === 'PDF Tools' && <FileText className="w-3 h-3 text-[#e05b57]" />}
                            {section === 'Archives' && <Wrench className="w-3 h-3 text-[#e05b57]" />}
                            {section === 'Compress Media' && <ImageIcon className="w-3 h-3 text-[#e05b57]" />}
                            <span>{section}</span>
                          </div>
                          <ul className="space-y-1 text-[12.5px]">
                            {items.map((item) => (
                              <li key={item.path}>
                                <a
                                  href={item.path}
                                  onClick={(e) => handleLink(e, item.path)}
                                  className="block px-2 py-1 rounded text-neutral-200 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
                                >
                                  {item.h1
                                    .replace('Compress PNG Images', 'Compress PNG')
                                    .replace('Compress JPG Images', 'Compress JPG')
                                    .replace('Compress Video Free', 'Compress Video')
                                    .replace('Merge & Package PDF', 'Merge PDF')
                                    .replace('PDF Text Extraction', 'PDF OCR')
                                    .replace('Create ZIP Archive', 'Create Archive')
                                    .replace('Extract & Repackage Archive', 'Extract Archive')}
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}

                    <div className="col-span-2 pt-2 border-t border-white/[0.08]">
                      <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-neutral-400 mb-2">
                        Format Categories
                      </div>
                      <ul className="grid grid-cols-3 gap-x-2 gap-y-1 text-[12px]">
                        {CATEGORY_CONVERTER_ROUTES.map((cat) => (
                          <li key={cat.id}>
                            <a
                              href={`/${cat.slug}`}
                              onClick={(e) => handleLink(e, `/${cat.slug}`)}
                              className="block px-2 py-1 rounded text-neutral-300 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
                            >
                              {cat.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* API Mega-Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'api' ? null : 'api'))}
                aria-expanded={openDropdown === 'api'}
                className={`inline-flex items-center gap-1 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  openDropdown === 'api' ? 'text-white' : ''
                }`}
              >
                <span>API</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-neutral-400 transition-transform duration-200 ${
                    openDropdown === 'api' ? 'rotate-180 text-white' : ''
                  }`}
                />
              </button>

              {openDropdown === 'api' && (
                <div className="absolute left-0 top-full mt-3 w-[680px] max-w-[92vw] bg-[#222222] border border-white/10 rounded-xl shadow-2xl p-5 z-50 text-left">
                  <div className="grid grid-cols-3 gap-5">
                    {API_SECTIONS.map((section) => {
                      const items = API_PAGE_ROUTES.filter((a) => a.section === section);
                      return (
                        <div key={section}>
                          <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-neutral-400 mb-2 flex items-center gap-1.5">
                            <FileCode2 className="w-3 h-3 text-[#e05b57]" />
                            <span>{section}</span>
                          </div>
                          <ul className="space-y-1 text-[12.5px]">
                            {items.map((item) => (
                              <li key={item.path}>
                                <a
                                  href={item.path}
                                  onClick={(e) => handleLink(e, item.path)}
                                  className="block px-2 py-1 rounded text-neutral-200 hover:bg-white/10 hover:text-white transition-colors"
                                >
                                  {item.label}
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <a
              href="/pricing"
              onClick={(e) => handleLink(e, '/pricing')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="/security"
              onClick={(e) => handleLink(e, '/security')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {currentUser ? (
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                  onClick={() => setOpenDropdown((prev) => (prev === 'user' ? null : 'user'))}
                  aria-expanded={openDropdown === 'user'}
                  aria-label={currentUser.email}
                  className="inline-flex items-center gap-1.5 sm:gap-2 text-[13px] text-neutral-200 bg-white/[0.06] hover:bg-white/[0.1] px-2.5 sm:px-3.5 py-1.5 rounded transition-colors cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-neutral-400" />
                  <span className="hidden sm:inline max-w-[140px] truncate">{currentUser.email}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-neutral-400" />
                </button>

                {openDropdown === 'user' && (
                  <div className="absolute right-0 top-full mt-2 w-56 bg-[#222222] border border-white/15 rounded-lg shadow-2xl py-1.5 z-50 text-left animate-in fade-in zoom-in-95 duration-100">
                    <div className="px-4 py-2 border-b border-white/10 text-xs text-neutral-400">
                      Signed in as
                      <strong className="text-white block truncate text-[13px]">{currentUser.email}</strong>
                    </div>

                    <a
                      href="/dashboard"
                      onClick={(e) => {
                        setOpenDropdown(null);
                        window.dispatchEvent(new CustomEvent('reset-dashboard-tab'));
                        handleLink(e, '/dashboard');
                      }}
                      className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-white/10 text-neutral-200 hover:text-white text-[13px] transition-colors"
                    >
                      <Activity className="w-4 h-4 text-[#e53e3e]" />
                      <span>Dashboard</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        setOpenDropdown(null);
                        if (onLogout) onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-red-950/40 text-red-300 hover:text-red-200 text-[13px] transition-colors text-left border-t border-white/10 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-red-400" />
                      <span>Log out</span>
                    </button>
                  </div>
                )}
              </div>
          ) : (
            <div className="flex items-center gap-2 sm:gap-4 text-[13px] sm:text-[13.5px]">
              <a
                href="/login"
                onClick={(e) => handleLink(e, '/login')}
                className="hidden sm:inline text-neutral-300 hover:text-white font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                Sign in
              </a>
              <a
                href="/register"
                onClick={(e) => handleLink(e, '/register')}
                className="px-3 sm:px-3.5 py-1.5 bg-white hover:bg-neutral-200 text-neutral-900 font-semibold rounded shadow transition-colors whitespace-nowrap cursor-pointer"
              >
                Sign up
              </a>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-md text-neutral-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d] cursor-pointer"
          >
            {darkMode ? <Moon className="w-[17px] h-[17px]" /> : <Sun className="w-[17px] h-[17px]" />}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            className="md:hidden w-9 h-9 inline-flex items-center justify-center rounded-md text-neutral-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b5302d] cursor-pointer"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="absolute right-4 sm:right-8 top-16 w-72 max-h-[80vh] overflow-y-auto bg-[#222222] border border-white/10 rounded-lg shadow-2xl py-2 text-sm text-neutral-200 z-50"
        >
          {currentUser ? (
            <div className="px-4 py-2 border-b border-white/10 mb-1">
              <div className="text-xs text-neutral-400">Signed in as</div>
              <div className="font-medium text-white truncate">{currentUser.email}</div>
              <div className="mt-2 flex gap-2">
                <a
                  href="/dashboard"
                  onClick={(e) => {
                    setMenuOpen(false);
                    window.dispatchEvent(new CustomEvent('reset-dashboard-tab'));
                    handleLink(e, '/dashboard');
                  }}
                  className="flex-1 text-center py-1.5 bg-[#e53e3e] text-white rounded text-xs font-semibold"
                >
                  Dashboard
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    if (onLogout) onLogout();
                  }}
                  className="px-3 py-1.5 bg-white/10 text-neutral-200 rounded text-xs"
                >
                  Log out
                </button>
              </div>
            </div>
          ) : (
            <div className="px-4 py-2 border-b border-white/10 mb-1 flex gap-2">
              <a
                href="/login"
                onClick={(e) => handleLink(e, '/login')}
                className="flex-1 text-center py-1.5 bg-white/10 text-white rounded text-xs font-medium"
              >
                Sign in
              </a>
              <a
                href="/register"
                onClick={(e) => handleLink(e, '/register')}
                className="flex-1 text-center py-1.5 bg-white text-neutral-900 rounded text-xs font-semibold"
              >
                Sign up
              </a>
            </div>
          )}

          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="w-full text-left px-4 py-2.5 hover:bg-white/10 transition-colors flex items-center justify-between font-medium"
          >
            <span>File Converter</span>
            <span className="text-xs text-neutral-400">200+ formats</span>
          </a>
          <div className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
            Tools
          </div>
          {[
            ['/save-website-pdf', 'Save Website as PDF'],
            ['/compress-pdf', 'Compress PDF'],
            ['/merge-pdf', 'Merge PDF'],
            ['/compress-png', 'Compress PNG'],
            ['/compress-jpg', 'Compress JPG'],
            ['/compress-video', 'Compress Video'],
            ['/document-converter', 'Document Converter'],
            ['/image-converter', 'Image Converter'],
            ['/video-converter', 'Video Converter'],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              onClick={(e) => handleLink(e, href)}
              className="block px-4 py-2 hover:bg-white/10 transition-colors"
            >
              {label}
            </a>
          ))}
          <div className="my-1.5 border-t border-white/10" />
          <div className="px-4 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
            API &amp; Docs
          </div>
          {[
            ['/apis/file-conversion', 'File Conversion API'],
            ['/docs', 'API Documentation'],
            ['/job-builder', 'Job Builder'],
            ['/integrations', 'No-Code Automation'],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              onClick={(e) => handleLink(e, href)}
              className="block px-4 py-2 text-[#f0716e] hover:bg-white/10 transition-colors"
            >
              {label}
            </a>
          ))}
          <div className="my-1.5 border-t border-white/10" />
          <a
            href="/pricing"
            onClick={(e) => handleLink(e, '/pricing')}
            className="block px-4 py-2 hover:bg-white/10 transition-colors"
          >
            Pricing
          </a>
          <a
            href="/security"
            onClick={(e) => handleLink(e, '/security')}
            className="block px-4 py-2 hover:bg-white/10 transition-colors"
          >
            Security
          </a>
          <a
            href="/status"
            onClick={(e) => handleLink(e, '/status')}
            className="block px-4 py-2 hover:bg-white/10 transition-colors"
          >
            Engine Status
          </a>
        </nav>
      )}
    </header>
  );
}
