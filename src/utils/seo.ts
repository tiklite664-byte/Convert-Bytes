import {
  FORMAT_CATALOG,
  type FormatCategoryId,
  type FormatEntry,
} from '../data/formats';
import type { ActiveModalType } from '../types/converter';
import {
  getAllConvertibleSourceFormats,
  getCatalogSummary,
  getDefaultTargetForSource,
  getFormatEntry,
  getSupportedTargets,
  isConversionSupported,
  normalizeExtension,
} from './conversionLogic';
import {
  BLOG_POSTS,
  buildPairBlogArticle,
  getAllPairBlogEntries,
  isDirectPairConversion,
  resolveBlogArticleBySlug,
  type BlogPost,
} from './blogData';
import {
  buildCategoryGuide,
  buildFormatGuide,
  buildPairGuide,
  type ConversionGuide,
} from './conversionGuides';
import {
  LEGAL_LAST_REVIEWED,
  LEGAL_SECTIONS_BY_KIND,
  type LegalDocumentKind,
} from './legalContent';
import {
  ABOUT_SECTIONS,
  BLOG_SECTIONS,
  CONTACT_SECTIONS,
  PRICING_SECTIONS,
  SECURITY_SECTIONS,
  STATUS_SECTIONS,
  buildApiInfoSections,
  type InfoContentSection,
} from './infoContent';

export const BRAND_NAME = 'Convert Bytes';
export const BRAND_SITE_URL = 'https://www.convertb.com';
export const BRAND_SUPPORT_EMAIL = 'support@convertb.com';
export const ADSENSE_CLIENT_ID = 'ca-pub-4480464845251405';

export function getResolvedFormatEntry(ext: string): FormatEntry | undefined {
  return getFormatEntry(ext);
}

export interface CategoryRouteMeta {
  id: FormatCategoryId;
  slug: string;
  title: string;
  label: string;
  defaultFrom: string;
  defaultTo: string;
}

export interface ToolRouteMeta {
  path: string;
  section: 'Capture Websites' | 'PDF Tools' | 'Archives' | 'Compress Media';
  title: string;
  h1: string;
  description: string;
  heroLead: string;
  defaultFrom: string;
  defaultTo: string;
  openUrlImport?: boolean;
}

export interface ApiPageRouteMeta {
  path: string;
  section:
    | 'Convert Files'
    | 'Capture Websites'
    | 'Optimize Files'
    | 'Other APIs'
    | 'Integrations'
    | 'Documentation';
  label: string;
  title: string;
  h1: string;
  description: string;
  heroLead: string;
  defaultFrom: string;
  defaultTo: string;
}

export const CATEGORY_CONVERTER_ROUTES: CategoryRouteMeta[] = [
  { id: 'documents', slug: 'document-converter', title: 'Document Converter', label: 'Documents', defaultFrom: 'DOCX', defaultTo: 'PDF' },
  { id: 'images', slug: 'image-converter', title: 'Image Converter', label: 'Images', defaultFrom: 'PNG', defaultTo: 'JPG' },
  { id: 'video', slug: 'video-converter', title: 'Video Converter', label: 'Video', defaultFrom: 'MP4', defaultTo: 'WEBM' },
  { id: 'audio', slug: 'audio-converter', title: 'Audio Converter', label: 'Audio', defaultFrom: 'WAV', defaultTo: 'MP3' },
  { id: 'spreadsheets', slug: 'spreadsheet-converter', title: 'Spreadsheet Converter', label: 'Spreadsheets', defaultFrom: 'CSV', defaultTo: 'XLSX' },
  { id: 'slides', slug: 'presentation-converter', title: 'Presentation Converter', label: 'Slides', defaultFrom: 'PPTX', defaultTo: 'PDF' },
  { id: 'ebooks', slug: 'ebook-converter', title: 'E-Book Converter', label: 'E-books', defaultFrom: 'EPUB', defaultTo: 'PDF' },
  { id: 'archives', slug: 'archive-converter', title: 'Archive Converter', label: 'Archives', defaultFrom: 'ZIP', defaultTo: 'TAR' },
  { id: 'vector', slug: 'vector-converter', title: 'Vector Converter', label: 'Vector', defaultFrom: 'SVG', defaultTo: 'PNG' },
  { id: 'cad', slug: 'cad-converter', title: 'CAD Converter', label: 'CAD', defaultFrom: 'DXF', defaultTo: 'SVG' },
  { id: 'fonts', slug: 'font-converter', title: 'Font Converter', label: 'Fonts', defaultFrom: 'TTF', defaultTo: 'WOFF' },
];

export const TOOL_ROUTES: ToolRouteMeta[] = [
  {
    path: '/save-website-pdf',
    section: 'Capture Websites',
    title: 'Save Website as PDF | Convert Bytes',
    h1: 'Save Website as PDF',
    description:
      'Render a public webpage URL as a PDF with Chromium, or convert uploaded HTML text to a simple paginated PDF. Login-only and dynamic pages may differ.',
    heroLead:
      'Submit a public webpage URL for server rendering as PDF, or upload HTML for a text-focused PDF export. Complex scripts, login walls, and dynamic content may not reproduce exactly.',
    defaultFrom: 'HTML',
    defaultTo: 'PDF',
    openUrlImport: true,
  },
  {
    path: '/website-png-screenshot',
    section: 'Capture Websites',
    title: 'Website PNG Screenshot | Convert Bytes',
    h1: 'Website PNG Screenshot',
    description:
      'Capture a public webpage as a PNG image. The page is rendered on the server after you submit its URL; full-page captures have a maximum height.',
    heroLead:
      'Render a public webpage on the server and export a PNG screenshot. Webpage backgrounds are normally opaque; full-page captures have a maximum height.',
    defaultFrom: 'HTML',
    defaultTo: 'PNG',
    openUrlImport: true,
  },
  {
    path: '/website-jpg-screenshot',
    section: 'Capture Websites',
    title: 'Website JPG Screenshot | Convert Bytes',
    h1: 'Website JPG Screenshot',
    description:
      'Generate lightweight JPG snapshots from web URLs, HTML pages, and rendered PDF documents with adjustable quality controls.',
    heroLead:
      'Convert imported web URLs and PDF pages into compressed, share-ready JPG screenshots.',
    defaultFrom: 'HTML',
    defaultTo: 'JPG',
    openUrlImport: true,
  },
  {
    path: '/pdf-a',
    section: 'PDF Tools',
    title: 'Convert Documents to PDF | Convert Bytes',
    h1: 'Convert Documents to PDF',
    description:
      'Convert supported documents and images to PDF online, then review the exported pages. This tool does not create or validate PDF/A archival conformance.',
    heroLead:
      'Choose PDF as the output format for supported document and image files. Review the exported pages before sharing.',
    defaultFrom: 'DOCX',
    defaultTo: 'PDF',
  },
  {
    path: '/compress-pdf',
    section: 'PDF Tools',
    title: 'PDF Converter | Convert Bytes',
    h1: 'Convert PDF Files',
    description:
      'Convert PDF files to supported document and image formats. File-size optimization is not available as a dedicated PDF compression control.',
    heroLead:
      'Choose a supported output format for your PDF and review the exported file. This page does not provide a dedicated PDF compression setting.',
    defaultFrom: 'PDF',
    defaultTo: 'DOCX',
  },
  {
    path: '/merge-pdf',
    section: 'PDF Tools',
    title: 'Merge PDF Files Online | Convert Bytes',
    h1: 'Merge PDF Files',
    description:
      'Combine 2 to 20 PDF files in queue order into one merged PDF. Server upload approval and file-size limits apply; encrypted or corrupt PDFs may fail.',
    heroLead:
      'Queue at least two PDFs, arrange them in the order you want, approve server processing, and download one merged PDF. Bookmarks, forms, signatures, and metadata may not carry over.',
    defaultFrom: 'PDF',
    defaultTo: 'ZIP',
  },
  {
    path: '/pdf-ocr',
    section: 'PDF Tools',
    title: 'Extract Text from PDF | Convert Bytes',
    h1: 'PDF Text Extraction',
    description:
      'Extract selectable text from supported PDF files as TXT, Markdown, or DOCX. Scanned image-only pages require OCR, which this tool does not provide.',
    heroLead:
      'Export selectable PDF text to TXT, Markdown, or DOCX. Scanned pages require a separate OCR tool.',
    defaultFrom: 'PDF',
    defaultTo: 'TXT',
  },
  {
    path: '/create-zip-archive',
    section: 'Archives',
    title: 'Create ZIP Archive | Convert Bytes',
    h1: 'Create ZIP Archive',
    description:
      'Package documents, images, audio, fonts, or existing TAR/TGZ archives into standard portable ZIP containers online free online.',
    heroLead:
      'Bundle files or repackage TAR/GZIP inputs into portable, ZipSlip-safe ZIP archives.',
    defaultFrom: 'TAR',
    defaultTo: 'ZIP',
  },
  {
    path: '/extract-zip-archive',
    section: 'Archives',
    title: 'Extract & Convert Archive | Convert Bytes',
    h1: 'Extract & Repackage Archive',
    description:
      'Unpack and safely convert ZIP, TAR, TGZ, and GZ archives online free with strict ZipSlip path-traversal checks inside isolated job folders.',
    heroLead:
      'Convert and safely inspect ZIP, TAR, and GZ archives inside isolated temporary server sandboxes.',
    defaultFrom: 'ZIP',
    defaultTo: 'TAR',
  },
  {
    path: '/compress-png',
    section: 'Compress Media',
    title: 'Compress PNG | Convert Bytes',
    h1: 'Compress PNG Images',
    description:
      'Reduce PNG size by converting to WEBP, JPG, or another raster format with quality and resizing. Same-format PNG optimization is not offered.',
    heroLead:
      'Convert a PNG to WEBP by default, or choose another raster output, then tune quality and dimensions. Transparency survives only when the destination format supports it.',
    defaultFrom: 'PNG',
    defaultTo: 'WEBP',
  },
  {
    path: '/compress-jpg',
    section: 'Compress Media',
    title: 'Compress JPG | Convert Bytes',
    h1: 'Compress JPG Images',
    description:
      'Reduce JPG photo size by converting to WEBP or re-encoding with quality, resizing, and metadata options. Processing route depends on the selected pair and device.',
    heroLead:
      'Convert JPG photos to WEBP by default, or choose another supported output and balance quality, dimensions, metadata, and file size.',
    defaultFrom: 'JPG',
    defaultTo: 'WEBP',
  },
  {
    path: '/compress-video',
    section: 'Compress Media',
    title: 'Convert Bytes Compress Video Online — Reduce MP4 Free',
    h1: 'Compress Video Free',
    description:
      'Reduce MP4, MOV, MKV, and AVI file sizes by re-encoding with resolution, frame-rate, codec, and compression options. Server approval and upload limits apply.',
    heroLead:
      'Reduce video file size by adjusting supported resolution, frame-rate, and encoding options. Smaller files may have lower visual quality.',
    defaultFrom: 'MP4',
    defaultTo: 'WEBM',
  },
];

const NON_INDEXABLE_TOOL_PATHS = new Set(['/pdf-a', '/compress-pdf']);

export const API_PAGE_ROUTES: ApiPageRouteMeta[] = [
  {
    path: '/apis/file-conversion',
    section: 'Convert Files',
    label: 'File Conversion API',
    title: 'File Conversion REST API (/v2/jobs) | Convert Bytes',
    h1: 'File Conversion API',
    description:
      'Automate file conversion with POST /api/v2/jobs. Import from a public URL, choose a supported output format, and download the result from a temporary link.',
    heroLead:
      'Run automated import, convert, and export tasks programmatically via our live REST v2 jobs endpoint.',
    defaultFrom: 'DOCX',
    defaultTo: 'PDF',
  },
  {
    path: '/apis/office-to-pdf',
    section: 'Convert Files',
    label: 'Office to PDF API',
    title: 'Office to PDF API | Convert Bytes',
    h1: 'Office to PDF API',
    description:
      'Convert DOCX, XLSX, PPTX, RTF, and ODT office files into clean PDF documents programmatically with custom DPI via POST /api/v2/jobs.',
    heroLead:
      'Automate server-side DOCX, XLSX, and PPTX to PDF pipelines using single-call JSON job definitions.',
    defaultFrom: 'DOCX',
    defaultTo: 'PDF',
  },
  {
    path: '/apis/iwork-to-pdf',
    section: 'Convert Files',
    label: 'iWork Compatibility API',
    title: 'iWork Compatibility & Document Packaging API | Convert Bytes',
    h1: 'iWork Compatibility & Document Packaging API',
    description:
      'Pages, Numbers, and Keynote files cannot be decoded directly here. Package iWork files in archives or convert supported documents through the REST v2 Jobs API.',
    heroLead:
      'Direct iWork-to-PDF conversion is unavailable. Use archive packaging for Pages, Numbers, or Keynote files, or submit supported document formats to /api/v2/jobs.',
    defaultFrom: 'ODT',
    defaultTo: 'PDF',
  },
  {
    path: '/apis/pdf-to-office',
    section: 'Convert Files',
    label: 'PDF to Office API',
    title: 'PDF to Office API | Convert Bytes',
    h1: 'PDF to Office API',
    description:
      'Extract editable DOCX documents, clean HTML, Markdown, and plain text from PDF files programmatically using the Convert Bytes REST v2 API.',
    heroLead:
      'Turn fixed-layout PDF inputs into structured DOCX, TXT, or Markdown via simple REST tasks.',
    defaultFrom: 'PDF',
    defaultTo: 'DOCX',
  },
  {
    path: '/apis/video-encoding',
    section: 'Convert Files',
    label: 'Video Encoding API',
    title: 'Video Encoding API | Convert Bytes',
    h1: 'Video Encoding API',
    description:
      'Transcode MP4, WEBM, MKV, MOV, and audio streams programmatically with custom codec, bitrate, resolution, and CRF flags via POST /api/v2/jobs.',
    heroLead:
      'Automate FFmpeg video transcoding, resolution scaling, and audio extraction through /api/v2/jobs.',
    defaultFrom: 'MP4',
    defaultTo: 'WEBM',
  },
  {
    path: '/apis/markdown-for-llms',
    section: 'Convert Files',
    label: 'Markdown for LLMs',
    title: 'Markdown for LLMs API | Convert Bytes',
    h1: 'Markdown Conversion API',
    description:
      'Transform DOCX, PDF, HTML, EPUB, and TXT sources into clean normalized Markdown pipelines over REST using POST /api/v2/jobs workflows.',
    heroLead:
      'Ingest documents, ebooks, and HTML into structured Markdown automatically with import/convert/export jobs.',
    defaultFrom: 'PDF',
    defaultTo: 'MD',
  },
  {
    path: '/apis/html-to-pdf',
    section: 'Capture Websites',
    label: 'HTML to PDF API',
    title: 'HTML to PDF API | Convert Bytes',
    h1: 'HTML to PDF API',
    description:
      'Fetch HTML files or remote web URLs and convert them into paginated PDF documents programmatically via POST /api/v2/jobs with SSRF checks.',
    heroLead:
      'Convert remote HTML and markup payloads into downloadable PDF files with automatic SSRF validation.',
    defaultFrom: 'HTML',
    defaultTo: 'PDF',
  },
  {
    path: '/apis/website-screenshot',
    section: 'Capture Websites',
    label: 'Website Screenshot API',
    title: 'Website Screenshot API | Convert Bytes',
    h1: 'Website Screenshot API',
    description:
      'Capture and render crisp PNG or JPG previews from web imports and document assets programmatically via POST /api/v2/jobs REST pipelines.',
    heroLead:
      'Automate raster PNG and JPG image generation from URL imports and vector/document sources.',
    defaultFrom: 'PDF',
    defaultTo: 'PNG',
  },
  {
    path: '/apis/compress-pdf',
    section: 'Optimize Files',
    label: 'PDF Rendering & Export API',
    title: 'PDF Rendering & Export API | Convert Bytes',
    h1: 'PDF Rendering & Export API',
    description:
      'Render PDF pages or export supported documents through REST v2 jobs. Dedicated PDF compression and size reduction are not guaranteed.',
    heroLead:
      'Use /api/v2/jobs to export supported documents to PDF or render PDF pages to images. This is not a dedicated PDF optimizer and output may not be smaller.',
    defaultFrom: 'DOCX',
    defaultTo: 'PDF',
  },
  {
    path: '/apis/compress-images',
    section: 'Optimize Files',
    label: 'Compress Images API',
    title: 'Compress Images API | Convert Bytes',
    h1: 'Compress Images API',
    description:
      'Batch resize images, re-encode to WEBP/AVIF, and strip EXIF metadata via Sharp & libvips programmatically using our REST conversion Jobs API.',
    heroLead:
      'Run high-speed WEBP, AVIF, PNG, and JPEG optimization workflows with exact quality and dimension flags.',
    defaultFrom: 'PNG',
    defaultTo: 'WEBP',
  },
  {
    path: '/apis/merge-pdf',
    section: 'Other APIs',
    label: 'Merge PDF API',
    title: 'Merge PDF API | Convert Bytes',
    h1: 'Merge PDF API',
    description:
      'POST 2 to 20 PDF files as multipart form data to /api/merge-pdf to combine them in submitted order into one PDF job with a temporary download link.',
    heroLead:
      'Send PDF files in the multipart files field to /api/merge-pdf. Encrypted or corrupt files may fail, and bookmarks, forms, signatures, and metadata may not carry over.',
    defaultFrom: 'PDF',
    defaultTo: 'ZIP',
  },
  {
    path: '/apis/thumbnails',
    section: 'Other APIs',
    label: 'Thumbnail API',
    title: 'Thumbnail Generation API | Convert Bytes',
    h1: 'Thumbnail API',
    description:
      'Create resized PNG, JPG, and WEBP raster exports from supported PDF, SVG, and image sources through POST /api/v2/jobs using width, height, and DPI options where available.',
    heroLead:
      'Export a resized raster image for thumbnail use and inspect page selection, dimensions, and transparency in the result before production use.',
    defaultFrom: 'SVG',
    defaultTo: 'PNG',
  },
  {
    path: '/apis/watermark',
    section: 'Other APIs',
    label: 'Image & Media Transforms API',
    title: 'Image & Media Transforms API | Convert Bytes',
    h1: 'Image & Media Transforms API',
    description:
      'Apply rotation, grayscale, quality, dimension, metadata, and format-transcoding options through POST /api/v2/jobs. Adding a watermark is not supported.',
    heroLead:
      'Pass image transform options such as rotation, grayscale, width, height, and quality inside JSON jobs.',
    defaultFrom: 'PNG',
    defaultTo: 'JPG',
  },
  {
    path: '/integrations',
    section: 'Integrations',
    label: 'No-Code Automation',
    title: 'Webhook & No-Code Integrations | Convert Bytes',
    h1: 'Automation & Integrations',
    description:
      'Connect POST /api/v2/jobs HTTP webhooks and standard JSON payloads directly with your Zapier, Make, n8n workflows, and cloud pipelines.',
    heroLead:
      'Connect standard HTTP POST /api/v2/jobs payloads directly to Zapier, Make, n8n, or backend queues.',
    defaultFrom: 'DOCX',
    defaultTo: 'PDF',
  },
  {
    path: '/mcp-server',
    section: 'Integrations',
    label: 'MCP Server',
    title: 'Model Context Protocol Tooling API | Convert Bytes',
    h1: 'Programmatic Tooling & REST Schema',
    description:
      'Discover structured JSON input/output schemas and conversion capabilities from our open /api/formats and /api/v2/jobs endpoints.',
    heroLead:
      'Inspect live conversion formats and trigger deterministic file conversion tasks over standard REST JSON.',
    defaultFrom: 'JSON',
    defaultTo: 'CSV',
  },
  {
    path: '/docs',
    section: 'Documentation',
    label: 'API Documentation',
    title: 'REST v2 API Documentation | Convert Bytes',
    h1: 'API Documentation',
    description:
      'Complete task schema, multipart file upload, import/url, and export/url API documentation for the live Convert Bytes REST v2 jobs endpoint.',
    heroLead:
      'Test live JSON requests and explore supported format parameters right inside the API Console.',
    defaultFrom: 'DOCX',
    defaultTo: 'PDF',
  },
  {
    path: '/docs/getting-started/quickstart-guide',
    section: 'Documentation',
    label: 'Quickstart Guide',
    title: 'API Quickstart Guide | Convert Bytes',
    h1: 'API Quickstart Guide',
    description:
      'Send your first import/url, convert, and export/url conversion job to POST /api/v2/jobs in under a minute with live interactive examples.',
    heroLead:
      'Follow a three-step task pipeline (import/url -> convert -> export/url) and run it live below.',
    defaultFrom: 'TXT',
    defaultTo: 'PDF',
  },
  {
    path: '/job-builder',
    section: 'Documentation',
    label: 'Job Builder',
    title: 'Interactive API Job Builder | Convert Bytes',
    h1: 'Interactive Job Builder',
    description:
      'Build a multi-task file-conversion API request, review its JSON payload, submit it to the Convert Bytes API, and inspect the response details.',
    heroLead:
      'Configure conversion formats, preview generated JSON requests, and execute real jobs live.',
    defaultFrom: 'DOCX',
    defaultTo: 'PDF',
  },
];

export type InfoRouteSlug =
  | 'pricing'
  | 'security'
  | 'api'
  | 'about'
  | 'blog'
  | 'privacy'
  | 'terms'
  | 'cookies'
  | 'dmca'
  | 'imprint'
  | 'contact'
  | 'status'
  | 'login'
  | 'register'
  | 'verifyEmail'
  | 'dashboard'
  | 'admin';

export interface InfoPageMeta {
  title: string;
  description: string;
  h1: string;
  heroLead: string;
}

const CATALOG_SUMMARY_SNAPSHOT = getCatalogSummary();

export const INFO_PAGE_META: Record<InfoRouteSlug, InfoPageMeta> = {
  pricing: {
    title: 'Pricing and Usage | Convert Bytes',
    description:
      'The public converter is currently available without a subscription and is supported by advertising. Browser conversion, server-upload limits, and API features vary by route.',
    h1: 'Pricing and Usage',
    heroLead:
      'The public converter is currently available without a subscription. Processing support, file-size limits, and account features vary by conversion route.',
  },
  security: {
    title: 'Security & File Isolation | Convert Bytes',
    description:
      'Learn when files are processed in your browser, when server upload requires approval, and how temporary server files and API download links are handled.',
    h1: 'Security & File Isolation',
    heroLead:
      'See how browser processing, approved server jobs, temporary file cleanup, remote URL checks, and API link expiry work.',
  },
  api: {
    title: 'File Conversion REST API (/v2/jobs) | Convert Bytes',
    description: `Automate import/url, convert, and export/url pipelines across ${CATALOG_SUMMARY_SNAPSHOT.convertibleSourceFormatsCount} supported source formats (${CATALOG_SUMMARY_SNAPSHOT.totalCatalogedFormats} cataloged entries) via POST /api/v2/jobs.`,
    h1: 'File Conversion API',
    heroLead: `Automate import, convert, and export pipelines across ${CATALOG_SUMMARY_SNAPSHOT.convertibleSourceFormatsCount} supported source formats via REST v2 POST /api/v2/jobs.`,
  },
  about: {
    title: 'About Convert Bytes | Convert Bytes',
    description:
      'Convert Bytes is an independent, ad-supported file converter with format guides, browser conversion for supported pairs, approved server jobs, and a REST API.',
    h1: 'About Convert Bytes',
    heroLead: `Independent open-engine conversion workspace supporting ${CATALOG_SUMMARY_SNAPSHOT.uniqueFormatsCount} unique formats (${CATALOG_SUMMARY_SNAPSHOT.convertibleSourceFormatsCount} supported source formats across 11 categories).`,
  },
  blog: {
    title: 'Format Conversion Guides & Technical Blog | Convert Bytes',
    description:
      'Practical file-format guides covering compatibility, conversion trade-offs, and workflows for supported formats.',
    h1: 'Format Conversion Guides & Technical Blog',
    heroLead:
      'Practical format comparisons, encoding trade-offs, and step-by-step workflows for supported conversion routes.',
  },
  privacy: {
    title: 'Privacy Policy | Convert Bytes',
    description:
      'Learn when files are processed in your browser, when an upload requires approval, and how temporary server files and API download links are handled.',
    h1: 'Privacy Policy',
    heroLead:
      'Learn how browser processing, approved server jobs, temporary file cleanup, and API download-link expiry work.',
  },
  terms: {
    title: 'Terms of Service | Convert Bytes',
    description:
      'Usage terms, configurable upload size limits and automatic file retention, plus REST API rules for the Convert Bytes file converter at ConvertB.com.',
    h1: 'Terms of Service',
    heroLead:
      'Usage rules, upload size boundaries, automatic file-retention settings, and REST v2 Jobs API guidelines for Convert Bytes.',
  },
  cookies: {
    title: 'Cookie Policy | Convert Bytes',
    description:
      'Review essential browser storage, Google Fonts requests, and Google AdSense cookies and identifiers used on eligible public pages of ConvertB.com.',
    h1: 'Cookie Policy',
    heroLead:
      'Review browser storage used by Convert Bytes and how Google AdSense and other providers may use cookies and similar identifiers.',
  },
  dmca: {
    title: 'DMCA & Copyright Policy | Convert Bytes',
    description:
      'Copyright compliance notice, DMCA takedown instructions, and information about automatic file cleanup for Convert Bytes.',
    h1: 'DMCA & Copyright Policy',
    heroLead:
      'Copyright compliance notice, DMCA takedown procedures, and information about automatic file cleanup.',
  },
  imprint: {
    title: 'Imprint & Operator Notice | Convert Bytes',
    description:
      'Independent operator disclosure, open-engine service scope, and support contact details for Convert Bytes (www.convertb.com).',
    h1: 'Imprint & Independent Operator Notice',
    heroLead:
      'Independent operator disclosure, domain ownership, and support contact details for Convert Bytes (www.convertb.com).',
  },
  contact: {
    title: 'Contact Support | Convert Bytes',
    description:
      'Email support@convertb.com or use the Convert Bytes contact form for conversion questions, bug reports, API inquiries, privacy requests, and copyright notices.',
    h1: 'Contact Support',
    heroLead:
      'Submit bug reports, conversion questions, API inquiries, or copyright notices directly to Convert Bytes support.',
  },
  status: {
    title: 'Conversion Engine Status | Convert Bytes',
    description:
      'Check the live API health endpoint and runtime probes for FFmpeg and Sharp, plus configuration status for other conversion dependencies.',
    h1: 'Conversion Engine Status',
    heroLead:
      'See live runtime checks separately from configured libraries. Verify support for a specific file pair with a conversion test.',
  },
  login: {
    title: 'Sign In to Account | Convert Bytes',
    description:
      'Sign in to manage device-only conversion presets and use optional server-side API and webhook tools. Personal conversion history is not stored.',
    h1: 'Sign In to Convert Bytes',
    heroLead:
      'Sign in to access presets saved in this browser and optional API and webhook tools.',
  },
  register: {
    title: 'Create Free Account | Convert Bytes',
    description:
      'Create a free Convert Bytes account to use device-only presets and optional server-side API and webhook tools. Personal conversion history is not stored.',
    h1: 'Create Free Convert Bytes Account',
    heroLead:
      'Create a free account to use local conversion shortcuts and optional API and webhook features.',
  },
  verifyEmail: {
    title: 'Verify Your Email | Convert Bytes',
    description:
      'Confirm your email address using the verification link or 6-digit code sent to your inbox before opening your free Convert Bytes Dashboard.',
    h1: 'Verify Your Email Address',
    heroLead:
      'Confirm your 6-digit verification code or email link to activate your free Convert Bytes Dashboard.',
  },
  dashboard: {
    title: 'Account Dashboard | Convert Bytes',
    description:
      'Manage account settings, API credentials, saved preferences, and available developer features from your Convert Bytes workspace.',
    h1: 'Workspace Account Dashboard',
    heroLead:
      'Inspect your recent conversion history, saved format presets, webhook endpoints, and workspace API keys.',
  },
  admin: {
    title: 'Admin Console | Convert Bytes',
    description:
      'Restricted platform administration workspace for managing users, roles, conversion queues, Supabase Auth directory, and runtime limits.',
    h1: 'Platform Admin Console',
    heroLead:
      'Restricted administration workspace for platform operations, user directory management, and runtime monitoring.',
  },
};

export const PUBLIC_PAGE_H1_MAP = {
  '/pricing': INFO_PAGE_META.pricing.h1,
  '/about': INFO_PAGE_META.about.h1,
  '/security': INFO_PAGE_META.security.h1,
  '/privacy': INFO_PAGE_META.privacy.h1,
  '/terms': INFO_PAGE_META.terms.h1,
  '/cookies': INFO_PAGE_META.cookies.h1,
  '/dmca': INFO_PAGE_META.dmca.h1,
  '/contact': INFO_PAGE_META.contact.h1,
  '/status': INFO_PAGE_META.status.h1,
  '/blog': INFO_PAGE_META.blog.h1,
  '/api': INFO_PAGE_META.api.h1,
} as const satisfies Record<string, string>;

export function getInfoPageMeta(page: InfoRouteSlug, apiPage?: ApiPageRouteMeta): InfoPageMeta {
  if (apiPage) {
    return {
      title: apiPage.title,
      description: apiPage.description,
      h1: apiPage.h1,
      heroLead: apiPage.heroLead,
    };
  }
  return INFO_PAGE_META[page];
}

export const INFO_ROUTE_PATHS: Record<InfoRouteSlug, string> = {
  pricing: '/pricing',
  security: '/security',
  api: '/apis/file-conversion',
  about: '/about',
  blog: '/blog',
  privacy: '/privacy',
  terms: '/terms',
  cookies: '/cookies',
  dmca: '/dmca',
  imprint: '/about#imprint',
  contact: '/contact',
  status: '/status',
  login: '/login',
  register: '/register',
  verifyEmail: '/verify-email',
  dashboard: '/dashboard',
  admin: '/admin',
};

export type ResolvedAppRoute =
  | { kind: 'home'; path: '/'; defaultFrom: 'PDF'; defaultTo: 'JPG'; isFallback?: boolean; searchQuery?: string }
  | { kind: 'pair'; path: string; from: string; to: string; fromEntry?: FormatEntry; toEntry?: FormatEntry; directSupported?: boolean }
  | { kind: 'format'; path: string; ext: string; entry: FormatEntry; defaultFrom: string; defaultTo: string }
  | { kind: 'category'; path: string; category: CategoryRouteMeta; defaultFrom: string; defaultTo: string }
  | { kind: 'tool'; path: string; tool: ToolRouteMeta; defaultFrom: string; defaultTo: string }
  | {
      kind: 'info';
      path: string;
      page: InfoRouteSlug;
      modal?: ActiveModalType;
      scrollTarget?: string;
      apiPage?: ApiPageRouteMeta;
    }
  | { kind: 'blogArticle'; path: string; articleId: string; article: BlogPost; page: 'blog' }
  | { kind: 'blogPairArticle'; path: string; from: string; to: string; page: 'blog' };

export interface SeoHowToStep {
  name: string;
  text: string;
}

export interface SeoFaqItem {
  question: string;
  answer: string;
}

export function validateJsonLd(obj: unknown): boolean {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    console.error('JSON-LD validation failed: Object is null, an array, or not an object', obj);
    return false;
  }

  const record = obj as Record<string, unknown>;
  const context = record['@context'];
  const schemaType = record['@type'];
  if (
    typeof context !== 'string' ||
    context.trim().length === 0 ||
    typeof schemaType !== 'string' ||
    schemaType.trim().length === 0
  ) {
    console.error('JSON-LD validation failed: Missing @context or @type', obj);
    return false;
  }

  if (schemaType === 'FAQPage') {
    const mainEntity = record['mainEntity'];
    if (!Array.isArray(mainEntity) || mainEntity.length === 0) {
      console.error('FAQPage JSON-LD validation failed: mainEntity array is missing or empty', obj);
      return false;
    }
    for (const q of mainEntity) {
      if (!q || typeof q !== 'object' || Array.isArray(q)) {
        console.error('FAQPage JSON-LD validation failed: Invalid Question entity', q);
        return false;
      }
      const qRec = q as Record<string, unknown>;
      if (
        qRec['@type'] !== 'Question' ||
        typeof qRec['name'] !== 'string' ||
        qRec['name'].trim().length === 0 ||
        !Object.prototype.hasOwnProperty.call(qRec, 'acceptedAnswer')
      ) {
        console.error('FAQPage JSON-LD validation failed: Invalid Question entity', q);
        return false;
      }
      const ans = qRec['acceptedAnswer'];
      if (!ans || typeof ans !== 'object' || Array.isArray(ans)) {
        console.error('FAQPage JSON-LD validation failed: Invalid Answer entity', ans);
        return false;
      }
      const ansRec = ans as Record<string, unknown>;
      if (
        ansRec['@type'] !== 'Answer' ||
        typeof ansRec['text'] !== 'string' ||
        ansRec['text'].trim().length === 0
      ) {
        console.error('FAQPage JSON-LD validation failed: Invalid Answer entity', ans);
        return false;
      }
    }
  } else if (schemaType === 'BreadcrumbList') {
    if (!Array.isArray(record['itemListElement']) || record['itemListElement'].length === 0) {
      console.error('BreadcrumbList JSON-LD validation failed: itemListElement array is missing or empty', obj);
      return false;
    }
  } else if (schemaType === 'HowTo') {
    if (
      typeof record['name'] !== 'string' ||
      record['name'].trim().length === 0 ||
      !Array.isArray(record['step']) ||
      record['step'].length === 0
    ) {
      console.error('HowTo JSON-LD validation failed: Missing name or non-empty step array', obj);
      return false;
    }
  } else if (schemaType === 'BlogPosting') {
    if (typeof record['headline'] !== 'string' || record['headline'].trim().length === 0) {
      console.error('BlogPosting JSON-LD validation failed: Missing headline', obj);
      return false;
    }
  } else if (
    schemaType === 'WebApplication' ||
    schemaType === 'Organization' ||
    schemaType === 'WebSite' ||
    schemaType === 'ItemList' ||
    schemaType === 'WebPage' ||
    schemaType === 'AboutPage' ||
    schemaType === 'ContactPage'
  ) {
    if (typeof record['name'] !== 'string' || record['name'].trim().length === 0) {
      console.error(`${schemaType} JSON-LD validation failed: Missing name`, obj);
      return false;
    }
  }

  return true;
}

export function buildFaqPageJsonLd(faqItems: SeoFaqItem[]): Record<string, unknown> | null {
  if (!faqItems || faqItems.length === 0) {
    return null;
  }
  const obj = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
  if (!validateJsonLd(obj)) {
    return null;
  }
  return obj;
}

export interface SeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogUrl: string;
  ogType: 'website' | 'article';
  ogImageUrl?: string;
  ogSiteName: string;
  twitterCard: 'summary_large_image';
  twitterTitle: string;
  twitterDescription: string;
  keywords?: string[];
  h1: string;
  heroLead: string;
  howToTitle: string;
  howToSteps: SeoHowToStep[];
  faqTitle: string;
  faqItems: SeoFaqItem[];
  jsonLd: Array<Record<string, unknown>>;
  robots?: string;
}

export function getCategorySlug(id: FormatCategoryId): string {
  return CATEGORY_CONVERTER_ROUTES.find((c) => c.id === id)?.slug ?? 'document-converter';
}

export function getCategoryRouteMeta(id: FormatCategoryId): CategoryRouteMeta {
  return CATEGORY_CONVERTER_ROUTES.find((c) => c.id === id) ?? CATEGORY_CONVERTER_ROUTES[0];
}

export function getFormatPath(ext: string): string {
  return `/${normalizeExtension(ext).toLowerCase()}-converter`;
}

export function getPairPath(from: string, to: string): string {
  return `/${normalizeExtension(from).toLowerCase()}-to-${normalizeExtension(to).toLowerCase()}`;
}

export function resolveAppRoute(pathname: string, search = '', hash = ''): ResolvedAppRoute {
  let searchQuery = '';
  try {
    const params = new URLSearchParams(search);
    const qFrom = params.get('from');
    const qTo = params.get('to');
    searchQuery = (params.get('q') || '').trim();
    if (qFrom && qTo) {
      const from = normalizeExtension(qFrom);
      const to = normalizeExtension(qTo);
      if (isConversionSupported(from, to)) {
        return {
          kind: 'pair',
          path: getPairPath(from, to),
          from,
          to,
          fromEntry: getResolvedFormatEntry(from),
          toEntry: getResolvedFormatEntry(to),
          directSupported: true,
        };
      }
    }
  } catch {
    // ignore malformed query strings
  }

  const rawHashFromPath = pathname.includes('#') ? pathname.slice(pathname.indexOf('#')) : '';
  const cleanHash = (hash || rawHashFromPath).replace(/^#/, '').trim().toLowerCase();
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  if (lower === '/') {
    return {
      kind: 'home',
      path: '/',
      defaultFrom: 'PDF',
      defaultTo: 'JPG',
      ...(searchQuery ? { searchQuery } : {}),
    };
  }

  // Dedicated tool pages (/save-website-pdf, /compress-pdf, /compress-png, ...)
  const toolMatch = TOOL_ROUTES.find((t) => t.path === lower);
  if (toolMatch) {
    return {
      kind: 'tool',
      path: toolMatch.path,
      tool: toolMatch,
      defaultFrom: toolMatch.defaultFrom,
      defaultTo: toolMatch.defaultTo,
    };
  }

  // Dedicated API, integration, and docs routes (/apis/*, /integrations, /mcp-server, /docs*, /job-builder)
  const apiMatch = API_PAGE_ROUTES.find((a) => a.path === lower);
  if (apiMatch) {
    return {
      kind: 'info',
      path: apiMatch.path,
      page: 'api',
      modal: 'api',
      apiPage: apiMatch,
    };
  }

  // Pair route: /:from-to-:to or /convert/:from-to-:to
  const pairMatch = lower.match(/^(?:\/convert)?\/([a-z0-9]+(?:\.[a-z0-9]+)*)-to-([a-z0-9]+(?:\.[a-z0-9]+)*)$/);
  if (pairMatch) {
    const from = normalizeExtension(pairMatch[1]);
    const to = normalizeExtension(pairMatch[2]);
    const fromEntry = getResolvedFormatEntry(from);
    const toEntry = getResolvedFormatEntry(to);
    const directSupported = isConversionSupported(from, to);
    if (from !== to && ((fromEntry && toEntry) || directSupported)) {
      return {
        kind: 'pair',
        path: getPairPath(from, to),
        from,
        to,
        fromEntry,
        toEntry,
        directSupported,
      };
    }
  }

  // Category converter route: /document-converter, /image-converter, ...
  const slug = lower.replace(/^\//, '');
  const cat = CATEGORY_CONVERTER_ROUTES.find((c) => c.slug === slug);
  if (cat) {
    return {
      kind: 'category',
      path: `/${cat.slug}`,
      category: cat,
      defaultFrom: cat.defaultFrom,
      defaultTo: cat.defaultTo,
    };
  }

  // Alias route /to-mp4 resolving to canonical /mp4-converter with MOV -> MP4 pre-selected
  if (lower === '/to-mp4') {
    const mp4Entry = getResolvedFormatEntry('MP4');
    if (mp4Entry) {
      return {
        kind: 'format',
        path: '/mp4-converter',
        ext: 'MP4',
        entry: mp4Entry,
        defaultFrom: 'MOV',
        defaultTo: 'MP4',
      };
    }
  }

  // Single format converter route: /pdf-converter, /docx-converter, /ttf-converter, ...
  const fmtMatch = slug.match(/^([a-z0-9]+(?:\.[a-z0-9]+)*)-converter$/);
  if (fmtMatch) {
    const ext = normalizeExtension(fmtMatch[1]);
    const entry = getResolvedFormatEntry(ext);
    if (entry) {
      const defaultFrom = entry.targets.length > 0 ? entry.ext : 'DOCX';
      const defaultTo = entry.targets.length > 0 ? getDefaultTargetForSource(entry.ext) : 'PDF';
      return {
        kind: 'format',
        path: getFormatPath(entry.ext),
        ext: entry.ext,
        entry,
        defaultFrom,
        defaultTo,
      };
    }
  }

  // Info & public utility paths
  if (lower === '/pricing') return { kind: 'info', path: '/pricing', page: 'pricing' };
  if (lower === '/security') return { kind: 'info', path: '/security', page: 'security' };
  if (lower === '/api') {
    return { kind: 'info', path: '/apis/file-conversion', page: 'api', apiPage: API_PAGE_ROUTES[0] };
  }
  if (lower === '/about' || lower === '/about-us') {
    if (cleanHash === 'imprint') {
      return { kind: 'info', path: '/about#imprint', page: 'imprint', scrollTarget: 'imprint' };
    }
    return { kind: 'info', path: '/about', page: 'about' };
  }
  if (lower === '/imprint') {
    return { kind: 'info', path: '/imprint', page: 'imprint', scrollTarget: 'imprint' };
  }
  if (lower === '/blog') return { kind: 'info', path: '/blog', page: 'blog' };
  if (lower.startsWith('/blog/')) {
    const slug = lower.slice(6).split('/')[0]?.trim();
    const article = BLOG_POSTS.find((p) => p.id === slug || p.slug === slug);
    if (article) {
      return { kind: 'blogArticle', path: `/blog/${article.id}`, articleId: article.id, article, page: 'blog' };
    }
    const pairMatch = slug.match(/^([a-z0-9]+(?:\.[a-z0-9]+)*)-to-([a-z0-9]+(?:\.[a-z0-9]+)*)$/);
    if (pairMatch) {
      const from = normalizeExtension(pairMatch[1]);
      const to = normalizeExtension(pairMatch[2]);
      const fromEntry = getResolvedFormatEntry(from);
      const toEntry = getResolvedFormatEntry(to);
      if (from !== to && (isConversionSupported(from, to) || (fromEntry && toEntry))) {
        return {
          kind: 'blogPairArticle',
          path: `/blog/${from.toLowerCase()}-to-${to.toLowerCase()}`,
          from,
          to,
          page: 'blog',
        };
      }
    }
    return { kind: 'info', path: '/blog', page: 'blog' };
  }
  if (lower === '/privacy' || lower === '/privacy-policy') return { kind: 'info', path: '/privacy', page: 'privacy' };
  if (lower === '/terms' || lower === '/terms-of-service') return { kind: 'info', path: '/terms', page: 'terms' };
  if (lower === '/cookies' || lower === '/cookie-policy') return { kind: 'info', path: '/cookies', page: 'cookies' };
  if (lower === '/dmca' || lower === '/copyright') return { kind: 'info', path: '/dmca', page: 'dmca' };
  if (lower === '/contact' || lower === '/contact-us') return { kind: 'info', path: '/contact', page: 'contact' };
  if (lower === '/status') return { kind: 'info', path: '/status', page: 'status' };
  if (lower === '/login') return { kind: 'info', path: '/login', page: 'login' };
  if (lower === '/register') return { kind: 'info', path: '/register', page: 'register' };
  if (lower === '/verify-email') return { kind: 'info', path: '/verify-email', page: 'verifyEmail' };
  if (lower === '/dashboard' || lower.startsWith('/dashboard/')) {
    return { kind: 'info', path: '/dashboard', page: 'dashboard' };
  }
  if (lower === '/admin' || lower.startsWith('/admin/')) {
    return { kind: 'info', path: '/admin', page: 'admin' };
  }

  return { kind: 'home', path: '/', defaultFrom: 'PDF', defaultTo: 'JPG', isFallback: true };
}

export function getCanonicalPairRedirectPath(pathname: string, search = ''): string | null {
  if (!/^(?:\/convert)?\/[a-z0-9]+(?:\.[a-z0-9]+)*-to-[a-z0-9]+(?:\.[a-z0-9]+)*\/?$/i.test(pathname)) {
    return null;
  }

  const route = resolveAppRoute(pathname, search);
  if (route.kind !== 'pair' || pathname === route.path) {
    return null;
  }

  const normalizedSearch = search ? (search.startsWith('?') ? search : `?${search}`) : '';
  return `${route.path}${normalizedSearch}`;
}

function clampDescription(text: string): string {
  if (text.length < 120) {
    const padded = `${text} Free on ConvertB.com, no sign-up needed.`;
    if (padded.length <= 160) return padded;
  }
  if (text.length <= 160) return text;
  const truncated = text.slice(0, 157);
  const lastWordBoundary = truncated.lastIndexOf(' ');
  const excerpt = lastWordBoundary > 120 ? truncated.slice(0, lastWordBoundary) : truncated;
  return `${excerpt.trimEnd()}...`;
}

function parseBlogDateToIso(dateStr: string): string {
  const parsed = new Date(`${dateStr} 12:00:00 GMT`);
  return Number.isNaN(parsed.getTime()) ? '2026-11-22' : parsed.toISOString().slice(0, 10);
}

export function buildSeoMetadata(route: ResolvedAppRoute, origin = BRAND_SITE_URL): SeoMetadata {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const canonicalPath = route.path.split('#')[0] || '/';
  const canonicalUrl = `${cleanOrigin}${canonicalPath}`;

  const catalogStats = getCatalogSummary();

  let title = 'ConvertB.com | Convert Bytes Online File Converter';
  let description =
    'ConvertB.com is the official home of Convert Bytes, a free file converter for documents, images, audio, video and archives, with browser conversion.';
  let h1 = 'Convert Bytes File Converter';
  let heroLead =
    'Welcome to ConvertB.com, the official Convert Bytes converter. Choose a file to see compatible output formats. Selected formats run in your browser; server processing starts only after you approve an upload.';
  let ogType: 'website' | 'article' = 'website';
  let ogImageUrl = `${cleanOrigin}/og-image.png`;
  let keywords: string[] | undefined;

  const breadcrumbs: Array<{ name: string; item: string }> = [
    { name: 'Convert Bytes', item: `${cleanOrigin}/` },
  ];

  const PAIR_SEO_OVERRIDES: Record<string, { title: string; h1: string; description: string; heroLead: string }> = {
    'PNG->JPG': {
      title: 'PNG to JPG Converter Online Free | Convert Bytes',
      h1: 'PNG to JPG Converter',
      description: 'Convert PNG images to smaller JPG files online. Choose JPEG quality and dimensions; JPG is lossy and cannot keep transparent pixels.',
      heroLead: 'Turn PNG graphics and photos into widely compatible JPG images. Set the output quality and size, and check the flattened background before downloading.',
    },
    'MKV->MP4': {
      title: 'MKV to MP4 Converter Online Free | Convert Bytes',
      h1: 'MKV to MP4 Converter',
      description: 'Convert MKV videos to MP4 for broader device and browser playback. Export H.264/AAC with adjustable resolution, frame rate, and compression.',
      heroLead: 'Make MKV recordings easier to play in common apps by encoding MP4 video with H.264 and AAC. Lower the resolution or adjust compression to reduce file size.',
    },
    'AVI->MP4': {
      title: 'AVI to MP4 Converter Online Free | Convert Bytes',
      h1: 'AVI to MP4 Converter',
      description: 'Convert AVI videos to MP4 for playback on newer devices. Choose output resolution, frame rate, and compression settings before downloading.',
      heroLead: 'Convert AVI clips into MP4 video with H.264 and AAC for wider playback support. Re-encoding can change quality, so preview the result before keeping it.',
    },
    'FLAC->MP3': {
      title: 'FLAC to MP3 Converter Online Free | Convert Bytes',
      h1: 'FLAC to MP3 Converter',
      description: 'Convert lossless FLAC audio to compact MP3 files for wider playback support. Choose a bitrate to balance file size and sound quality.',
      heroLead: 'Create smaller MP3 copies from FLAC tracks for phones, players, and sharing. MP3 is lossy; keep the FLAC original if you need a lossless archive.',
    },
    'SVG->PNG': {
      title: 'SVG to PNG Converter Online Free | Convert Bytes',
      h1: 'SVG to PNG Converter',
      description: 'Rasterize SVG graphics as PNG images with adjustable dimensions and DPI. PNG supports transparency for logos, icons, and web graphics.',
      heroLead: 'Export scalable SVG artwork as a PNG at a chosen size. PNG can keep transparent areas, while raster output has a fixed pixel resolution.',
    },
    'PDF->TXT': {
      title: 'PDF to Text Converter Online Free | Convert Bytes',
      h1: 'PDF to TXT Converter',
      description: 'Extract selectable text from PDF files into plain TXT for editing and search. Scanned pages without a text layer need OCR before extraction.',
      heroLead: 'Turn searchable PDF text into a plain text file. This extracts existing text; it does not recognize words from scanned page images.',
    },
    'CSV->XLSX': {
      title: 'CSV to Excel Converter Online Free | Convert Bytes',
      h1: 'CSV to XLSX Converter',
      description: 'Convert CSV rows into an Excel XLSX worksheet for sorting, filtering, and spreadsheet workflows. CSV data does not include the original formulas or styling.',
      heroLead: 'Open comma-separated data as an XLSX workbook. Review dates, leading zeros, and columns after conversion because CSV stores plain values rather than spreadsheet formatting.',
    },
    'XLSX->CSV': {
      title: 'Excel to CSV Converter Online Free | Convert Bytes',
      h1: 'XLSX to CSV Converter',
      description: 'Export the first worksheet of an XLSX workbook to plain CSV for data tools and imports. CSV keeps cell values, not workbook styling, charts, or formulas.',
      heroLead: 'Create a plain CSV from the first worksheet in an Excel file. Check the exported rows and delimiters; a CSV file cannot retain workbook formatting or multiple sheets.',
    },
    'HTML->PDF': {
      title: 'HTML to PDF Converter Online Free | Convert Bytes',
      h1: 'HTML to PDF Converter',
      description: 'Convert HTML documents to paginated PDF files for sharing and printing. The export focuses on extracted text; complex CSS and page layout may change.',
      heroLead: 'Create a simple, paginated PDF from the text in an HTML document. Complex web styling, scripts, and exact page layout are not reproduced.',
    },
    'OGG->MP3': {
      title: 'OGG to MP3 Converter Online Free | Convert Bytes',
      h1: 'OGG to MP3 Converter',
      description: 'Convert OGG audio to MP3 for wider device and app support. Set the output bitrate and sample rate; re-encoding cannot restore lost audio detail.',
      heroLead: 'Make OGG audio playable in more apps by exporting an MP3 copy. Both formats may use lossy compression, so keep the source if its original quality matters.',
    },
    'AAC->MP3': {
      title: 'AAC to MP3 Converter Online Free | Convert Bytes',
      h1: 'AAC to MP3 Converter',
      description: 'Convert AAC audio to MP3 for compatibility with more players. Choose bitrate and sample rate; converting between lossy formats can reduce quality.',
      heroLead: 'Export AAC recordings as MP3 for broader player support. Re-encoding can add quality loss and cannot recover details already removed from the source.',
    },
    'CAF->MP3': {
      title: 'CAF to MP3 Converter for Apple Audio | Convert Bytes',
      h1: 'CAF to MP3 Converter',
      description: 'Convert a CAF recording from Apple software to MP3 for playback on Windows or Android. Set the MP3 bitrate and download a copy without signing up.',
      heroLead: 'Make a CAF recording easier to play and share outside Apple apps. Choose an MP3 bitrate and keep the CAF file if you need the original audio.',
    },
    'M4A->WAV': {
      title: 'M4A to WAV Converter for Audio Editing | Convert Bytes',
      h1: 'M4A to WAV Converter',
      description: 'Convert M4A recordings to WAV for audio editing. Set the sample rate and choose mono or stereo output, then download without creating an account.',
      heroLead: 'Export your M4A recording as a WAV file for editing in an app that expects PCM audio. WAV can take more space and cannot restore detail lost in the source.',
    },
    'AVIF->JPG': {"title":"AVIF to JPG Converter Online Free | Convert Bytes","h1":"AVIF to JPG Converter","description":"Convert AVIF images to JPG for easier sharing and compatibility. Adjust JPEG quality and dimensions, then download without a watermark.","heroLead":"Turn AVIF images into widely compatible JPEG photos. Choose the output quality and size before converting; JPG uses lossy compression and does not support transparency."},
    'AVIF->PNG': {"title":"AVIF to PNG Converter Online Free | Convert Bytes","h1":"AVIF to PNG Converter","description":"Convert AVIF images to PNG for editing and sharing. Create lossless PNG output from decoded images with optional resizing and rotation.","heroLead":"Convert AVIF images into PNG for editing, graphics and wider compatibility. PNG uses lossless compression of the decoded pixels, although the output file may be larger than the AVIF original."},
    'M4A->MP3': {"title":"M4A to MP3 Converter Online Free | Convert Bytes","h1":"M4A to MP3 Converter","description":"Convert M4A audio to MP3 for wider playback compatibility. Choose bitrate, sample rate, mono or stereo, and trim the audio if needed.","heroLead":"Convert M4A recordings and music into widely playable MP3 files. Adjust bitrate, sample rate and channels, or trim the clip before conversion. Re-encoding cannot recover quality already lost."},
    'WEBM->MP4': {"title":"WebM to MP4 Converter Online Free | Convert Bytes","h1":"WebM to MP4 Converter","description":"Convert WebM video to MP4 for sharing and playback. Choose resolution, frame rate, codec and compression settings before downloading.","heroLead":"Convert WebM recordings to MP4 for broader device and app compatibility. Use H.264 for common playback support and adjust resolution, frame rate or compression to balance file size and quality."},
    'OPUS->MP3': {"title":"Opus to MP3 Converter Online Free | Convert Bytes","h1":"Opus to MP3 Converter","description":"Convert Opus audio to MP3 for playback in more apps and devices. Adjust bitrate, sample rate and audio channels, or trim a recording before export.","heroLead":"Convert Opus audio recordings to MP3 for broader player compatibility. Both codecs can be lossy, so select an appropriate output bitrate rather than expecting lost audio detail to be restored."},
    'FLAC->WAV': {"title":"FLAC to WAV Converter Online Free | Convert Bytes","h1":"FLAC to WAV Converter","description":"Convert FLAC audio to PCM WAV for editing or playback. Choose the sample rate and audio channels to suit your editing project.","heroLead":"Decode FLAC audio to WAV for audio editors and players that require PCM. WAV files are usually larger; sample rate, channels and bit depth determine the output."},
    'JSON->CSV': {"title":"JSON to CSV Converter Online Free | Convert Bytes","h1":"JSON to CSV Converter","description":"Convert structured JSON records into CSV columns for Excel, spreadsheets and data analysis. Inspect the output before importing complex nested objects.","heroLead":"Turn JSON records into a CSV table for spreadsheet workflows. CSV is flat, so check nested objects, arrays, missing fields and column names before using the exported data."},
    'ICO->PNG': {"title":"ICO to PNG Converter Online Free | Convert Bytes","h1":"ICO to PNG Converter","description":"Convert Windows ICO icons to PNG images for graphics workflows. Review the output dimensions and transparency after conversion.","heroLead":"Export ICO icons to PNG for use in graphics editors and websites. ICO containers can contain several resolutions, so inspect the resulting PNG size before using it."},
    'TIFF->PNG': {"title":"TIFF to PNG Converter Online Free | Convert Bytes","h1":"TIFF to PNG Converter","description":"Convert TIFF images to PNG for viewing and editing in common applications. Inspect output dimensions, colors and page selection for multipage TIFFs.","heroLead":"Convert TIFF graphics and scans into PNG images. TIFF may contain multiple pages or specialized color data, so check the resulting image before relying on it for archival work."},
    'MD->PDF': {"title":"Markdown to PDF Converter Online Free | Convert Bytes","h1":"Markdown to PDF Converter","description":"Convert Markdown (.md) documents to PDF for reading, printing and sharing. Select A4, Letter or Legal page size and review the result.","heroLead":"Convert Markdown files to PDF for sharing and printing. Choose the page size and review the generated document; advanced styling and extensions may render differently from your Markdown editor."},
    'EPUB->PDF': {"title":"EPUB to PDF Converter Online Free | Convert Bytes","h1":"EPUB to PDF Converter","description":"Convert supported unencrypted EPUB e-books to PDF for fixed-page reading and printing. Review layout and page breaks in the exported document.","heroLead":"Convert supported unencrypted EPUB files into PDF documents for fixed-page reading. EPUB content normally reflows to the screen; PDF uses fixed pages, so layout may change."},
    'PDF->DOCX': {
      title: 'PDF to Word Converter Online Free | Convert Bytes',
      h1: 'PDF to Word Converter (PDF to DOCX)',
      description:
        'Convert selectable text in PDF files into editable Word DOCX documents online. Scanned PDFs need OCR first, and complex page layouts may change during export.',
      heroLead:
        'Extract selectable PDF text into DOCX paragraphs for editing. The export does not recreate the original page layout, and image-only scans need OCR before conversion.',
    },
    'DOCX->PDF': {
      title: 'Word to PDF Converter Online Free | Convert Bytes',
      h1: 'Word to PDF Converter (DOCX to PDF)',
      description:
        'Convert Word DOCX text to paginated PDF online. Complex layouts, images, and styles may change, so review the exported pages before sharing.',
      heroLead:
        'Export the text from a DOCX document to a portable PDF for sharing and printing. Review the result because the conversion may not preserve the original Word layout.',
    },
    'WAV->MP3': {
      title: 'WAV to MP3 Converter Online Free | Convert Bytes',
      h1: 'WAV to MP3 Converter',
      description:
        'Convert large WAV audio files to compact MP3 online free. Choose audio bitrate and sample rate to create widely compatible MP3 tracks.',
      heroLead:
        'Convert uncompressed WAV audio into smaller MP3 files with adjustable bitrate and sample-rate options.',
    },
    'JPG->PNG': {
      title: 'JPG to PNG Converter Online Free | Convert Bytes',
      h1: 'JPG to PNG Converter',
      description:
        'Convert JPG images to PNG online free. Create lossless PNG files from JPEG photos for editing, sharing, and graphics workflows with Convert Bytes.',
      heroLead:
        'Turn JPG photos into PNG images online with isolated processing. Upload your JPEG, convert it, and download the PNG result.',
    },
    'MP3->MP4': {
      title: 'Convert Bytes MP3 to MP4 Converter — Free Audio to Video',
      h1: 'MP3 to MP4 Converter',
      description:
        'Convert MP3 audio to MP4 video online free. Adjust the available output settings, then review playback, codec support and file size before sharing.',
      heroLead:
        'Convert MP3 audio to MP4 video using the available processing route. Playback support depends on the output codec and device.',
    },
    'MOV->MP4': {
      title: 'Convert Bytes MOV to MP4 Converter — Free H.264 Video',
      h1: 'MOV to MP4 Converter',
      description:
        'Convert QuickTime MOV videos to MP4 using the available processing route and video options. Review the result on the target device.',
      heroLead:
        'Convert MOV recordings to MP4 using available settings. Codecs and file size may change during conversion.',
    },
    'PDF->JPG': {
      title: 'Convert Bytes PDF to JPG Converter — Free High-DPI Export',
      h1: 'PDF to JPG Converter',
      description:
        'Render every page of a PDF to crisp JPG images free with Convert Bytes PDF to JPG converter. Pick 72, 150, or 300 DPI and export clean files or ZIP.',
      heroLead:
        'Turn single or multi-page PDF files into sharp JPG images using Convert Bytes PDF to JPG converter with selectable 72, 150, or 300 DPI rendering.',
    },
    'MP4->MP3': {
      title: 'MP4 to MP3 Converter Online Free | Convert Bytes',
      h1: 'MP4 to MP3 Converter',
      description:
        'Extract crisp stereo MP3 audio from MP4 video files online free. Pick 96k to 320k bitrate and 44.1/48 kHz sample rates via bundled FFmpeg.',
      heroLead:
        'Convert MP4 to MP3 online in seconds — extract high-bitrate stereo audio from video clips with selectable 128k–320k MP3 quality.',
    },
    'WEBP->PNG': {
      title: 'WEBP to PNG Converter Online Free | Convert Bytes',
      h1: 'WEBP to PNG Converter',
      description:
        'Convert WEBP images to PNG online in your browser. Keep transparency when it is present in the source, resize the image, and download a PNG for editors that need it.',
      heroLead:
        'Convert WEBP images to PNG for editors and apps that need PNG files. PNG encodes the decoded pixels losslessly, but it cannot restore detail already lost in a lossy WEBP source.',
    },
    'PNG->WEBP': {
      title: 'PNG to WEBP Converter Online Free | Convert Bytes',
      h1: 'PNG to WEBP Converter',
      description:
        'Compress PNG to lightweight WEBP online free while keeping alpha transparency intact. Adjust quality (1–100) and dimensions directly in browser.',
      heroLead:
        'Convert PNG to WEBP online to cut image file size drastically while keeping crisp edges, alpha transparency, and custom quality.',
    },
    'WEBP->JPG': {
      title: 'WEBP to JPG Converter Online Free | Convert Bytes',
      h1: 'WEBP to JPG Converter',
      description:
        'Convert WEBP images to JPG and choose available image options. JPG does not preserve transparency, and compatibility depends on destination software.',
      heroLead:
        'Convert WEBP images to JPG with available quality and image settings. Transparent areas may be flattened in the JPG output.',
    },
    'MP4->GIF': {
      title: 'MP4 to GIF Converter Online Free | Convert Bytes',
      h1: 'MP4 to GIF Converter',
      description:
        'Convert MP4 video clips to smooth animated GIFs online free. Customize frame rate (FPS) and output width using two-pass FFmpeg palette optimization.',
      heroLead:
        'Convert MP4 to GIF online with crisp two-pass palette dithering — customize FPS and 360p/480p/720p dimensions online with isolated server-side processing.',
    },
    'JFIF->JPG': {
      title: 'JFIF to JPG Converter Online Free | Convert Bytes',
      h1: 'JFIF to JPG Converter',
      description:
        'Convert JFIF images to widely compatible JPG files in your browser. Adjust image quality or dimensions, and check whether changing the file extension is enough for your app.',
      heroLead:
        'JFIF is commonly used for JPEG image files. If an app only rejects the .jfif filename, changing it to .jpg may be enough; re-encoding can reduce image quality, so keep the original.',
    },
  };

  const FORMAT_SEO_OVERRIDES: Record<string, { title: string; h1: string; description: string; heroLead: string }> = {
    MP3: {
      title: 'Convert Bytes MP3 Converter — Free Online Audio Converter',
      h1: 'Convert Bytes MP3 Converter',
      description:
        'Convert WAV, FLAC, M4A, AAC, OGG, or MP4 audio into high-quality MP3 online free with custom bitrate, sample rate, and channel controls.',
      heroLead:
        'Convert WAV, FLAC, M4A, and MP4 tracks with Convert Bytes MP3 Converter — tune 96k–320k bitrate, sample rate, or export MP3 to MP4 online.',
    },
    MP4: {
      title: 'Convert Bytes to MP4 Free — Online MP4 Video Converter',
      h1: 'Convert Bytes MP4 Free Converter',
      description:
        'Convert supported video and audio formats to MP4. Available codecs and output settings depend on the selected source format.',
      heroLead:
        'Choose a supported source format and convert it to MP4. Check the format directory for available source-to-target combinations.',
    },
    PDF: {
      title: 'Convert Bytes PDF Converter — Free Online PDF Tools',
      h1: 'Convert Bytes PDF Converter',
      description:
        'Convert PDF files to supported document and image formats. Available targets and options depend on the source file. Choose an output format to get started.',
      heroLead:
        'Choose a supported PDF conversion target and review available page or image settings before starting.',
    },
  };

  if (route.kind === 'pair') {
    const fromName = route.fromEntry?.name ?? route.from;
    const toName = route.toEntry?.name ?? route.to;
    const pairKey = `${route.from}->${route.to}`;
    const override = PAIR_SEO_OVERRIDES[pairKey];
    if (route.directSupported === false) {
      title = `${route.from} to ${route.to} Compatibility | Convert Bytes`;
      description = clampDescription(
        `Check ${route.from} (${fromName}) to ${route.to} (${toName}) compatibility, supported conversions, and ZIP/TAR archive packaging options.`
      );
      h1 = `${route.from} to ${route.to} Compatibility`;
      heroLead = `Direct ${route.from} to ${route.to} codec conversion is not available in this self-contained workspace. You can package ${route.from} into ZIP/TAR/TGZ or inspect supported targets below.`;
    } else if (override) {
      title = override.title;
      description = clampDescription(override.description);
      h1 = override.h1;
      heroLead = override.heroLead;
    } else {
      title = `${route.from} to ${route.to} Converter | Convert Bytes`;
      description = clampDescription(
        `Convert ${route.from} (${fromName}) to ${route.to} (${toName}) online. Check settings, limitations, processing route, and output quality before downloading.`
      );
      h1 = `${route.from} to ${route.to} Converter`;
      heroLead = `Convert ${route.from} to ${route.to} online, then compare the result with the source. The guide below explains when ${route.to} fits, what can change, which settings matter, and how this pair is processed.`;
    }

    if (route.fromEntry) {
      const cat = getCategoryRouteMeta(route.fromEntry.category);
      breadcrumbs.push({ name: cat.title, item: `${cleanOrigin}/${cat.slug}` });
    }
    breadcrumbs.push({ name: `${route.from} to ${route.to}`, item: canonicalUrl });
  } else if (route.kind === 'format') {
    const targetsPreview = route.entry.targets.slice(0, 5).join(', ');
    const fmtOverride = FORMAT_SEO_OVERRIDES[route.ext];
    if (fmtOverride) {
      title = fmtOverride.title;
      description = clampDescription(fmtOverride.description);
      h1 = fmtOverride.h1;
      heroLead = fmtOverride.heroLead;
    } else if (route.entry.targets.length === 0) {
      title = `${route.ext} Archive Packaging & Compatibility | Convert Bytes`;
      description = clampDescription(
        `${route.ext} (${route.entry.name}): direct codec decoding is unavailable. Package ${route.ext} files into ZIP, TAR, or TGZ archives cleanly online.`
      );
      h1 = `${route.ext} Compatibility & Packaging`;
      heroLead = `Archive packaging (ZIP, TAR, TGZ) for ${route.ext} (${route.entry.name}) files. Direct ${route.ext} codec decoding is not available in this self-contained workspace.`;
    } else {
      title = `${route.ext} Converter | Convert Bytes`;
      description = clampDescription(
        `${route.ext} (${route.entry.name}) converter and guide. Convert ${route.ext} to ${targetsPreview || 'ZIP, TAR, TGZ'} and check target trade-offs before downloading.`
      );
      h1 = `${route.ext} Converter`;
      heroLead = `Convert ${route.ext} (${route.entry.name}) files online. ${route.entry.description}`;
    }

    const cat = getCategoryRouteMeta(route.entry.category);
    breadcrumbs.push({ name: cat.title, item: `${cleanOrigin}/${cat.slug}` });
    breadcrumbs.push({ name: `${route.ext} Converter`, item: canonicalUrl });
  } else if (route.kind === 'category') {
    const list = FORMAT_CATALOG.filter((f) => f.category === route.category.id && f.targets.length > 0);
    const topExts = list.slice(0, 6).map((f) => f.ext).join(', ');
    const remainingCount = Math.max(0, list.length - 6);
    if (route.category.id === 'video') {
      title = 'Video Converter — Convert MOV to MP4 Free & Compress Video';
      description = clampDescription(
        'Convert Bytes MP4 free video converter: convert MOV, MKV, AVI, or MP3 to MP4, extract MP3 audio, export GIFs, and compress video size online.'
      );
      h1 = route.category.title;
      heroLead =
        'Convert MOV or MKV to MP4 free, compress large video files with custom CRF/720p presets, extract MP4 to MP3 audio, or build animated GIFs online.';
    } else {
      title = `${route.category.title} | Convert Bytes`;
      description = clampDescription(
        remainingCount > 0
          ? `Online ${route.category.title} supporting ${topExts} and ${remainingCount} more formats. Convert files directly from your browser free.`
          : `Online ${route.category.title} supporting ${topExts} conversions with custom options and archive packaging online with isolated server-side processing free.`
      );
      h1 = route.category.title;
      heroLead =
        remainingCount > 0
          ? `Convert ${topExts} and ${remainingCount} more ${route.category.label.toLowerCase()} formats. Compare destination trade-offs, processing routes, and output checks before downloading.`
          : `Convert ${topExts} ${route.category.label.toLowerCase()} formats. Compare destination trade-offs, processing routes, and output checks before downloading.`;
    }
    breadcrumbs.push({ name: route.category.title, item: canonicalUrl });
  } else if (route.kind === 'tool') {
    title = route.tool.title;
    description = clampDescription(route.tool.description);
    h1 = route.tool.h1;
    heroLead = route.tool.heroLead;
    breadcrumbs.push({ name: route.tool.h1, item: canonicalUrl });
  } else if (route.kind === 'blogArticle') {
    const a = route.article;
    title = `${a.title} | Convert Bytes Blog`;
    description = clampDescription(a.summary);
    h1 = a.title;
    heroLead = a.summary;
    ogType = 'article';
    ogImageUrl = `${cleanOrigin}${a.imageUrl}`;
    keywords = a.keywords;
    breadcrumbs.push({ name: 'Blog', item: `${cleanOrigin}/blog` });
    breadcrumbs.push({ name: a.title, item: canonicalUrl });
  } else if (route.kind === 'blogPairArticle') {
    const article = buildPairBlogArticle(route.from, route.to);
    const directPair = isDirectPairConversion(route.from, route.to);
    title = directPair
      ? `${route.from} to ${route.to}: Format Guide & Free Converter | Convert Bytes Blog`
      : `${route.from} vs ${route.to}: Compatibility & Archive Guide | Convert Bytes Blog`;
    description = clampDescription(article.summary);
    h1 = article.title;
    heroLead = article.summary;
    ogType = 'article';
    ogImageUrl = `${cleanOrigin}${article.imageUrl}`;
    keywords = article.keywords;
    breadcrumbs.push({ name: 'Blog', item: `${cleanOrigin}/blog` });
    breadcrumbs.push({ name: `${route.from} to ${route.to} Guide`, item: canonicalUrl });
  } else if (route.kind === 'info') {
    const meta = getInfoPageMeta(route.page, route.apiPage);
    const rawInfoPath = route.path.toLowerCase();
    const normalizedInfoPath = (rawInfoPath.includes('#')
      ? rawInfoPath
      : rawInfoPath.replace(/\/+$/, '') || '/') as keyof typeof PUBLIC_PAGE_H1_MAP;
    const mappedPublicH1 = PUBLIC_PAGE_H1_MAP[normalizedInfoPath];
    title = meta.title;
    description = clampDescription(meta.description);
    h1 = mappedPublicH1 ?? meta.h1;
    heroLead = meta.heroLead;
    breadcrumbs.push({
      name: route.apiPage ? route.apiPage.label : h1,
      item: canonicalUrl,
    });
  } else {
    const normalizedCanonical = (canonicalPath.toLowerCase().replace(/\/+$/, '') ||
      '/') as keyof typeof PUBLIC_PAGE_H1_MAP;
    if (normalizedCanonical in PUBLIC_PAGE_H1_MAP) {
      h1 = PUBLIC_PAGE_H1_MAP[normalizedCanonical];
    }
  }

  const isNonSpecificPdfTool =
    route.kind === 'tool' && NON_INDEXABLE_TOOL_PATHS.has(route.tool.path);

  const isNoindex =
    (route.kind === 'info' &&
      (route.page === 'dashboard' ||
        route.page === 'admin' ||
        route.page === 'login' ||
        route.page === 'register' ||
        route.page === 'verifyEmail')) ||
    (route.kind === 'pair' && (route.directSupported === false || !isDirectPairConversion(route.from, route.to))) ||
    (route.kind === 'format' && route.entry.targets.length === 0) ||
    route.kind === 'blogPairArticle' ||
    isNonSpecificPdfTool ||
    (route.kind === 'home' && (Boolean(route.isFallback) || Boolean(route.searchQuery)));

  const robots =
    route.kind === 'info' &&
    (route.page === 'dashboard' ||
      route.page === 'admin' ||
      route.page === 'login' ||
      route.page === 'register' ||
      route.page === 'verifyEmail')
      ? 'noindex, nofollow'
      : (route.kind === 'pair' && (route.directSupported === false || !isDirectPairConversion(route.from, route.to))) ||
          (route.kind === 'format' && route.entry.targets.length === 0) ||
          route.kind === 'blogPairArticle' ||
          isNonSpecificPdfTool ||
          (route.kind === 'home' && (Boolean(route.isFallback) || Boolean(route.searchQuery)))
        ? 'noindex, follow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  let howToTitle = 'How to Convert Files Online with Convert Bytes';
  let howToSteps: SeoHowToStep[] = [
    {
      name: 'Upload or import your file',
      text: 'Select a file, paste supported text, or import a public URL. Local processing depends on the format and device; any server-upload limit is shown before you approve the transfer.',
    },
    {
      name: 'Choose your output format and options',
      text: 'Choose an output supported by your input format. Available settings can include quality, DPI, bitrate, resolution, or codecs.',
    },
    {
      name: 'Convert and download cleanly',
      text: 'Run the conversion in your browser when local processing is supported. Otherwise, review the upload prompt before choosing server processing.',
    },
  ];
  let faqTitle = 'Frequently Asked Questions';
  let faqItems: SeoFaqItem[] = [
    {
      question: 'Is Convert Bytes completely free to use?',
      answer: `The public website converter is currently available without a subscription. Basic use does not require an account; API access requires an account key.`,
    },
    {
      question: 'How long are uploaded and converted files kept?',
      answer: 'Supported files convert in your browser. Server uploads require approval, and the website removes temporary files after delivery. API download links expire after the configured retention period.',
    },
    {
      question: 'Which file formats and engines are supported?',
      answer: `Convert Bytes catalogs ${catalogStats.uniqueFormatsCount} unique formats across documents, images, video, audio, spreadsheets, presentations, e-books, vector graphics, CAD, fonts, and archives.`,
    },
    {
      question: 'Can I automate conversions using an API?',
      answer: 'Yes. Submit import/url, convert, and export/url tasks programmatically to POST /api/v2/jobs or manage free API keys and webhooks from your verified account Dashboard.',
    },
  ];

  if (route.kind === 'pair') {
    const fromName = route.fromEntry?.name ?? route.from;
    const toName = route.toEntry?.name ?? route.to;
    howToTitle = `How to Convert ${route.from} to ${route.to} Online`;
    howToSteps = [
      {
        name: `Select your ${route.from} file`,
        text: `Select or drop your ${route.from} (${fromName}) file. Browser-only conversion depends on format and device memory. If server processing is needed, the current upload limit is shown before you approve the transfer.`,
      },
      {
        name: `Adjust ${route.to} output settings`,
        text: `Verify ${route.to} (${toName}) as the target format and review only the options shown for this pair. ${buildPairGuide(route.from, route.to).sections[2].bullets?.[0] ?? ''}`,
      },
      {
        name: `Download your ${route.to} file`,
        text: `${buildPairGuide(route.from, route.to).sections[2].paragraphs[0]} Compare the ${route.to} output with the source before replacing or sharing it.`,
      },
    ];
    faqTitle = `${route.from} to ${route.to} Questions & Answers`;
    faqItems = [
      {
        question: `What affects the quality of ${route.from} to ${route.to} conversion?`,
        answer: `Output quality depends on the source, destination format, and selected settings. Choose the available ${route.to} options that fit your needs and preview the result. Lossy conversion cannot restore information already missing from the source.`,
      },
      {
        question: `Does ${route.from} to ${route.to} require an account?`,
        answer: `Basic use of the public website converter does not require an account. File size, batch behavior, and processing route depend on this conversion and the active deployment.`,
      },
      {
        question: `Are my ${route.from} files private during ${route.from} to ${route.to} conversion?`,
        answer: `If your browser supports this conversion, the file stays on your device. If server processing is needed, the website asks before uploading. Temporary API downloads use the configured retention period.`,
      },
      {
        question: `Can I convert multiple ${route.from} files to ${route.to} at once?`,
        answer: `Yes. Drop multiple ${route.from} files into the queue, click Convert All, and download all resulting ${route.to} files together in a single ZIP archive.`,
      },
    ];
    const highIntentPairFaqs: Record<string, SeoFaqItem[]> = {
      'JSON->CSV': [
        { question: 'What JSON structure works for browser conversion?', answer: 'Use one object or an array of objects, such as [{"name":"Ada","count":2},{"name":"Lin"}]. Each object becomes a row. The converter includes the keys from all rows and leaves missing values blank.' },
        { question: 'What happens to nested objects and arrays?', answer: 'Browser conversion writes each nested object or array as JSON inside one CSV cell. Flatten the input first if you need a separate column for each nested field.' },
      ],
      'CAF->MP3': [
        { question: 'Can I open the resulting MP3 on Windows or Android?', answer: 'Yes, MP3 plays in most current Windows and Android media players.' },
        { question: 'Does the MP3 preserve the original CAF audio exactly?', answer: 'MP3 re-encodes the audio with lossy compression. Keep the CAF file if you need the original recording.' },
      ],
      'M4A->WAV': [
        { question: 'Why is the WAV larger than my M4A?', answer: 'WAV typically stores uncompressed PCM samples. Compressed AAC recordings in an M4A container usually take less space.' },
        { question: 'Does WAV restore audio detail lost in an AAC recording?', answer: 'No. WAV preserves the decoded audio, but cannot recover information removed in earlier encoding.' },
      ],
      'PDF->DOCX': [
        { question: 'Can this convert a scanned PDF to editable Word text?', answer: 'This route extracts existing selectable PDF text. Image-only scans need a separate OCR tool first; Convert Bytes does not provide OCR.' },
        { question: 'Will the Word file keep the exact PDF layout?', answer: 'No. Text is exported into editable paragraphs, so columns, tables, fonts, and page layout may need manual adjustment.' },
      ],
      'DOCX->PDF': [
        { question: 'Will the PDF keep the exact Word formatting?', answer: 'Not always. The conversion focuses on document text; review page breaks, images, tables, and styling in the PDF before sharing.' },
        { question: 'Can I choose a page size?', answer: 'Yes. Select an available page size in the output options, then preview the PDF to check its pagination.' },
      ],
      'PNG->JPG': [
        { question: 'Does PNG to JPG keep transparency?', answer: 'No. JPG has no alpha channel. Transparent areas are flattened onto a white background during conversion.' },
        { question: 'Can I adjust JPG quality?', answer: 'Yes. Set the JPEG quality in the output options. Lower quality can reduce file size but may add visible compression artifacts.' },
      ],
      'WEBP->PNG': [
        { question: 'Will WEBP to PNG make a lossy image lossless?', answer: 'PNG stores the decoded pixels without further lossy compression, but it cannot restore detail that was already lost when the WEBP was created.' },
        { question: 'Does the PNG keep WEBP transparency?', answer: 'PNG supports transparency. Transparent pixels are kept when the source WEBP contains an alpha channel and the browser can decode it.' },
        { question: 'Why is the PNG file larger than the WEBP?', answer: 'WEBP often compresses images more efficiently. A PNG can be much larger, especially for photographs.' },
      ],
      'JFIF->JPG': [
        { question: 'Is a JFIF file already a JPEG image?', answer: 'Usually, JFIF is a common interchange format for JPEG image data. If an app only rejects the .jfif extension, renaming the file to .jpg may be enough.' },
        { question: 'Can converting JFIF to JPG reduce image quality?', answer: 'It can if the image is re-encoded with lossy JPEG compression. Keep the original and choose a high quality setting when visual detail matters.' },
      ],
      'MKV->MP4': [
        { question: 'Which codecs are used for MKV to MP4?', answer: 'The MP4 output uses H.264 video and AAC audio by default for broad playback support.' },
        { question: 'Can I reduce the MP4 file size?', answer: 'Yes. Choose a lower output resolution or adjust compression settings, then preview the result for quality.' },
      ],
      'AVI->MP4': [
        { question: 'Why convert AVI to MP4?', answer: 'MP4 with H.264 video and AAC audio is supported by more current phones, browsers, and media players.' },
        { question: 'Does AVI to MP4 preserve the original quality?', answer: 'Re-encoding can change quality. Keep the source file if you need an untouched copy.' },
      ],
      'FLAC->MP3': [
        { question: 'Does FLAC to MP3 stay lossless?', answer: 'No. MP3 uses lossy compression. Keep the FLAC original if you need a lossless master.' },
        { question: 'Which MP3 bitrate should I choose?', answer: 'Choose a higher bitrate when audio quality matters more, or a lower bitrate to make a smaller file. The source still sets the quality ceiling.' },
      ],
      'SVG->PNG': [
        { question: 'Can SVG to PNG keep a transparent background?', answer: 'Yes. PNG supports transparency, and transparent areas from the SVG can remain transparent in the raster output.' },
        { question: 'How do I choose the PNG dimensions?', answer: 'Set the desired width, height, or DPI in the output options. PNG has a fixed pixel size, unlike scalable SVG.' },
      ],
      'PDF->TXT': [
        { question: 'Can PDF to TXT read a scanned document?', answer: 'Only if the PDF already contains selectable text. Use a separate OCR tool first for a scan that contains page images only; Convert Bytes does not provide OCR.' },
        { question: 'Will TXT keep PDF tables and page layout?', answer: 'No. Plain text keeps extracted characters and line breaks where available, not the PDF page design or table formatting.' },
      ],
      'CSV->XLSX': [
        { question: 'Does CSV to XLSX restore formulas and formatting?', answer: 'No. CSV contains plain delimited values, so the new workbook does not recover formulas, styles, or charts that were not in the source.' },
        { question: 'What should I check after converting?', answer: 'Review dates, leading zeros, separators, and column types in Excel because spreadsheet apps may interpret CSV values differently.' },
      ],
      'XLSX->CSV': [
        { question: 'Does XLSX to CSV export every worksheet?', answer: 'This converter exports the first worksheet. CSV is a single flat table and cannot contain multiple workbook sheets.' },
        { question: 'What workbook details are lost in CSV?', answer: 'CSV does not store workbook styling, charts, multiple sheets, or formulas as formulas. Check the exported cell values before importing them elsewhere.' },
      ],
      'HTML->PDF': [
        { question: 'Will HTML to PDF reproduce CSS and web fonts?', answer: 'No. This conversion makes a simple paginated PDF from extracted document text; complex CSS and exact web layout are not rendered.' },
        { question: 'Can I choose a PDF page size?', answer: 'Choose an available page size in the output options, then review the generated pages for line breaks and pagination.' },
      ],
      'OGG->MP3': [
        { question: 'Will OGG to MP3 improve audio quality?', answer: 'No. Both formats can be lossy, and re-encoding cannot restore audio detail lost in the source.' },
        { question: 'Can I set the MP3 bitrate?', answer: 'Yes. Choose an available bitrate and sample rate in the audio output options to balance size and quality.' },
      ],
      'AAC->MP3': [
        { question: 'Does converting AAC to MP3 keep the original audio quality?', answer: 'Not exactly. Both formats can be lossy, so re-encoding may reduce quality and cannot restore missing detail.' },
        { question: 'Can I choose the MP3 bitrate?', answer: 'Yes. Use the audio output options to choose an available bitrate and sample rate for the MP3 file.' },
      ],
    };
    const pairSpecificFaqs: Record<string, SeoFaqItem[]> = {"AVIF->JPG":[{"question":"Will AVIF to JPG preserve transparency?","answer":"No. JPEG has no alpha channel. Use PNG if transparency is important."},{"question":"What JPEG quality should I choose?","answer":"Try 85–95 for photos where detail matters, or a lower setting for smaller files. JPEG re-encoding is lossy."}],"AVIF->PNG":[{"question":"Is AVIF to PNG lossless?","answer":"PNG stores decoded pixels losslessly, but cannot restore details lost during the original AVIF encoding."},{"question":"Why is the PNG file larger?","answer":"AVIF is designed for efficient compression, while PNG uses lossless compression. Photos may become substantially larger."}],"M4A->MP3":[{"question":"Which MP3 bitrate should I choose?","answer":"For speech, 96–128 kbps may be enough. For music, try 192–320 kbps depending on the source and size requirements."},{"question":"Does conversion improve audio quality?","answer":"No. Converting an already compressed recording to MP3 cannot restore lost audio detail."}],"WEBM->MP4":[{"question":"Which video codec should I choose?","answer":"H.264 is a practical choice for broad playback compatibility. Other codecs can have different device support."},{"question":"How do I reduce MP4 file size?","answer":"Lower resolution or increase compression. Preview the result because smaller files can lose detail."}],"OPUS->MP3":[{"question":"Can I convert a voice note to MP3?","answer":"If the recording is an unencrypted supported Opus file, choose MP3 as the output format."},{"question":"Does a higher MP3 bitrate restore quality?","answer":"No. A higher bitrate may reduce additional encoding losses, but cannot recover details lost in the source."}],"FLAC->WAV":[{"question":"Is FLAC to WAV always bit-perfect?","answer":"Not necessarily. The WAV encoder uses 16-bit PCM, and changing sample rate or channels can alter the audio."},{"question":"Why is WAV larger than FLAC?","answer":"FLAC compresses audio losslessly, whereas PCM WAV typically stores samples without compression."}],"JSON->CSV":[{"question":"What JSON works best for CSV?","answer":"A list of objects with consistent keys is a good starting point. Each record becomes a row and keys become columns."},{"question":"Can CSV represent nested JSON?","answer":"CSV does not preserve the JSON tree structure. Flatten complex records first or review how nested fields are represented in the result."}],"ICO->PNG":[{"question":"Can an ICO contain more than one image?","answer":"Yes. An ICO can contain several icon sizes and bit depths. A single PNG does not automatically preserve every embedded icon."},{"question":"Can PNG support transparent icons?","answer":"Yes, PNG supports alpha transparency. Inspect the output to confirm that the source transparency was decoded correctly."}],"TIFF->PNG":[{"question":"Does PNG support multiple TIFF pages?","answer":"A normal PNG is a single image. Check the output for multipage TIFFs rather than assuming every page is exported."},{"question":"Is PNG compression lossless?","answer":"Yes for the stored decoded pixels, but changing bit depth, color space or dimensions can still alter the original data."}],"MD->PDF":[{"question":"Can I convert a .md file to PDF?","answer":"Yes. Select your Markdown file and PDF as the output format."},{"question":"Will complex Markdown styling look identical?","answer":"Not necessarily. Custom CSS, diagrams, math and advanced extensions may require a dedicated renderer; check the exported PDF."}],"EPUB->PDF":[{"question":"Can I convert DRM-protected EPUB books?","answer":"No. Protected books are not supported; use an unencrypted file you are authorized to convert."},{"question":"Will the PDF layout match the EPUB?","answer":"Not necessarily. Reflowable text, fonts and pagination may change when exported to fixed PDF pages."}]};
    const pairGuide = buildPairGuide(route.from, route.to);
    if (route.directSupported === false) {
      howToTitle = `${route.from} to ${route.to} Compatibility`;
      howToSteps = [];
      faqItems = [
        ...pairGuide.faqs,
        { question: 'Which alternatives are available?', answer: 'Check the supported output formats listed for your source file before starting a job.' },
      ];
    } else {
      const pairKey = `${route.from}->${route.to}`;
      const specific = highIntentPairFaqs[pairKey] || pairSpecificFaqs[pairKey];
      if (specific) {
        const specificQuestions = new Set(specific.map((item) => item.question));
        faqItems = [
          ...specific,
          ...pairGuide.faqs.filter((item) => !specificQuestions.has(item.question)),
          faqItems[1],
        ].slice(0, 5);
      } else {
        faqItems = [...pairGuide.faqs, faqItems[1], faqItems[3]];
      }
    }
  } else if (route.kind === 'format') {
    howToTitle = `How to Convert ${route.ext} Files Online`;
    howToSteps = [
      {
        name: `Upload your ${route.ext} file`,
        text: `Drop one or more ${route.ext} (${route.entry.name}) files or import via public URL.`,
      },
      {
        name: `Pick a target format from ${route.ext}`,
        text: `Choose ${route.entry.targets.slice(0, 4).join(', ') || 'ZIP, TAR, TGZ'} for the destination app or workflow, then review only the options shown for that pair.`,
      },
      {
        name: 'Convert and download the result',
        text: 'Start the job, review the result when a preview is available, and download the converted file.',
      },
    ];
    faqTitle = `${route.ext} Converter FAQ`;
    faqItems = [
      {
        question: `What is a ${route.ext} (${route.entry.name}) file?`,
        answer: `${route.entry.description}${route.entry.engine ? ` Handled in this workspace by ${route.entry.engine}.` : ''}`,
      },
      ...buildFormatGuide(route.entry).faqs,
      {
        question: `How much does the ${route.ext} Converter cost?`,
        answer: 'The public website converter is currently available without a subscription and is supported by advertising. Processing support and file-size limits vary by format and route.',
      },
    ].slice(0, 5);
  } else if (route.kind === 'category') {
    howToTitle = `How to Use the Online ${route.category.title}`;
    howToSteps = [
      {
        name: `Upload ${route.category.label.toLowerCase()} files`,
        text: `Select or drag-and-drop ${route.category.label.toLowerCase()} files (such as ${route.defaultFrom}) into the queue.`,
      },
      {
        name: 'Pick target format and options',
        text: `Choose your destination format (such as ${route.defaultTo}) and configure quality, codec, bitrate, or DPI.`,
      },
      {
        name: 'Convert and save files',
        text: 'Process the files using the available conversion route. Review the upload prompt if server processing is required, then download completed results.',
      },
    ];
    faqTitle = `${route.category.title} FAQ`;
    faqItems = [
      {
        question: `Which ${route.category.label.toLowerCase()} formats are supported?`,
                answer: buildCategoryGuide(route.category.id, route.category.title).faqs[0].answer,
      },
      {
        question: `Do I need to install software for ${route.category.label.toLowerCase()} conversions?`,
        answer: 'No installation is needed for supported browser conversions. If a format needs server processing, the site asks before uploading the file.',
      },
      {
        question: 'Will conversion preserve every feature?',
        answer: buildCategoryGuide(route.category.id, route.category.title).faqs[2].answer,
      },
      {
        question: 'Does archive packaging convert the file inside?',
        answer: buildCategoryGuide(route.category.id, route.category.title).faqs[1].answer,
      },
      {
        question: 'When are converted files deleted?',
        answer: 'Website server conversions clean up temporary files after delivery. API download links expire after the configured retention period.',
      },
    ];
  } else if (route.kind === 'tool') {
    howToTitle = `How to Use ${route.tool.h1}`;
    howToSteps = [
      {
        name: route.tool.openUrlImport ? 'Enter a webpage URL or upload HTML' : `Upload your ${route.defaultFrom} file`,
        text: route.tool.heroLead,
      },
      {
        name: 'Customize output parameters',
        text: `Target ${route.defaultTo} output and open Options to tune compression, resolution, bitrate, or DPI.`,
      },
      {
        name: `Download clean ${route.defaultTo} output`,
        text: 'Save your result once conversion finishes. Website server conversions clean up their temporary workspace after delivery.',
      },
    ];
    faqTitle = `${route.tool.h1} FAQ`;
    faqItems = [
      {
        question: `Does ${route.tool.h1} require a subscription?`,
        answer: `The public website converter is currently available without a subscription. Account requirements and supported options depend on the feature you use.`,
      },
      {
        question: 'What is the maximum file size supported?',
        answer: 'Browser-only conversions depend on the format and device memory. Direct server-upload limits depend on the active deployment; public URL imports follow the configured limit.',
      },
      {
        question: 'Can I preview outputs before downloading?',
        answer: 'Yes. Supported images, audio, video, PDFs, and text formats can be inspected inside the built-in browser preview modal.',
      },
      {
        question: 'How is my privacy protected?',
        answer: 'Supported conversions run in your browser. Approved website uploads use a temporary server workspace that is cleaned up after delivery.',
      },
    ];
  }
  if (route.kind === 'tool') {
    if (route.tool.path === '/merge-pdf') {
      howToTitle = 'How to Merge PDF Files Online';
      howToSteps = [
        { name: 'Queue 2 to 20 PDFs', text: 'Add the PDF files and arrange them in the order they should appear in the merged document.' },
        { name: 'Approve server processing', text: 'Review the current direct-upload limit and approve the upload. Encrypted, corrupt, or unsupported PDFs may fail.' },
        { name: 'Download the merged PDF', text: 'Download merged-document.pdf and check page order, bookmarks, forms, signatures, and metadata before relying on it.' },
      ];
      faqTitle = 'Merge PDF Questions & Answers';
      faqItems = [
        { question: 'How many PDFs can I merge?', answer: 'The merge endpoint accepts 2 to 20 PDF files in one request, subject to the current upload limit.' },
        { question: 'Does merging create a ZIP file?', answer: 'No. The result is one merged PDF file, not a ZIP bundle.' },
        { question: 'Will bookmarks, forms, and signatures survive?', answer: 'Pages are copied into a new PDF. Bookmarks, form fields, digital signatures, and some metadata may not carry over, so inspect the result.' },
        { question: 'Can encrypted PDFs be merged?', answer: 'Encrypted or corrupt PDFs may fail. Remove password protection only from files you are authorized to modify, then try again.' },
      ];
    } else if (route.tool.path === '/compress-png') {
      howToTitle = 'How to Reduce PNG File Size';
      howToSteps = [
        { name: 'Select a PNG file', text: 'Choose the PNG graphic or photo you want to make smaller.' },
        { name: 'Choose WEBP, JPG, or another raster output', text: 'WEBP is the default. Tune quality and dimensions for the destination; same-format PNG optimization is not offered.' },
        { name: 'Compare and download', text: 'Check file size, dimensions, color, and transparency. JPG cannot preserve transparency.' },
      ];
      faqTitle = 'Compress PNG Questions & Answers';
      faqItems = [
        { question: 'Does this optimize a PNG without changing format?', answer: 'No. This tool reduces size by converting PNG to WEBP, JPG, or another supported raster format. It is not a same-format PNG optimizer.' },
        { question: 'Which output keeps transparency?', answer: 'WEBP and PNG can support transparency. JPG cannot, so transparent areas are flattened.' },
        { question: 'Why can quality change?', answer: 'Lossy output formats and resizing discard image information to reduce file size. Compare the result at its intended display size.' },
      ];
    } else if (route.tool.path === '/compress-jpg') {
      howToTitle = 'How to Reduce JPG File Size';
      howToSteps = [
        { name: 'Select a JPG photo', text: 'Choose the JPG image you want to make smaller.' },
        { name: 'Choose output, quality, and dimensions', text: 'WEBP is the default. Adjust quality, resizing, and metadata options shown for the selected pair.' },
        { name: 'Compare and download', text: 'Check detail, color, dimensions, and file size before replacing the original photo.' },
      ];
      faqTitle = 'Compress JPG Questions & Answers';
      faqItems = [
        { question: 'Does JPG compression always upload my photo?', answer: 'No. Processing depends on the selected pair and device. Supported browser routes stay on your device; server processing requires upload approval.' },
        { question: 'Can metadata be removed?', answer: 'Use the metadata option when it is shown for the selected output, then inspect the downloaded file before public sharing.' },
        { question: 'Will a smaller JPG look identical?', answer: 'Not necessarily. Lower quality and smaller dimensions can remove detail. Keep the original photo.' },
      ];
    } else if (route.tool.path === '/compress-video') {
      faqItems = [
        { question: 'How does video compression reduce file size?', answer: 'The video is re-encoded. Lower resolution, frame rate, bitrate, or stronger compression can reduce size but may lower visual quality.' },
        { question: 'Does compression upload my video?', answer: 'Video processing uses the server route shown by the tool. Review the current upload limit and approve the transfer before it starts.' },
        { question: 'Will the compressed video play everywhere?', answer: 'Playback depends on the destination container and codec. MP4 with H.264 and AAC is broadly supported, but check the result on the target device.' },
      ];
    } else if (route.tool.path === '/pdf-ocr') {
      faqItems = [
        { question: 'Does this tool perform OCR?', answer: 'No. It extracts selectable text already present in a PDF. Scanned image-only pages need a separate OCR tool.' },
        { question: 'Which outputs are available?', answer: 'Extracted text can be exported to supported text and document formats such as TXT, Markdown, or DOCX.' },
        { question: 'Why is extracted text incomplete?', answer: 'The PDF may contain scanned page images, unusual encoding, columns, or tables. Check reading order and use separate OCR when there is no text layer.' },
      ];
    } else if (route.tool.path === '/save-website-pdf' || route.tool.path === '/website-png-screenshot' || route.tool.path === '/website-jpg-screenshot') {
      faqItems = [
        { question: 'Which webpages can be captured?', answer: 'Public HTTP or HTTPS pages can be rendered on the server. Login-only, paywalled, blocked, or highly dynamic pages may fail or differ from your browser view.' },
        { question: 'Is a website screenshot transparent?', answer: 'No. A rendered webpage screenshot normally has an opaque background, even when exported as PNG.' },
        { question: 'Is there a full-page height limit?', answer: 'Yes. Full-page website captures have a maximum rendered height, so very long pages may be truncated or rejected.' },
      ];
    }
  }
  let blogHasDirectEngine = true;
  if (route.kind === 'blogArticle' || route.kind === 'blogPairArticle') {
    const fullArticle =
      route.kind === 'blogArticle' ? route.article : buildPairBlogArticle(route.from, route.to);
    blogHasDirectEngine = Boolean(
      fullArticle.from && fullArticle.to && isDirectPairConversion(fullArticle.from, fullArticle.to)
    );
    const label = fullArticle.from && fullArticle.to ? `${fullArticle.from} to ${fullArticle.to}` : fullArticle.title;
    if (blogHasDirectEngine) {
      howToTitle = `How to Convert ${label} Online`;
      howToSteps = [
        {
          name: `Upload your ${fullArticle.from || 'source'} file`,
          text: `Drop your ${fullArticle.from || 'source'} file or import it from a public URL. Local processing depends on format and device; any server-upload limit is shown before you approve the transfer.`,
        },
        {
          name: `Adjust ${fullArticle.to || 'output'} quality and options`,
          text: `Select ${fullArticle.to || 'the target format'} and tune DPI, quality, codec, bitrate, or dimensions in Options.`,
        },
        {
          name: `Download clean ${fullArticle.to || 'converted'} output`,
          text: 'Convert the file, preview the result where supported, and download a copy.',
        },
      ];
    } else {
      howToTitle = `${label} Compatibility & Archive Guidance`;
      howToSteps = [];
    }
    faqTitle = `${label} Questions & Answers`;
    faqItems = fullArticle.faqs.map((f) => ({ question: f.question, answer: f.answer }));
  }

  const webAppLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: route.kind === 'home' ? BRAND_NAME : h1,
    alternateName: route.kind === 'home' ? 'Convert Bytes: File Converter' : undefined,
    url: canonicalUrl,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'All',
    browserRequirements: 'Requires JavaScript. Modern HTML5 Browser.',
    inLanguage: 'en',
    isAccessibleForFree: true,
    publisher: { '@id': `${cleanOrigin}/#organization` },
    description,
    featureList: [
      `Free online conversion across 200+ formats (${catalogStats.convertibleSourceFormatsCount} live source engines, ${catalogStats.uniqueFormatsCount} unique cataloged formats)`,
      'Documents, images, video, audio, spreadsheets, presentations, e-books, archives, vector, CAD, and fonts',
      'Zero-upload local browser image conversion plus FFmpeg video/audio trim and custom quality, DPI, codec, CRF, bitrate options',
      'Browser conversion and REST v2 Jobs API (/api/v2/jobs) with expiring download links',
    ],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  };

  const jsonLd: Array<Record<string, unknown>> = [];
  if (route.kind === 'home' && !route.isFallback) {
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': `${cleanOrigin}/#organization`,
      name: BRAND_NAME,
      alternateName: ['ConvertB.com', 'convertb.com', 'www.convertb.com', 'ConvertB'],
      url: `${cleanOrigin}/`,
      logo: {
        '@type': 'ImageObject',
        url: `${cleanOrigin}/og-image.png`,
        width: 1200,
        height: 630,
      },
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: BRAND_SUPPORT_EMAIL,
        url: `${cleanOrigin}/contact`,
      },
    });
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${cleanOrigin}/#website`,
      name: BRAND_NAME,
      alternateName: ['ConvertB.com', 'convertb.com', 'www.convertb.com', 'ConvertB'],
      url: `${cleanOrigin}/`,
      publisher: { '@id': `${cleanOrigin}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${cleanOrigin}/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    });
  }
  if (route.kind !== 'blogArticle' && route.kind !== 'blogPairArticle') {
    jsonLd.push(webAppLd);
  }
  if (route.kind === 'home' && !route.isFallback) {
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Popular File Converters',
      itemListElement: FEATURED_SITELINKS.slice(0, 12).map((item, index) => ({
        '@type': 'SiteNavigationElement',
        position: index + 1,
        name: item.label,
        url: `${cleanOrigin}${item.href}`,
      })),
    });
  }
  if (route.kind === 'info' && !isNoindex) {
    const infoLdType =
      route.page === 'about' || route.page === 'imprint'
        ? 'AboutPage'
        : route.page === 'contact'
          ? 'ContactPage'
          : 'WebPage';
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': infoLdType,
      name: h1,
      headline: h1,
      description,
      url: canonicalUrl,
      inLanguage: 'en',
      isPartOf: { '@id': `${cleanOrigin}/#website` },
    });
  }
  if (breadcrumbs.length > 1) {
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs.map((b, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: b.name,
        item: b.item,
      })),
    });
  }
  if (!isNoindex && route.kind !== 'info') {
    if (howToSteps.length > 0 && blogHasDirectEngine) {
      jsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'HowTo',
        name: howToTitle,
        description,
        step: howToSteps.map((s, idx) => ({
          '@type': 'HowToStep',
          position: idx + 1,
          name: s.name,
          text: s.text,
        })),
      });
    }
    if (faqItems.length > 0) {
      const faqLd = buildFaqPageJsonLd(faqItems);
      if (faqLd) {
        jsonLd.push(faqLd);
      }
    }
  }

  if (route.kind === 'blogArticle' || route.kind === 'blogPairArticle') {
    const fullArticle =
      route.kind === 'blogArticle' ? route.article : buildPairBlogArticle(route.from, route.to);
    const fullText = [
      fullArticle.intro,
      ...fullArticle.sections.flatMap((s) => [...s.paragraphs, ...(s.bullets || [])]),
    ].join(' ');
    const wordCount = fullText.trim().split(/\s+/).length;
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: fullArticle.title,
      description,
      image: {
        '@type': 'ImageObject',
        url: ogImageUrl,
        width: 1200,
        height: 630,
      },
      keywords: fullArticle.keywords.join(', '),
      articleSection: fullArticle.category,
      wordCount,
      inLanguage: 'en',
      ...(route.kind === 'blogArticle' && fullArticle.date
        ? {
            datePublished: parseBlogDateToIso(fullArticle.date),
            dateModified: parseBlogDateToIso(fullArticle.date),
          }
        : {}),
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
      author: {
        '@type': 'Organization',
        name: route.kind === 'blogPairArticle' ? 'Convert Bytes Format Reference' : 'Convert Bytes Editorial',
        url: `${cleanOrigin}/about`,
      },
      publisher: {
        '@type': 'Organization',
        name: BRAND_NAME,
        logo: {
          '@type': 'ImageObject',
          url: `${cleanOrigin}/og-image.png`,
        },
      },
    });
  }

  return {
    title,
    description,
    canonicalUrl,
    ogTitle: title,
    ogDescription: description,
    ogUrl: canonicalUrl,
    ogType,
    ogImageUrl,
    ogSiteName: BRAND_NAME,
    twitterCard: 'summary_large_image',
    twitterTitle: title,
    twitterDescription: description,
    keywords,
    h1,
    heroLead,
    howToTitle,
    howToSteps,
    faqTitle,
    faqItems,
    jsonLd,
    robots,
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export const FEATURED_SITELINKS: Array<{ href: string; label: string; summary: string }> = [
  { href: '/jfif-to-jpg', label: 'JFIF to JPG Converter', summary: 'Convert JFIF images to standard JPG photos online with custom quality.' },
  { href: '/avif-to-jpg', label: 'AVIF to JPG Converter', summary: 'Convert AVIF photos to JPEG for apps and devices that do not open AVIF.' },
  { href: '/avif-to-png', label: 'AVIF to PNG Converter', summary: 'Convert AVIF to PNG when you need to keep a transparent background.' },
  { href: '/webp-to-png', label: 'WEBP to PNG Converter', summary: 'Open WebP graphics in PNG-only editors and keep supported transparency.' },
  { href: '/mp4-to-mp3', label: 'MP4 to MP3 Converter', summary: 'Extract crisp MP3 audio from MP4 video files via bundled FFmpeg.' },
  { href: '/image-converter', label: 'Image Converter', summary: 'Convert PNG, JPG, WEBP, GIF, AVIF, TIFF, SVG, and JFIF images online.' },
  { href: '/mov-to-mp4', label: 'MOV to MP4 Converter', summary: 'Convert QuickTime MOV videos to MP4 with the options supported by the active route.' },
  { href: '/pdf-converter', label: 'PDF Converter', summary: 'Convert PDF documents to JPG, DOCX, TXT, PNG, or Markdown free.' },
  { href: '/pdf-to-jpg', label: 'PDF to JPG Converter', summary: 'Render PDF pages to high-DPI JPG images cleanly online.' },
  { href: '/compress-video', label: 'Compress Video', summary: 'Shrink MP4, MOV, and MKV clips with 720p/480p scaling and CRF control.' },
  { href: '/save-website-pdf', label: 'Save Website as PDF', summary: 'Turn public web pages and HTML markup into printable PDF documents.' },
  { href: '/compress-png', label: 'Compress PNG', summary: 'Reduce PNG size by converting to WEBP or another raster format.' },
  { href: '/compress-jpg', label: 'Compress JPG', summary: 'Optimize JPG photos with quality tuning and EXIF metadata stripping.' },
  { href: '/video-converter', label: 'Video Converter', summary: 'Transcode MP4, MOV, MKV, WEBM, AVI, and animated GIF clips.' },
  { href: '/audio-converter', label: 'Audio Converter', summary: 'Convert MP3, WAV, FLAC, AAC, OGG, and M4A tracks with custom bitrate.' },
  { href: '/document-converter', label: 'Document Converter', summary: 'Convert PDF, DOCX, HTML, Markdown, TXT, RTF, and ODT documents.' },
  { href: '/apis/file-conversion', label: 'File Conversion API', summary: 'Automate conversion workflows using POST /api/v2/jobs.' },
];

export function getRelatedImageConverters(path: string) {
  const links = [
    { href: '/jfif-to-jpg', label: 'JFIF to JPG', detail: 'Save JFIF photos with the widely recognized .jpg extension.' },
    { href: '/avif-to-jpg', label: 'AVIF to JPG', detail: 'Choose JPEG for easier photo sharing across apps.' },
    { href: '/avif-to-png', label: 'AVIF to PNG', detail: 'Choose PNG when an AVIF image has a transparent background.' },
    { href: '/webp-to-png', label: 'WebP to PNG', detail: 'Open WebP graphics in editors that accept PNG.' },
  ];
  return links.some((link) => link.href === path) ? links.filter((link) => link.href !== path) : [];
}

export const POPULAR_CONVERSION_LINKS: ReadonlyArray<{ href: string; label: string }> = [
  { href: '/pdf-to-docx', label: 'PDF to Word (DOCX)' },
  { href: '/docx-to-pdf', label: 'Word (DOCX) to PDF' },
  { href: '/wav-to-mp3', label: 'WAV to MP3' },
  { href: '/mp4-to-mp3', label: 'MP4 to MP3' },
  { href: '/jpg-to-png', label: 'JPG to PNG' },
  { href: '/webp-to-jpg', label: 'WEBP to JPG' },
  { href: '/png-to-jpg', label: 'PNG to JPG' },
  { href: '/png-to-webp', label: 'PNG to WEBP' },
  { href: '/webp-to-png', label: 'WEBP to PNG' },
  { href: '/pdf-to-jpg', label: 'PDF to JPG' },
  { href: '/mov-to-mp4', label: 'MOV to MP4' },
  { href: '/mp4-to-gif', label: 'MP4 to GIF' },
  { href: '/mp3-to-mp4', label: 'MP3 to MP4' },
  { href: '/mkv-to-mp4', label: 'MKV to MP4' },
  { href: '/avi-to-mp4', label: 'AVI to MP4' },
  { href: '/flac-to-mp3', label: 'FLAC to MP3' },
  { href: '/m4a-to-mp3', label: 'M4A to MP3' },
  { href: '/avif-to-jpg', label: 'AVIF to JPG' },
  { href: '/avif-to-png', label: 'AVIF to PNG' },
  { href: '/jfif-to-jpg', label: 'JFIF to JPG' },
  { href: '/svg-to-png', label: 'SVG to PNG' },
  { href: '/pdf-to-txt', label: 'PDF to TXT' },
  { href: '/csv-to-xlsx', label: 'CSV to XLSX' },
  { href: '/xlsx-to-csv', label: 'XLSX to CSV' },
  { href: '/json-to-csv', label: 'JSON to CSV' },
  { href: '/md-to-pdf', label: 'MD to PDF' },
  { href: '/html-to-pdf', label: 'HTML to PDF' },
  { href: '/epub-to-pdf', label: 'EPUB to PDF' },
  { href: '/tiff-to-png', label: 'TIFF to PNG' },
  { href: '/webm-to-mp4', label: 'WEBM to MP4' },
  { href: '/ogg-to-mp3', label: 'OGG to MP3' },
  { href: '/aac-to-mp3', label: 'AAC to MP3' },
];

function renderLinkedHtmlText(text: string): string {
  const parts = text.split(/(https:\/\/[^\s)]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\/(?:privacy|terms|cookies|security|contact|status|docs|blog)(?=[\s.,;:)]|$))/g);
  return parts.map((part) => {
    if (/^https:\/\//.test(part)) {
      const href = part.replace(/[.,;:]$/, '');
      const suffix = part.slice(href.length);
      return `<a href="${escapeHtmlAttr(href)}" rel="noopener noreferrer">${escapeHtmlText(href)}</a>${escapeHtmlText(suffix)}`;
    }
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(part)) {
      return `<a href="mailto:${escapeHtmlAttr(part)}">${escapeHtmlText(part)}</a>`;
    }
    if (/^\/(privacy|terms|cookies|security|contact|status|docs|blog)$/.test(part)) {
      return `<a href="${escapeHtmlAttr(part)}">${escapeHtmlText(part)}</a>`;
    }
    return escapeHtmlText(part);
  }).join('');
}

function renderGuideHtml(guide: ConversionGuide): string {
  const sections = guide.sections.map((section) => {
    const paragraphs = section.paragraphs.map((paragraph) => `<p>${renderLinkedHtmlText(paragraph)}</p>`).join('');
    const bullets = section.bullets?.length
      ? `<ul>${section.bullets.map((bullet) => `<li>${renderLinkedHtmlText(bullet)}</li>`).join('')}</ul>`
      : '';
    return `<section><h3>${escapeHtmlText(section.heading)}</h3>${paragraphs}${bullets}</section>`;
  }).join('');
  return `<article><h2>${escapeHtmlText(guide.title)}</h2><p>${renderLinkedHtmlText(guide.intro)}</p>${sections}</article>`;
}

function renderInfoSectionsHtml(sections: InfoContentSection[]): string {
  return sections.map((section) => {
    const paragraphs = section.paragraphs.map((paragraph) => `<p>${renderLinkedHtmlText(paragraph)}</p>`).join('');
    const bullets = section.bullets?.length
      ? `<ul>${section.bullets.map((bullet) => `<li>${renderLinkedHtmlText(bullet)}</li>`).join('')}</ul>`
      : '';
    return `<section><h2>${escapeHtmlText(section.heading)}</h2>${paragraphs}${bullets}</section>`;
  }).join('');
}

function getInfoSectionsForRoute(route: ResolvedAppRoute): InfoContentSection[] | null {
  if (route.kind !== 'info') return null;
  if (route.apiPage) return buildApiInfoSections(route.apiPage);
  switch (route.page) {
    case 'pricing': return PRICING_SECTIONS;
    case 'security': return SECURITY_SECTIONS;
    case 'about':
    case 'imprint': return ABOUT_SECTIONS;
    case 'contact': return CONTACT_SECTIONS;
    case 'status': return STATUS_SECTIONS;
    case 'blog': return BLOG_SECTIONS;
    default: return null;
  }
}

function buildCrawlableSsrShell(seo: SeoMetadata, route: ResolvedAppRoute): string {
  if (
    route.kind === 'info' &&
    (route.page === 'dashboard' ||
      route.page === 'admin' ||
      route.page === 'login' ||
      route.page === 'register' ||
      route.page === 'verifyEmail')
  ) {
    return `<main><h1>${escapeHtmlText(seo.h1)}</h1><p>${escapeHtmlText(seo.description)}</p></main>`;
  }

  if (route.kind === 'blogArticle' || route.kind === 'blogPairArticle') {
    const article =
      route.kind === 'blogArticle'
        ? resolveBlogArticleBySlug(route.article.id) || route.article
        : buildPairBlogArticle(route.from, route.to);
    const articleMeta = route.kind === 'blogArticle'
      ? [article.date, article.category, article.readTime].filter(Boolean).join(' · ')
      : '';

    const sectionsHtml = article.sections
      .map((sec) => {
        const paras = sec.paragraphs.map((p) => `<p>${escapeHtmlText(p)}</p>`).join('');
        const bullets =
          sec.bullets && sec.bullets.length > 0
            ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtmlText(b)}</li>`).join('')}</ul>`
            : '';
        return `<section><h2>${escapeHtmlText(sec.heading)}</h2>${paras}${bullets}</section>`;
      })
      .join('');

    const tableRowsHtml = article.comparisonRows
      .map(
        (row) =>
          `<tr><th>${escapeHtmlText(row.label)}</th><td>${escapeHtmlText(row.fromValue)}</td><td>${escapeHtmlText(row.toValue)}</td></tr>`
      )
      .join('');

    const comparisonHtml = article.comparisonTable
      ? `<section><h2>Service comparison</h2><table><thead><tr><th>What to compare</th>${article.comparisonTable.columns.map((column) => `<th>${escapeHtmlText(column)}</th>`).join('')}</tr></thead><tbody>${article.comparisonTable.rows.map((row) => `<tr><th>${escapeHtmlText(row.label)}</th>${row.values.map((value) => `<td>${escapeHtmlText(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`
      : article.comparisonRows.length > 0
        ? `<section><h2>${escapeHtmlText(article.from || 'Source')} vs ${escapeHtmlText(article.to || 'Target')} Comparison</h2><table><thead><tr><th>Specification</th><th>${escapeHtmlText(article.from || 'Source')}</th><th>${escapeHtmlText(article.to || 'Target')}</th></tr></thead><tbody>${tableRowsHtml}</tbody></table></section>`
        : '';

    const faqHtml = `<section><h2>Frequently Asked Questions</h2><dl>${article.faqs
      .map((f) => `<dt>${escapeHtmlText(f.question)}</dt><dd>${escapeHtmlText(f.answer)}</dd>`)
      .join('')}</dl></section>`;

    const relatedHtml = `<nav aria-label="Related Format Guides"><h2>Related Format Guides</h2><ul>${article.relatedPairs
      .map((r) => `<li><a href="${escapeHtmlAttr(r.href)}">${escapeHtmlText(r.label)}</a></li>`)
      .join('')}</ul></nav>`;
    const sourcesHtml = article.sources && article.sources.length > 0
      ? `<section><h2>Sources</h2><ul>${article.sources.map((source) => `<li><a href="${escapeHtmlAttr(source.href)}" rel="noopener noreferrer">${escapeHtmlText(source.label)}</a></li>`).join('')}</ul></section>`
      : '';

    return [
      `<div style="font-family:'DM Sans',system-ui,-apple-system,sans-serif;max-width:900px;margin:0 auto;padding:36px 20px;color:#e5e5e5;background:#141414;line-height:1.7">`,
      `<header style="margin-bottom:24px;border-bottom:1px solid #262626;padding-bottom:14px"><a href="/" style="color:#ffffff;font-weight:700;text-decoration:none;font-size:18px">Convert Bytes</a> · <a href="/blog" style="color:#e05b57;text-decoration:none">Blog</a></header>`,
      `<main>`,
      `<article>`,
      articleMeta ? `<p style="font-size:13px;color:#a3a3a3">${escapeHtmlText(articleMeta)}</p>` : '',
      `<h1>${escapeHtmlText(article.title)}</h1>`,
      `<p>${escapeHtmlText(article.summary)}</p>`,
      `<img src="${escapeHtmlAttr(article.imageUrl)}" alt="${escapeHtmlAttr(article.imageAlt)}" width="1200" height="630" style="max-width:100%;height:auto;border-radius:12px" />`,
      `<p>${escapeHtmlText(article.intro)}</p>`,
      comparisonHtml,
      sectionsHtml,
      faqHtml,
      sourcesHtml,
      `<p><a href="${escapeHtmlAttr(article.ctaHref)}" style="color:#e05b57;font-weight:700">${escapeHtmlText(article.ctaLabel)}</a></p>`,
      relatedHtml,
      `</article>`,
      `</main>`,
      `</div>`,
    ].join('');
  }

  const navLinks = FEATURED_SITELINKS.slice(0, 12).map(
    (item) =>
      `<li><a href="${escapeHtmlAttr(item.href)}">${escapeHtmlText(item.label)}</a> — ${escapeHtmlText(item.summary)}</li>`
  ).join('');

  const relatedImageLinks = getRelatedImageConverters(route.path)
    .map((link) => `<li><a href="${escapeHtmlAttr(link.href)}">${escapeHtmlText(link.label)}</a> — ${escapeHtmlText(link.detail)}</li>`)
    .join('');

  const blogDirectoryLinks =
    route.kind === 'info' && route.page === 'blog'
      ? `<section><h2>Featured Format Conversion Guides</h2><ul>${BLOG_POSTS.map(
          (p) => `<li><a href="/blog/${escapeHtmlAttr(p.id)}">${escapeHtmlText(p.title)}</a></li>`
        ).join('')}</ul><h2>Direct Conversion Pair Guides Index</h2><ul>${getAllPairBlogEntries()
          .slice(0, 60)
          .map((e) => `<li><a href="${escapeHtmlAttr(e.href)}">${escapeHtmlText(e.title)}</a></li>`)
          .join('')}</ul></section>`
      : '';

  let contextualLinksHtml = '';
  if (route.kind === 'pair') {
    const cat = route.fromEntry ? getCategoryRouteMeta(route.fromEntry.category) : null;
    const guideHref = `/blog/${route.from.toLowerCase()}-to-${route.to.toLowerCase()}`;
    const directGuideLink = isDirectPairConversion(route.from, route.to)
      ? `<li><a href="${escapeHtmlAttr(guideHref)}">Read the ${escapeHtmlText(route.from)} vs ${escapeHtmlText(route.to)} Format Guide</a></li>`
      : '';
    const relatedDirectPairs = [
      ...(route.fromEntry?.targets || [])
        .filter((target) => target !== route.from && target !== route.to)
        .map((target) => ({ from: route.from, to: target })),
      ...getAllConvertibleSourceFormats()
        .filter((entry) => entry.ext !== route.from && entry.targets.includes(route.to))
        .map((entry) => ({ from: entry.ext, to: route.to })),
    ]
      .filter((pair, index, pairs) => pairs.findIndex((item) => item.from === pair.from && item.to === pair.to) === index)
      .slice(0, 12)
      .map((pair) => `<li><a href="${escapeHtmlAttr(getPairPath(pair.from, pair.to))}">${escapeHtmlText(pair.from)} to ${escapeHtmlText(pair.to)} Converter</a></li>`)
      .join('');
    contextualLinksHtml = `<section><h2>${escapeHtmlText(route.from)} to ${escapeHtmlText(route.to)} Resources</h2><ul>${directGuideLink}<li><a href="${escapeHtmlAttr(getFormatPath(route.from))}">${escapeHtmlText(route.from)} Converter Hub</a></li><li><a href="${escapeHtmlAttr(getFormatPath(route.to))}">${escapeHtmlText(route.to)} Converter Hub</a></li>${cat ? `<li><a href="/${escapeHtmlAttr(cat.slug)}">${escapeHtmlText(cat.title)}</a></li>` : ''}<li><a href="/blog">All Format Conversion Guides</a></li></ul>${relatedDirectPairs ? `<h3>Related Direct Conversions</h3><ul>${relatedDirectPairs}</ul>` : ''}</section>`;
  } else if (route.kind === 'format') {
    const cat = getCategoryRouteMeta(route.entry.category);
    const pairTargets = route.entry.targets.filter((t) => t !== route.ext);
    const guideItems = pairTargets
      .map(
        (t) =>
          `<li><a href="/blog/${escapeHtmlAttr(route.ext.toLowerCase())}-to-${escapeHtmlAttr(t.toLowerCase())}">${escapeHtmlText(route.ext)} to ${escapeHtmlText(t)} Guide</a> · <a href="${escapeHtmlAttr(getPairPath(route.ext, t))}">${escapeHtmlText(route.ext)} to ${escapeHtmlText(t)} Converter</a></li>`
      )
      .join('');
    contextualLinksHtml = `<section><h2>${escapeHtmlText(route.ext)} Specifications &amp; Direct Guides</h2><p>${escapeHtmlText(route.entry.description)}${route.entry.engine ? ` Engine: ${escapeHtmlText(route.entry.engine)}.` : ''}</p>${guideItems ? `<ul>${guideItems}</ul>` : ''}<p><a href="/${escapeHtmlAttr(cat.slug)}">Back to ${escapeHtmlText(cat.title)}</a> · <a href="/blog">All Format Conversion Guides</a></p></section>`;
  } else if (route.kind === 'category') {
    const catEntries = getAllPairBlogEntries()
      .filter((e) => e.categoryId === route.category.id)
      .slice(0, 10);
    const guideLinks = catEntries
      .map(
        (e) =>
          `<li><a href="${escapeHtmlAttr(e.href)}">${escapeHtmlText(e.from)} vs ${escapeHtmlText(e.to)} Guide</a> (<a href="${escapeHtmlAttr(e.toolHref)}">Converter</a>)</li>`
      )
      .join('');
    const formatHubLinks = getAllConvertibleSourceFormats()
      .filter((entry) => entry.category === route.category.id)
      .map((entry) => `<li><a href="${escapeHtmlAttr(getFormatPath(entry.ext))}">${escapeHtmlText(entry.ext)} Converter</a></li>`)
      .join('');
    contextualLinksHtml = `<section><h2>Popular ${escapeHtmlText(route.category.label)} Conversion Guides &amp; Pairs</h2>${guideLinks ? `<ul>${guideLinks}</ul>` : ''}${formatHubLinks ? `<h3>${escapeHtmlText(route.category.label)} Format Converters</h3><ul>${formatHubLinks}</ul>` : ''}<p><a href="/blog">Browse all format conversion guides</a></p></section>`;
  }

  const guideHtml =
    route.kind === 'pair'
      ? renderGuideHtml(buildPairGuide(route.from, route.to))
      : route.kind === 'category'
        ? renderGuideHtml(buildCategoryGuide(route.category.id, route.category.title))
        : route.kind === 'format'
          ? renderGuideHtml(buildFormatGuide(route.entry))
          : '';
  const infoSections = getInfoSectionsForRoute(route);
  const infoHtml = infoSections ? renderInfoSectionsHtml(infoSections) : '';
  const legalKind =
    route.kind === 'info' && ['privacy', 'terms', 'cookies', 'dmca'].includes(route.page)
      ? (route.page as LegalDocumentKind)
      : null;
  const legalHtml = legalKind
    ? `<p>Last reviewed: ${escapeHtmlText(LEGAL_LAST_REVIEWED)}</p>${LEGAL_SECTIONS_BY_KIND[legalKind].map((section) => `<section id="${escapeHtmlAttr(section.id)}"><h2>${escapeHtmlText(section.title)}</h2>${section.body.map((paragraph) => `<p>${renderLinkedHtmlText(paragraph)}</p>`).join('')}${section.bullets?.length ? `<ul>${section.bullets.map((bullet) => `<li>${renderLinkedHtmlText(bullet)}</li>`).join('')}</ul>` : ''}</section>`).join('')}`
    : '';

  const howToList =
    route.kind !== 'info' && seo.howToSteps.length > 0
      ? `<section><h2>${escapeHtmlText(seo.howToTitle)}</h2><ol>${seo.howToSteps
          .map((s) => `<li><strong>${escapeHtmlText(s.name)}:</strong> ${escapeHtmlText(s.text)}</li>`)
          .join('')}</ol></section>`
      : '';

  const faqList =
    route.kind !== 'info' && seo.faqItems.length > 0
      ? `<section><h2>${escapeHtmlText(seo.faqTitle)}</h2><dl>${seo.faqItems
          .map((f) => `<dt>${escapeHtmlText(f.question)}</dt><dd>${escapeHtmlText(f.answer)}</dd>`)
          .join('')}</dl></section>`
      : '';

  const popularConversionNavLinks = POPULAR_CONVERSION_LINKS.map(
    (item) => `<a href="${escapeHtmlAttr(item.href)}" style="margin-right:12px;color:#d4d4d4">${escapeHtmlText(item.label)}</a>`
  ).join('');

  return [
    `<div style="font-family:'DM Sans',system-ui,-apple-system,sans-serif;max-width:1140px;margin:0 auto;padding:36px 20px;color:#e5e5e5;background:#141414;line-height:1.6">`,
    `<header style="margin-bottom:24px;border-bottom:1px solid #262626;padding-bottom:14px"><a href="/" style="color:#ffffff;font-weight:700;text-decoration:none;font-size:18px">Convert Bytes</a> · <a href="/pdf-converter" style="color:#e05b57;text-decoration:none">PDF</a> · <a href="/image-converter" style="color:#e05b57;text-decoration:none">Images</a> · <a href="/video-converter" style="color:#e05b57;text-decoration:none">Video</a> · <a href="/audio-converter" style="color:#e05b57;text-decoration:none">Audio</a> · <a href="/blog" style="color:#e05b57;text-decoration:none">Blog</a></header>`,
    `<main>`,
    `<div style="font-size:32px;color:#ffffff;margin:0 0 12px;font-weight:700"><h1>${escapeHtmlText(seo.h1)}</h1></div>`,
    `<p style="color:#b3b3b3;margin:0 0 12px">${escapeHtmlText(seo.heroLead)}</p>`,
    `<p style="color:#9ca3af;margin:0 0 24px">${escapeHtmlText(seo.description)}</p>`,
    legalHtml,
    infoHtml,
    guideHtml,
    blogDirectoryLinks,
    contextualLinksHtml,
    relatedImageLinks ? `<nav aria-label="Related image converters"><ul>${relatedImageLinks}</ul></nav>` : '',
    howToList,
    faqList,
    `<nav aria-label="Popular File Converters" style="margin-top:28px"><h2>Popular Converters</h2><ul>${navLinks}</ul></nav>`,
    `<nav aria-label="Popular Conversions" style="margin-top:20px"><h2>Popular Conversions</h2><div>${popularConversionNavLinks}</div></nav>`,
    `<footer style="margin-top:32px;padding-top:16px;border-top:1px solid #262626;font-size:13px"><a href="/about" style="color:#e05b57;margin-right:16px">About</a><a href="/pricing" style="color:#e05b57;margin-right:16px">Pricing</a><a href="/security" style="color:#e05b57;margin-right:16px">Security</a><a href="/privacy" style="color:#e05b57;margin-right:16px">Privacy Policy</a><a href="/terms" style="color:#e05b57;margin-right:16px">Terms of Service</a><a href="/cookies" style="color:#e05b57;margin-right:16px">Cookie Policy</a><a href="/dmca" style="color:#e05b57;margin-right:16px">DMCA</a><a href="/contact" style="color:#e05b57;margin-right:16px">Contact</a><a href="/blog" style="color:#e05b57;margin-right:16px">Blog</a><a href="mailto:${BRAND_SUPPORT_EMAIL}" style="color:#e05b57">${BRAND_SUPPORT_EMAIL}</a></footer>`,
    `</main>`,
    `</div>`,
  ].join('');
}

export function resolveSiteOrigin(configuredOrigin?: string): string {
  try {
    const url = new URL(configuredOrigin || '');
    if ((url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password) {
      return url.origin;
    }
  } catch {
    // Use the public domain when the deployment has no valid site URL.
  }
  return 'https://www.convertb.com';
}

export interface AdSenseInjectionOptions {
  adsEnabled?: boolean;
  adsenseClient?: string;
}

export function isValidAdsenseClient(value: unknown): value is string {
  return typeof value === 'string' && /^ca-pub-\d{10,}$/.test(value.trim());
}

export function isAdSenseEligibleRoute(route: ResolvedAppRoute): boolean {
  switch (route.kind) {
    case 'home':
      return !route.isFallback && !route.searchQuery;
    case 'pair':
      return Boolean(route.fromEntry?.targets.length && route.toEntry && route.directSupported !== false && isDirectPairConversion(route.from, route.to));
    case 'format':
      return route.entry.targets.length > 0;
    case 'category':
      return true;
    case 'tool':
      return !NON_INDEXABLE_TOOL_PATHS.has(route.tool.path);
    case 'blogArticle':
      return true;
    case 'blogPairArticle':
      return false;
    case 'info':
      return ['pricing', 'security', 'about', 'blog'].includes(route.page) && !route.apiPage;
  }
}

export function injectSeoIntoHtml(
  html: string,
  route: ResolvedAppRoute,
  origin: string,
  noindexDeploymentOrOptions: boolean | AdSenseInjectionOptions = false,
  maybeOptions: AdSenseInjectionOptions = {}
): string {
  const noindexDeployment = typeof noindexDeploymentOrOptions === 'boolean' ? noindexDeploymentOrOptions : false;
  const adSenseOptions = typeof noindexDeploymentOrOptions === 'boolean' ? maybeOptions : noindexDeploymentOrOptions;
  const cleanOrigin = origin.replace(/\/+$/, '');
  const seo = buildSeoMetadata(route, cleanOrigin);
  let out = html;

  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlText(seo.title)}</title>`);
  out = out.replace(
    /<meta\s+name=["']description["'][\s\S]*?\/>/i,
    `<meta name="description" content="${escapeHtmlAttr(seo.description)}" />`
  );
  out = out.replace(
    /<meta\s+property=["']og:title["'][\s\S]*?\/>/i,
    `<meta property="og:title" content="${escapeHtmlAttr(seo.ogTitle)}" />`
  );
  out = out.replace(
    /<meta\s+property=["']og:description["'][\s\S]*?\/>/i,
    `<meta property="og:description" content="${escapeHtmlAttr(seo.ogDescription)}" />`
  );

  // Strip previously injected dynamic SEO tags if present, then insert clean canonical/og:url/og:image/twitter/json-ld before </head>
  out = out.replace(/\s*<link\s+rel=["']canonical["'][^>]*>/gi, '');
  out = out.replace(/\s*<link\s+rel=["']alternate["'][^>]*hreflang[^>]*>/gi, '');
  out = out.replace(/\s*<meta\s+name=["']application-name["'][^>]*>/gi, '');
  out = out.replace(/\s*<meta\s+name=["']keywords["'][^>]*>/gi, '');
  out = out.replace(/\s*<meta\s+property=["']og:(?:type|url|site_name|image|image:width|image:height|image:alt)["'][^>]*>/gi, '');
  out = out.replace(/\s*<meta\s+name=["']twitter:(?:title|description|image|image:alt)["'][^>]*>/gi, '');
  out = out.replace(/\s*<meta\s+name=["']robots["'][^>]*>/gi, '');
  out = out.replace(/\s*<script[^>]*id=["']cc-jsonld["'][^>]*>[\s\S]*?<\/script>/gi, '');
  out = out.replace(/\s*<script[^>]*src=["'][^"']*pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js[^"']*["'][^>]*>[\s\S]*?<\/script>/gi, '');
  out = out.replace(/\s*<meta\s+name=["']google-adsense-account["'][^>]*>/gi, '');

  const ogImageUrl = seo.ogImageUrl || `${cleanOrigin}/og-image.png`;
  const validJsonLd = seo.jsonLd.filter((item) => validateJsonLd(item));
  const jsonLdPayload =
    validJsonLd.length > 0
      ? JSON.stringify(validJsonLd.length === 1 ? validJsonLd[0] : validJsonLd).replace(/</g, '\\u003c')
      : '';
  const effectiveRobots = noindexDeployment ? 'noindex, nofollow' : seo.robots;
  const isIndexable = Boolean(effectiveRobots && !effectiveRobots.startsWith('noindex'));
  const configuredAdsenseClient = adSenseOptions.adsenseClient?.trim();
  const adsenseClient = isValidAdsenseClient(configuredAdsenseClient) ? configuredAdsenseClient : ADSENSE_CLIENT_ID;
  const shouldLoadAdsense =
    !noindexDeployment &&
    adSenseOptions.adsEnabled !== false &&
    isValidAdsenseClient(adsenseClient) &&
    isAdSenseEligibleRoute(route);
  const headAdditionsList = [
    `    <meta name="google-adsense-account" content="${escapeHtmlAttr(adsenseClient)}" />`,
    ...(shouldLoadAdsense
      ? [`    <script id="cc-adsense" async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${escapeHtmlAttr(adsenseClient)}" crossorigin="anonymous"></script>`]
      : []),
    ...(effectiveRobots ? [`    <meta name="robots" content="${escapeHtmlAttr(effectiveRobots)}" />`] : []),
    ...(seo.keywords && seo.keywords.length > 0
      ? [`    <meta name="keywords" content="${escapeHtmlAttr(seo.keywords.join(', '))}" />`]
      : []),
    `    <meta name="application-name" content="Convert Bytes" />`,
    `    <link rel="canonical" href="${escapeHtmlAttr(seo.canonicalUrl)}" />`,
    ...(isIndexable
      ? [
          `    <link rel="alternate" hreflang="en" href="${escapeHtmlAttr(seo.canonicalUrl)}" />`,
          `    <link rel="alternate" hreflang="x-default" href="${escapeHtmlAttr(seo.canonicalUrl)}" />`,
          `    <link rel="sitemap" type="application/xml" title="Sitemap" href="${escapeHtmlAttr(`${cleanOrigin}/sitemap.xml`)}" />`,
          `    <link rel="alternate" type="text/markdown" title="LLMs Guide" href="${escapeHtmlAttr(`${cleanOrigin}/llms.txt`)}" />`,
          `    <link rel="alternate" type="application/rss+xml" title="Convert Bytes Feed" href="${escapeHtmlAttr(`${cleanOrigin}/feed.xml`)}" />`,
        ]
      : []),
    `    <meta property="og:type" content="${escapeHtmlAttr(seo.ogType)}" />`,
    `    <meta property="og:url" content="${escapeHtmlAttr(seo.ogUrl)}" />`,
    `    <meta property="og:site_name" content="${escapeHtmlAttr(seo.ogSiteName)}" />`,
    `    <meta property="og:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta property="og:image:alt" content="${escapeHtmlAttr(seo.ogTitle)}" />`,
    `    <meta name="twitter:title" content="${escapeHtmlAttr(seo.twitterTitle)}" />`,
    `    <meta name="twitter:description" content="${escapeHtmlAttr(seo.twitterDescription)}" />`,
    `    <meta name="twitter:image" content="${escapeHtmlAttr(ogImageUrl)}" />`,
    `    <meta name="twitter:image:alt" content="${escapeHtmlAttr(seo.twitterTitle)}" />`,
    ...(jsonLdPayload
      ? [`    <script id="cc-jsonld" type="application/ld+json">${jsonLdPayload}</script>`]
      : []),
  ];
  const headAdditions = headAdditionsList.join('\n');

  out = out.replace(/<\/head>/i, `${headAdditions}\n  </head>`);
  const wrappedShell = `<!--SSR_SHELL_START--><noscript>${buildCrawlableSsrShell(seo, route)}</noscript><!--SSR_SHELL_END-->`;
  if (/<!--SSR_SHELL_START-->[\s\S]*?<!--SSR_SHELL_END-->/.test(out)) {
    out = out.replace(/<!--SSR_SHELL_START-->[\s\S]*?<!--SSR_SHELL_END-->/, wrappedShell);
  } else if (out.includes('<div id="root"></div>')) {
    out = out.replace('<div id="root"></div>', `<div id="root"></div>${wrappedShell}`);
  }
  return out;
}

const EXPLICIT_SEARCH_AND_LLM_AGENTS = [
  'Mediapartners-Google',
  'AdsBot-Google',
  'AdsBot-Google-Mobile',
  'Googlebot',
  'Googlebot-Image',
  'Googlebot-Video',
  'Google-InspectionTool',
  'Google-Extended',
  'Bingbot',
  'msnbot',
  'DuckDuckBot',
  'Slurp',
  'YandexBot',
  'Baiduspider',
  'Applebot',
  'Applebot-Extended',
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-Web',
  'anthropic-ai',
  'PerplexityBot',
  'Perplexity-User',
  'CCBot',
  'Meta-ExternalAgent',
  'Meta-ExternalFetcher',
  'Amazonbot',
  'Bytespider',
  'cohere-ai',
  'MistralAI-User',
  'Diffbot',
  'YouBot',
];

export function buildRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const botBlocks = EXPLICIT_SEARCH_AND_LLM_AGENTS.map(
    (agent) => `User-agent: ${agent}\nAllow: /\nDisallow: /dashboard\nDisallow: /admin\nDisallow: /api/`
  ).join('\n\n');

  return [
    `# Convert Bytes — Open Search & AI/LLM Crawler Policy`,
    `# LLMs Summary: ${cleanOrigin}/llms.txt`,
    `# LLMs Full Catalog: ${cleanOrigin}/llms-full.txt`,
    `# RSS Feed: ${cleanOrigin}/feed.xml`,
    '',
    botBlocks,
    '',
    'User-agent: *',
    'Allow: /',
    'Disallow: /dashboard',
    'Disallow: /admin',
    'Disallow: /api/',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildLlmsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const summary = getCatalogSummary();
  const topLines = FEATURED_SITELINKS.map((item) => `- [${item.label}](${cleanOrigin}${item.href}): ${item.summary}`).join('\n');
  return [
    '# Convert Bytes',
    '',
    `> Free online file converter supporting ${summary.convertibleSourceFormatsCount} unique convertible source formats across ${summary.uniqueFormatsCount} unique cataloged formats (${summary.totalCatalogedFormats} category entries), with ${summary.directConversionPairsCount.toLocaleString('en-US')} direct conversions and ${summary.allSupportedPairsCount.toLocaleString('en-US')} total supported pairs including archive packaging.`,
    '',
    '## Core Capabilities',
    '- **Pricing and limits**: The public converter is currently available without a subscription. Browser-only conversion depends on format and device memory; server-upload limits depend on the active deployment.',
    '- **Privacy & Retention**: Supported files convert locally. Website server conversions clean up temporary files after delivery. API download links expire after the configured retention period (15 minutes by default).',
    '- **Engines**: FFmpeg (video & audio), Sharp / libvips (images), PDF.js / PDF-Lib / @napi-rs/canvas (PDF), Mammoth / DOCX (documents), SheetJS / js-yaml (spreadsheets & data), Archiver / AdmZip / Tar (archives).',
    '- **REST v2 API**: Submit automated `import/url`, `convert`, and `export/url` pipelines via `POST /api/v2/jobs`.',
    '',
    '## Popular Converters',
    topLines,
    '',
    '## Complete Machine-Readable Indexes',
    `- [Full Converter Catalog (llms-full.txt)](${cleanOrigin}/llms-full.txt)`,
    `- [XML Sitemap](${cleanOrigin}/sitemap.xml)`,
    `- [RSS 2.0 Feed](${cleanOrigin}/feed.xml)`,
    '',
    '## Key Documentation & Legal Trust',
    `- [API Documentation](${cleanOrigin}/docs)`,
    `- [Security & File Isolation](${cleanOrigin}/security)`,
    `- [Privacy Policy](${cleanOrigin}/privacy)`,
    `- [Terms of Service](${cleanOrigin}/terms)`,
    `- [Cookie Policy](${cleanOrigin}/cookies)`,
    `- [DMCA & Copyright Policy](${cleanOrigin}/dmca)`,
    '',
  ].join('\n');
}

export function buildLlmsFullTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const summary = getCatalogSummary();

  const categoryLines = CATEGORY_CONVERTER_ROUTES.map(
    (c) => `- **${c.title}** (${cleanOrigin}/${c.slug}): Free online ${c.label.toLowerCase()} conversion (${c.defaultFrom} to ${c.defaultTo} & all supported formats)`
  ).join('\n');

  const toolLines = TOOL_ROUTES.filter((t) => !NON_INDEXABLE_TOOL_PATHS.has(t.path)).map(
    (t) => `- **${t.h1}** (${cleanOrigin}${t.path}): ${t.description}`
  ).join('\n');

  const apiLines = API_PAGE_ROUTES.map(
    (a) => `- **${a.h1}** (${cleanOrigin}${a.path}): ${a.description}`
  ).join('\n');

  const sourceFormatLines = getAllConvertibleSourceFormats()
    .map((src) => {
      const targets = getSupportedTargets(src.ext).join(', ');
      return `- **${src.ext}** (${src.name}) [${cleanOrigin}${getFormatPath(src.ext)}] -> Supports: ${targets}`;
    })
    .join('\n');

  return [
    '# Convert Bytes — Full Machine-Readable Catalog (llms-full.txt)',
    '',
    `> Independent online file converter with ${summary.convertibleSourceFormatsCount} unique convertible source formats, ${summary.directConversionPairsCount.toLocaleString('en-US')} direct conversion pairs, and ${summary.allSupportedPairsCount.toLocaleString('en-US')} supported pairs when archive packaging is included.`,
    '',
    '## Summary & Access Rules',
    `- Canonical Origin: ${cleanOrigin}/`,
    `- Sitemap XML: ${cleanOrigin}/sitemap.xml`,
    `- RSS Feed: ${cleanOrigin}/feed.xml`,
    `- Pricing: public website conversions are currently available without a subscription; account requirements vary by feature`,
    `- File size: browser conversion depends on format and device memory; current server-upload limits are displayed before approval, and public URL imports follow the configured deployment limit`,
    `- File retention: website server conversions clean up after delivery. Temporary API download links expire after the configured retention period.`,
    '',
    '## Category Converters',
    categoryLines,
    '',
    '## Specialized Conversion & Compression Tools',
    toolLines,
    '',
    '## Developer REST API Documentation',
    apiLines,
    '',
    '## All Convertible Source Formats & Output Matrices',
    sourceFormatLines,
    '',
    '## Legal & Compliance',
    `- Privacy Policy: ${cleanOrigin}/privacy`,
    `- Terms of Service: ${cleanOrigin}/terms`,
    `- Cookie Policy: ${cleanOrigin}/cookies`,
    `- DMCA & Copyright Policy: ${cleanOrigin}/dmca`,
    `- Contact: ${cleanOrigin}/contact`,
    '',
  ].join('\n');
}

function parseBlogDateToRfc822(dateStr: string): string {
  const parsed = new Date(`${dateStr} 12:00:00 GMT`);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toUTCString();
  }
  return 'Tue, 24 Nov 2026 12:00:00 GMT';
}

export function buildRssFeedXml(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const defaultPubDate = 'Tue, 24 Nov 2026 12:00:00 GMT';
  const summary = getCatalogSummary();

  const items: Array<{
    title: string;
    link: string;
    description: string;
    pubDate: string;
    category: string;
    imageUrl?: string;
  }> = [
    ...BLOG_POSTS.map((post) => ({
      title: post.title,
      link: `${cleanOrigin}/blog/${post.id}`,
      description: post.summary,
      pubDate: parseBlogDateToRfc822(post.date),
      category: post.category,
      imageUrl: `${cleanOrigin}${post.imageUrl}`,
    })),
    {
      title: `Convert Bytes — Free Online File Converter (${summary.uniqueFormatsCount} Unique Formats)`,
      link: `${cleanOrigin}/`,
      description: `Convert documents, images, videos, audio tracks, spreadsheets, ebooks, fonts, and archives across ${summary.convertibleSourceFormatsCount} live engines with temporary server processing where needed.`,
      pubDate: defaultPubDate,
      category: 'File Converters',
    },
    ...FEATURED_SITELINKS.map((item) => ({
      title: item.label,
      link: `${cleanOrigin}${item.href}`,
      description: item.summary,
      pubDate: 'Sun, 22 Nov 2026 12:00:00 GMT',
      category: 'Online Converters',
    })),
    ...CATEGORY_CONVERTER_ROUTES.map((cat) => ({
      title: cat.title,
      link: `${cleanOrigin}/${cat.slug}`,
      description: `Online ${cat.label.toLowerCase()} converter supporting ${cat.defaultFrom} to ${cat.defaultTo} and dozens of formats free.`,
      pubDate: 'Sun, 22 Nov 2026 12:00:00 GMT',
      category: cat.label,
    })),
  ];

  const seenLinks = new Set<string>();
  const uniqueItems = items.filter((it) => {
    if (seenLinks.has(it.link)) return false;
    seenLinks.add(it.link);
    return true;
  });

  const itemXml = uniqueItems
    .map(
      (it) =>
        `    <item>\n      <title>${escapeXmlText(it.title)}</title>\n      <link>${escapeXmlText(it.link)}</link>\n      <guid isPermaLink="true">${escapeXmlText(it.link)}</guid>\n      <pubDate>${it.pubDate}</pubDate>\n      <category>${escapeXmlText(it.category)}</category>\n      <description>${escapeXmlText(it.description)}</description>${
          it.imageUrl ? `\n      <enclosure url="${escapeXmlText(it.imageUrl)}" length="240000" type="image/png" />` : ''
        }\n    </item>`
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Convert Bytes — Format Conversion Guides &amp; Online Converters</title>',
    `    <link>${escapeXmlText(cleanOrigin)}/blog</link>`,
    `    <atom:link href="${escapeXmlText(cleanOrigin)}/feed.xml" rel="self" type="application/rss+xml" />`,
    `    <description>Latest format conversion guides, format comparisons, and ${summary.convertibleSourceFormatsCount} live self-contained converters across ${summary.uniqueFormatsCount} unique formats.</description>`,
    '    <language>en</language>',
    `    <lastBuildDate>${defaultPubDate}</lastBuildDate>`,
    itemXml,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

export function buildWebManifest(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return JSON.stringify(
    {
      name: 'Convert Bytes: File Converter',
      short_name: 'Convert Bytes',
      description: 'Convert supported files for free. Browser conversion is available for compatible formats.',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#141414',
      theme_color: '#b5302d',
      icons: [
        {
          src: `${cleanOrigin}/favicon.svg`,
          sizes: 'any',
          type: 'image/svg+xml',
        },
        {
          src: `${cleanOrigin}/favicon.ico`,
          sizes: '48x48',
          type: 'image/x-icon',
        },
      ],
    },
    null,
    2
  );
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const HIGH_PRIORITY_SITELINK_PATHS = new Set([
  '/pdf-converter',
  '/image-converter',
  '/pdf-to-docx',
  '/docx-to-pdf',
  '/wav-to-mp3',
  '/jpg-to-png',
  '/mp4-to-mp3',
  '/webp-to-jpg',
  '/webp-to-png',
  '/mov-to-mp4',
  '/jfif-to-jpg',
  '/pdf-to-jpg',
  '/compress-video',
]);

export type SitemapSegment = 'core' | 'pairs' | 'blog';

export interface BuildSitemapOptions {
  includeLastmod?: boolean;
  lastmod?: string;
  segment?: SitemapSegment;
}

export function buildSitemapIndexXml(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const segments: SitemapSegment[] = ['core', 'pairs', 'blog'];
  const body = segments
    .map((segment) => `  <sitemap><loc>${escapeXmlText(`${cleanOrigin}/sitemap-${segment}.xml`)}</loc></sitemap>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

export function buildSitemapXml(
  origin: string,
  options: BuildSitemapOptions = {}
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const includeLastmod = options.includeLastmod !== false;
  const currentDate = new Date().toISOString().slice(0, 10);
  const customLastmod = typeof options.lastmod === 'string' ? options.lastmod.trim() : '';
  const resolvedLastmod = includeLastmod ? customLastmod || currentDate : undefined;

  const urls: Array<{ loc: string; priority: string; changefreq: string; lastmod?: string }> = [
    { loc: `${cleanOrigin}/`, priority: '1.0', changefreq: 'weekly', lastmod: resolvedLastmod },
  ];

  for (const cat of CATEGORY_CONVERTER_ROUTES) {
    const p = `/${cat.slug}`;
    urls.push({
      loc: `${cleanOrigin}${p}`,
      priority: HIGH_PRIORITY_SITELINK_PATHS.has(p) ? '0.95' : '0.9',
      changefreq: 'weekly',
      lastmod: resolvedLastmod,
    });
  }

  for (const tool of TOOL_ROUTES) {
    if (NON_INDEXABLE_TOOL_PATHS.has(tool.path)) continue;
    urls.push({
      loc: `${cleanOrigin}${tool.path}`,
      priority: HIGH_PRIORITY_SITELINK_PATHS.has(tool.path) ? '0.95' : '0.85',
      changefreq: 'weekly',
      lastmod: resolvedLastmod,
    });
  }

  for (const apiPage of API_PAGE_ROUTES) {
    urls.push({
      loc: `${cleanOrigin}${apiPage.path}`,
      priority: '0.8',
      changefreq: 'monthly',
      lastmod: resolvedLastmod,
    });
  }

  const seenFormats = new Set<string>();
  for (const fmt of FORMAT_CATALOG) {
    if (fmt.targets.length === 0) continue;
    const path = getFormatPath(fmt.ext);
    if (!seenFormats.has(path)) {
      seenFormats.add(path);
      urls.push({
        loc: `${cleanOrigin}${path}`,
        priority: HIGH_PRIORITY_SITELINK_PATHS.has(path) ? '0.95' : '0.8',
        changefreq: 'weekly',
        lastmod: resolvedLastmod,
      });
    }
  }

  for (const popular of POPULAR_CONVERSION_LINKS) {
    urls.push({
      loc: `${cleanOrigin}${popular.href}`,
      priority: HIGH_PRIORITY_SITELINK_PATHS.has(popular.href) ? '0.95' : '0.9',
      changefreq: 'weekly',
      lastmod: resolvedLastmod,
    });
  }

  for (const src of getAllConvertibleSourceFormats()) {
    for (const target of getSupportedTargets(src.ext)) {
      if (src.ext === target || !isDirectPairConversion(src.ext, target)) continue;
      const p = getPairPath(src.ext, target);
      urls.push({
        loc: `${cleanOrigin}${p}`,
        priority: HIGH_PRIORITY_SITELINK_PATHS.has(p) ? '0.95' : '0.7',
        changefreq: 'monthly',
        lastmod: resolvedLastmod,
      });
    }
  }

  const infoPaths = [
    '/pricing',
    '/security',
    '/about',
    '/blog',
    '/privacy',
    '/terms',
    '/cookies',
    '/dmca',
    '/contact',
    '/status',
  ];
  for (const p of infoPaths) {
    urls.push({
      loc: `${cleanOrigin}${p}`,
      priority: p === '/blog' ? '0.8' : '0.6',
      changefreq: p === '/blog' || p === '/status' ? 'weekly' : 'monthly',
      lastmod: resolvedLastmod,
    });
  }

  for (const post of BLOG_POSTS) {
    urls.push({
      loc: `${cleanOrigin}/blog/${post.id}`,
      priority: '0.85',
      changefreq: 'monthly',
      lastmod: resolvedLastmod,
    });
  }

  const seenLocs = new Set<string>();
  const uniqueUrls = urls.filter((u) => {
    if (seenLocs.has(u.loc)) return false;
    seenLocs.add(u.loc);
    if (!options.segment) return true;
    const path = u.loc.slice(cleanOrigin.length) || '/';
    const segment: SitemapSegment = path.startsWith('/blog/')
      ? 'blog'
      : /^\/[a-z0-9]+-to-[a-z0-9]+$/.test(path)
        ? 'pairs'
        : 'core';
    return segment === options.segment;
  });

  const body = uniqueUrls
    .map((u) => {
      const lastmodTag = u.lastmod ? `<lastmod>${escapeXmlText(u.lastmod)}</lastmod>` : '';
      return `  <url><loc>${escapeXmlText(u.loc)}</loc>${lastmodTag}<changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}
