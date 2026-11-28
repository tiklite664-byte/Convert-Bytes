export type FormatCategoryId =
  | 'documents'
  | 'images'
  | 'video'
  | 'audio'
  | 'spreadsheets'
  | 'slides'
  | 'ebooks'
  | 'archives'
  | 'vector'
  | 'cad'
  | 'fonts';

export interface FormatCategory {
  id: FormatCategoryId;
  label: string;
  count: number;
}

export interface FormatEntry {
  ext: string;
  name: string;
  category: FormatCategoryId;
  description: string;
  targets: string[];
  engine?: string;
}

export interface CommonConversion {
  from: string;
  to: string;
  label: string;
  category: FormatCategoryId;
}

export const FORMAT_CATEGORIES: FormatCategory[] = [
  { id: 'documents', label: 'Documents', count: 23 },
  { id: 'images', label: 'Images', count: 43 },
  { id: 'video', label: 'Video', count: 28 },
  { id: 'audio', label: 'Audio', count: 21 },
  { id: 'spreadsheets', label: 'Spreadsheets', count: 9 },
  { id: 'slides', label: 'Slides', count: 11 },
  { id: 'ebooks', label: 'E-books', count: 22 },
  { id: 'archives', label: 'Archives', count: 39 },
  { id: 'vector', label: 'Vector', count: 14 },
  { id: 'cad', label: 'CAD', count: 3 },
  { id: 'fonts', label: 'Fonts', count: 5 },
];

const DOC_TEXT_TARGETS = ['PDF', 'DOCX', 'ODT', 'HTML', 'MD', 'TXT', 'RTF', 'EPUB'];
const PDF_TARGETS = ['DOCX', 'TXT', 'MD', 'HTML', 'RTF', 'ODT', 'EPUB', 'PNG', 'JPG', 'WEBP', 'TIFF'];
const IMAGE_TARGETS = ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'BMP', 'TIFF', 'ICO', 'AVIF', 'PDF', 'TGA', 'PPM', 'EPS'];
const VIDEO_TARGETS = ['MP4', 'WEBM', 'MKV', 'AVI', 'MOV', 'FLV', 'WMV', 'M4V', '3GP', 'OGV', 'TS', 'GIF', 'MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS'];
const AUDIO_TARGETS = ['MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS', 'M4A', 'WMA', 'AIFF', 'AC3', 'MP4'];
const SHEET_TARGETS = ['XLSX', 'CSV', 'TSV', 'ODS', 'JSON', 'YAML', 'XML', 'HTML', 'TXT', 'PDF'];
const SLIDE_TARGETS = ['PDF', 'TXT', 'HTML', 'MD', 'DOCX'];
const ARCHIVE_TARGETS = ['ZIP', 'TAR', 'TGZ', 'TAR.GZ', 'GZ'];
const VECTOR_TARGETS = ['PNG', 'JPG', 'WEBP', 'TIFF', 'PDF', 'EPS', 'PS'];

export const FORMAT_CATALOG: FormatEntry[] = [
  // Documents (23)
  { ext: 'ABW', name: 'AbiWord Document', category: 'documents', description: 'AbiWord XML document', targets: ['TXT', 'HTML', 'MD', 'PDF', 'DOCX'], engine: 'XML Document Parser' },
  { ext: 'DJVU', name: 'DjVu Document', category: 'documents', description: 'Scanned document container', targets: [], engine: 'DjVu Proprietary' },
  { ext: 'DOC', name: 'Word 97-2003 Document', category: 'documents', description: 'Legacy Microsoft Word binary', targets: ['TXT', 'PDF', 'HTML'], engine: 'Binary Text Extractor' },
  { ext: 'DOCM', name: 'Word Macro-Enabled', category: 'documents', description: 'Office Open XML macro document', targets: ['PDF', 'HTML', 'MD', 'TXT', 'RTF', 'DOCX'], engine: 'Mammoth + PDF-Lib' },
  { ext: 'DOCX', name: 'Microsoft Word', category: 'documents', description: 'Office Open XML document', targets: ['PDF', 'HTML', 'MD', 'TXT', 'RTF', 'ODT', 'EPUB'], engine: 'Mammoth + PDF-Lib' },
  { ext: 'DOT', name: 'Word 97-2003 Template', category: 'documents', description: 'Legacy Word template', targets: [], engine: 'Legacy Binary' },
  { ext: 'DOTX', name: 'Word Template', category: 'documents', description: 'Office Open XML template', targets: ['PDF', 'HTML', 'MD', 'TXT', 'DOCX'], engine: 'Mammoth + PDF-Lib' },
  { ext: 'HTML', name: 'HyperText Markup', category: 'documents', description: 'Web markup document', targets: ['PDF', 'PNG', 'JPG', 'WEBP', 'DOCX', 'MD', 'TXT', 'RTF', 'ODT', 'EPUB'], engine: 'Canvas + Turndown + PDF-Lib' },
  { ext: 'HWP', name: 'Hangul Word Processor', category: 'documents', description: 'Hancom document format', targets: [], engine: 'Proprietary Container' },
  { ext: 'HWPX', name: 'Hangul Open XML', category: 'documents', description: 'Hancom OWPML archive', targets: ['TXT', 'HTML', 'PDF'], engine: 'XML Extractor' },
  { ext: 'LWP', name: 'Lotus Word Pro', category: 'documents', description: 'IBM Lotus Word Pro file', targets: [], engine: 'Legacy Binary' },
  { ext: 'MD', name: 'Markdown', category: 'documents', description: 'Lightweight markup text', targets: ['HTML', 'PDF', 'DOCX', 'TXT', 'RTF', 'ODT', 'EPUB'], engine: 'Marked + PDF-Lib' },
  { ext: 'ODT', name: 'OpenDocument Text', category: 'documents', description: 'OpenOffice / LibreOffice text', targets: ['PDF', 'DOCX', 'HTML', 'MD', 'TXT', 'RTF', 'EPUB'], engine: 'ODF XML Engine' },
  { ext: 'PAGES', name: 'Apple Pages', category: 'documents', description: 'macOS iWork Pages package', targets: [], engine: 'Apple Proprietary' },
  { ext: 'PDF', name: 'Portable Document Format', category: 'documents', description: 'Cross-platform fixed-layout document', targets: PDF_TARGETS, engine: 'PDF-Parse + Sharp' },
  { ext: 'RST', name: 'reStructuredText', category: 'documents', description: 'Technical documentation markup', targets: ['HTML', 'MD', 'TXT', 'PDF', 'DOCX'], engine: 'Text + PDF-Lib' },
  { ext: 'RTF', name: 'Rich Text Format', category: 'documents', description: 'Cross-platform formatted text', targets: ['TXT', 'HTML', 'MD', 'PDF', 'DOCX'], engine: 'RTF Parser' },
  { ext: 'SDW', name: 'StarOffice Writer', category: 'documents', description: 'Legacy StarOffice text file', targets: [], engine: 'Legacy Binary' },
  { ext: 'TEX', name: 'LaTeX Source', category: 'documents', description: 'TeX typesetting source file', targets: ['TXT', 'MD', 'HTML', 'PDF', 'DOCX'], engine: 'LaTeX Text Renderer' },
  { ext: 'TXT', name: 'Plain Text', category: 'documents', description: 'UTF-8 unformatted text file', targets: DOC_TEXT_TARGETS.filter(t => t !== 'TXT'), engine: 'Document Composer' },
  { ext: 'WPD', name: 'WordPerfect Document', category: 'documents', description: 'Corel WordPerfect file', targets: [], engine: 'Legacy Binary' },
  { ext: 'WPS', name: 'Microsoft Works', category: 'documents', description: 'Legacy Works document', targets: [], engine: 'Legacy Binary' },
  { ext: 'ZABW', name: 'Compressed AbiWord', category: 'documents', description: 'Gzipped AbiWord document', targets: ['TXT', 'HTML', 'PDF'], engine: 'Zlib + XML Parser' },

  // Images (43)
  ...['3FR', 'ARW', 'CR2', 'CR3', 'CRW', 'DCR', 'DNG', 'ERF', 'MOS', 'MRW', 'NEF', 'ORF', 'PEF', 'RAF', 'RAW', 'RW2', 'X3F'].map(
    (ext): FormatEntry => ({
      ext,
      name: `${ext} Camera RAW`,
      category: 'images',
      description: 'Digital camera sensor raw image',
      targets: [],
      engine: 'Camera RAW',
    })
  ),
  ...[
    { ext: 'AVIF', name: 'AV1 Image File', desc: 'Next-gen AV1 compressed image' },
    { ext: 'BMP', name: 'Bitmap Image', desc: 'Uncompressed raster bitmap' },
    { ext: 'EPS', name: 'Encapsulated PostScript', desc: 'PostScript graphic container' },
    { ext: 'EXR', name: 'OpenEXR', desc: 'High dynamic range raster image' },
    { ext: 'GIF', name: 'Graphics Interchange Format', desc: 'Animated or indexed raster image' },
    { ext: 'HEIC', name: 'High Efficiency Image', desc: 'HEVC-encoded Apple photo' },
    { ext: 'HEIF', name: 'High Efficiency Image Format', desc: 'ISO base media image' },
    { ext: 'ICNS', name: 'Apple Icon Image', desc: 'macOS application icon bundle' },
    { ext: 'ICO', name: 'Windows Icon', desc: 'Multi-resolution favicon / icon' },
    { ext: 'JBIG', name: 'JBIG Bi-level Image', desc: 'Lossless bi-level facsimile image' },
    { ext: 'JFIF', name: 'JPEG File Interchange', desc: 'JPEG interchange bitmap' },
    { ext: 'JPEG', name: 'JPEG Image', desc: 'Lossy photographic raster image' },
    { ext: 'JPG', name: 'JPG Image', desc: 'Lossy photographic raster image' },
    { ext: 'ODD', name: 'OpenDocument Drawing Data', desc: 'ODF drawing container' },
    { ext: 'ODG', name: 'OpenDocument Graphics', desc: 'LibreOffice Draw file' },
    { ext: 'PNG', name: 'Portable Network Graphics', desc: 'Lossless raster with alpha channel' },
    { ext: 'PPM', name: 'Portable Pixmap', desc: 'Netpbm color image format' },
    { ext: 'PS', name: 'PostScript', desc: 'Adobe page description language' },
    { ext: 'PSD', name: 'Adobe Photoshop', desc: 'Layered Photoshop raster file' },
    { ext: 'SVG', name: 'Scalable Vector Graphics', desc: 'XML-based vector illustration' },
    { ext: 'TGA', name: 'Truevision TARGA', desc: 'Game & VFX raster texture' },
    { ext: 'TIF', name: 'Tagged Image File', desc: 'Print-grade lossless raster' },
    { ext: 'TIFF', name: 'Tagged Image File Format', desc: 'Multi-page lossless raster' },
    { ext: 'WEBP', name: 'WebP Image', desc: 'Modern web raster with alpha' },
    { ext: 'XCF', name: 'GIMP Image', desc: 'GIMP native layered image' },
    { ext: 'XPS', name: 'Open XML Paper', desc: 'Microsoft fixed document' },
  ].map((item): FormatEntry => {
    const live = !['EPS', 'HEIC', 'HEIF', 'ICNS', 'JBIG', 'ODD', 'ODG', 'PS', 'PSD', 'XCF', 'XPS'].includes(item.ext);
    return {
      ext: item.ext,
      name: item.name,
      category: 'images',
      description: item.desc,
      targets: live ? IMAGE_TARGETS.filter((t) => t !== item.ext) : [],
      engine: live ? 'Sharp + FFmpeg' : 'Specialized Container',
    };
  }),

  // Video (28)
  ...[
    { ext: '3G2', live: true },
    { ext: '3GP', live: true },
    { ext: 'ASF', live: true },
    { ext: 'AVI', live: true },
    { ext: 'CAVS', live: false },
    { ext: 'DV', live: true },
    { ext: 'DVR', live: false },
    { ext: 'FLV', live: true },
    { ext: 'GIF', live: true },
    { ext: 'M2TS', live: false },
    { ext: 'M4V', live: true },
    { ext: 'MKV', live: true },
    { ext: 'MOD', live: true },
    { ext: 'MOV', live: true },
    { ext: 'MP4', live: true },
    { ext: 'MPEG', live: true },
    { ext: 'MPG', live: true },
    { ext: 'MTS', live: false },
    { ext: 'MXF', live: true },
    { ext: 'OGV', live: true },
    { ext: 'RM', live: false },
    { ext: 'RMVB', live: false },
    { ext: 'SWF', live: false },
    { ext: 'TS', live: false },
    { ext: 'VOB', live: true },
    { ext: 'WEBM', live: true },
    { ext: 'WMV', live: true },
    { ext: 'WTV', live: false },
  ].map((v): FormatEntry => ({
    ext: v.ext,
    name: `${v.ext} Video`,
    category: 'video',
    description: v.live ? `FFmpeg-powered ${v.ext} media stream` : `Legacy ${v.ext} media container`,
    targets: v.live
      ? v.ext === 'GIF'
        ? VIDEO_TARGETS.filter((t) => !['GIF', 'MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS'].includes(t))
        : VIDEO_TARGETS.filter((t) => t !== v.ext)
      : [],
    engine: v.live ? 'FFmpeg 4.4' : 'Legacy Broadcast',
  })),

  // Audio (21)
  ...[
    { ext: 'AAC', live: true },
    { ext: 'AC3', live: true },
    { ext: 'AIF', live: true },
    { ext: 'AIFC', live: true },
    { ext: 'AIFF', live: true },
    { ext: 'AMR', live: true },
    { ext: 'AU', live: true },
    { ext: 'CAF', live: true },
    { ext: 'FLAC', live: true },
    { ext: 'M4A', live: true },
    { ext: 'M4B', live: true },
    { ext: 'MP3', live: true },
    { ext: 'OGA', live: true },
    { ext: 'OGG', live: true },
    { ext: 'OPUS', live: true },
    { ext: 'RA', live: false },
    { ext: 'RAM', live: false },
    { ext: 'VOC', live: true },
    { ext: 'WAV', live: true },
    { ext: 'WEBA', live: true },
    { ext: 'WMA', live: true },
  ].map((a): FormatEntry => ({
    ext: a.ext,
    name: `${a.ext} Audio`,
    category: 'audio',
    description: a.live ? `Digital audio stream (${a.ext})` : `Legacy RealAudio stream`,
    targets: a.live ? AUDIO_TARGETS.filter((t) => t !== a.ext) : [],
    engine: a.live ? 'FFmpeg Audio' : 'Legacy Stream',
  })),

  // Spreadsheets (9)
  { ext: 'CSV', name: 'Comma-Separated Values', category: 'spreadsheets', description: 'Tabular plain-text dataset', targets: SHEET_TARGETS.filter(t => t !== 'CSV'), engine: 'SheetJS + PDF-Lib' },
  { ext: 'JSON', name: 'JavaScript Object Notation', category: 'spreadsheets', description: 'Structured JSON records', targets: SHEET_TARGETS.filter(t => t !== 'JSON'), engine: 'SheetJS + YAML' },
  { ext: 'NUMBERS', name: 'Apple Numbers', category: 'spreadsheets', description: 'macOS spreadsheet package', targets: [], engine: 'Apple Proprietary' },
  { ext: 'ODS', name: 'OpenDocument Spreadsheet', category: 'spreadsheets', description: 'LibreOffice Calc workbook', targets: SHEET_TARGETS.filter(t => t !== 'ODS'), engine: 'SheetJS' },
  { ext: 'TSV', name: 'Tab-Separated Values', category: 'spreadsheets', description: 'Tab-delimited data table', targets: SHEET_TARGETS.filter(t => t !== 'TSV'), engine: 'SheetJS' },
  { ext: 'XLS', name: 'Excel 97-2003', category: 'spreadsheets', description: 'Legacy Excel binary workbook', targets: SHEET_TARGETS.filter(t => t !== 'XLS'), engine: 'SheetJS' },
  { ext: 'XLSX', name: 'Microsoft Excel', category: 'spreadsheets', description: 'Office Open XML workbook', targets: SHEET_TARGETS.filter(t => t !== 'XLSX'), engine: 'SheetJS + PDF-Lib' },
  { ext: 'XML', name: 'Extensible Markup Language', category: 'spreadsheets', description: 'Structured XML data and nested records', targets: SHEET_TARGETS.filter(t => t !== 'XML'), engine: 'XML AST Parser + SheetJS' },
  { ext: 'YAML', name: 'YAML Data', category: 'spreadsheets', description: 'Human-readable config & data', targets: SHEET_TARGETS.filter(t => t !== 'YAML'), engine: 'js-yaml + SheetJS' },

  // Slides (11)
  { ext: 'DPS', name: 'Kingsoft Presentation', category: 'slides', description: 'WPS Presentation file', targets: [], engine: 'Proprietary' },
  { ext: 'ET', name: 'WPS Table', category: 'slides', description: 'WPS binary deck', targets: [], engine: 'Proprietary' },
  { ext: 'KEY', name: 'Apple Keynote', category: 'slides', description: 'macOS Keynote deck', targets: [], engine: 'Apple Proprietary' },
  { ext: 'ODP', name: 'OpenDocument Presentation', category: 'slides', description: 'LibreOffice Impress deck', targets: SLIDE_TARGETS, engine: 'ODF XML Slide Parser' },
  { ext: 'POT', name: 'PowerPoint Template 97-2003', category: 'slides', description: 'Legacy slide template', targets: [], engine: 'Legacy Binary' },
  { ext: 'POTX', name: 'PowerPoint Template', category: 'slides', description: 'Open XML slide template', targets: SLIDE_TARGETS, engine: 'PPTX XML Parser' },
  { ext: 'PPS', name: 'PowerPoint Show 97-2003', category: 'slides', description: 'Legacy slide show', targets: [], engine: 'Legacy Binary' },
  { ext: 'PPSX', name: 'PowerPoint Slide Show', category: 'slides', description: 'Open XML slide show', targets: SLIDE_TARGETS, engine: 'PPTX XML Parser' },
  { ext: 'PPT', name: 'PowerPoint 97-2003', category: 'slides', description: 'Legacy PowerPoint binary', targets: [], engine: 'Legacy Binary' },
  { ext: 'PPTX', name: 'Microsoft PowerPoint', category: 'slides', description: 'Office Open XML presentation', targets: SLIDE_TARGETS, engine: 'PPTX XML + PDF-Lib' },
  { ext: 'PDF', name: 'PDF Presentation', category: 'slides', description: 'Fixed-layout slide deck', targets: PDF_TARGETS, engine: 'PDF-Parse + Sharp' },

  // E-books (22)
  ...['AZW', 'AZW3', 'AZW4', 'CBC', 'CBR', 'CHM', 'HTMLZ', 'LIT', 'LRF', 'MOBI', 'PDB', 'PML', 'PRC', 'RB', 'SNB', 'TCR', 'TXTZ'].map(
    (ext): FormatEntry => ({
      ext,
      name: `${ext} E-book`,
      category: 'ebooks',
      description: 'Digital reader e-book format',
      targets: [],
      engine: 'Reader Container',
    })
  ),
  { ext: 'CBZ', name: 'Comic Book ZIP', category: 'ebooks', description: 'ZIP-archived comic image pages', targets: ['PDF', 'ZIP', 'TAR'], engine: 'AdmZip + PDF-Lib' },
  { ext: 'EPUB', name: 'Electronic Publication', category: 'ebooks', description: 'Open e-book XHTML archive', targets: ['PDF', 'DOCX', 'TXT', 'HTML', 'MD', 'FB2'], engine: 'EPUB XML + PDF-Lib' },
  { ext: 'FB2', name: 'FictionBook 2.0', category: 'ebooks', description: 'XML-based e-book format', targets: ['EPUB', 'PDF', 'TXT', 'HTML', 'MD', 'DOCX'], engine: 'FB2 XML Parser' },
  { ext: 'HTM', name: 'HTML E-book', category: 'ebooks', description: 'Single-file HTML book', targets: ['EPUB', 'PDF', 'TXT', 'MD', 'DOCX'], engine: 'Marked + EPUB' },
  { ext: 'PDF', name: 'PDF E-book', category: 'ebooks', description: 'Portable document e-book', targets: PDF_TARGETS, engine: 'PDF-Parse + Sharp' },

  // Archives (39)
  ...['7Z', 'ACE', 'ALZ', 'ARC', 'ARJ', 'BZ', 'CAB', 'CPIO', 'DEB', 'DMG', 'IMG', 'ISO', 'LHA', 'LZ', 'LZMA', 'LZO', 'RAR', 'RPM', 'RZ', 'TAR.7Z', 'TAR.BZ', 'TAR.BZ2', 'TAR.LZ', 'TAR.LZMA', 'TAR.LZO', 'TAR.XZ', 'TAR.Z', 'TBZ', 'TBZ2', 'TZ', 'XZ', 'Z'].map(
    (ext): FormatEntry => ({
      ext,
      name: `${ext} Archive`,
      category: 'archives',
      description: 'Compressed archive package',
      targets: [],
      engine: 'Archive Format',
    })
  ),
  { ext: 'BZ2', name: 'Bzip2 Compressed', category: 'archives', description: 'Bzip2 stream archive', targets: ['ZIP', 'TAR', 'TGZ', 'GZ'], engine: 'seek-bzip + Archiver' },
  { ext: 'GZ', name: 'Gzip Archive', category: 'archives', description: 'GNU zip compressed file', targets: ['ZIP', 'TAR', 'TGZ'], engine: 'Node Zlib + Archiver' },
  { ext: 'JAR', name: 'Java Archive', category: 'archives', description: 'ZIP-based Java bundle', targets: ARCHIVE_TARGETS.filter(t => t !== 'ZIP'), engine: 'AdmZip + Archiver' },
  { ext: 'TAR', name: 'Tape Archive', category: 'archives', description: 'POSIX uncompressed tar archive', targets: ARCHIVE_TARGETS.filter(t => t !== 'TAR'), engine: 'Node Tar + Archiver' },
  { ext: 'TAR.GZ', name: 'Gzipped Tarball', category: 'archives', description: 'Compressed Unix tarball', targets: ARCHIVE_TARGETS.filter(t => t !== 'TAR.GZ' && t !== 'TGZ'), engine: 'Node Tar + Zlib' },
  { ext: 'TGZ', name: 'TGZ Tarball', category: 'archives', description: 'Gzipped tar archive', targets: ARCHIVE_TARGETS.filter(t => t !== 'TGZ' && t !== 'TAR.GZ'), engine: 'Node Tar + Zlib' },
  { ext: 'ZIP', name: 'ZIP Archive', category: 'archives', description: 'Universal compressed archive', targets: ARCHIVE_TARGETS.filter(t => t !== 'ZIP'), engine: 'AdmZip + Archiver' },

  // Vector (14)
  {
    ext: 'AI',
    name: 'Adobe Illustrator Artwork',
    category: 'vector',
    description: 'PDF-compatible Adobe Illustrator vector artwork',
    targets: ['PDF', 'PNG', 'JPG', 'WEBP', 'TIFF'],
    engine: 'PDF-Lib + PDF.js + Sharp',
  },
  ...['CDR', 'CGM', 'EMF', 'SK'].map((ext): FormatEntry => ({
    ext,
    name: `${ext} Vector`,
    category: 'vector',
    description: 'Vector illustration format',
    targets: [],
    engine: 'Vector Proprietary',
  })),
  { ext: 'EPS', name: 'Encapsulated PostScript', category: 'vector', description: 'PostScript vector graphic', targets: [], engine: 'PostScript Export Target' },
  { ext: 'GEOJSON', name: 'GeoJSON Geographic Data', category: 'vector', description: 'JSON geospatial feature collection', targets: ['KML', 'KMZ', 'GPX', 'CSV', 'PDF', 'JSON', 'TXT'], engine: 'GeoJSON Processor' },
  { ext: 'GPX', name: 'GPS Exchange Format', category: 'vector', description: 'XML track and waypoint data', targets: ['KML', 'GEOJSON', 'CSV', 'PDF', 'TXT'], engine: 'GPX Track Parser' },
  { ext: 'KML', name: 'Keyhole Markup Language', category: 'vector', description: 'Google Earth geographic XML data', targets: ['GEOJSON', 'KMZ', 'GPX', 'CSV', 'PDF', 'SVG', 'TXT'], engine: 'GIS XML Parser' },
  { ext: 'KMZ', name: 'Keyhole Markup Zipped', category: 'vector', description: 'Zipped Google Earth KML container', targets: ['KML', 'GEOJSON', 'GPX', 'PDF', 'ZIP'], engine: 'KMZ Decompressor' },
  { ext: 'PDF', name: 'Vector PDF', category: 'vector', description: 'Vector-preserving PDF page', targets: PDF_TARGETS, engine: 'PDF-Parse + Sharp' },
  { ext: 'PS', name: 'PostScript', category: 'vector', description: 'Adobe PostScript vector', targets: [], engine: 'PostScript Export Target' },
  { ext: 'SVG', name: 'Scalable Vector Graphics', category: 'vector', description: 'W3C XML vector graphic', targets: VECTOR_TARGETS, engine: 'Sharp libvips' },
  { ext: 'WMF', name: 'Windows Metafile', category: 'vector', description: 'Windows vector graphic', targets: [], engine: 'Windows Metafile' },

  // CAD (3)
  { ext: 'DWF', name: 'Design Web Format', category: 'cad', description: 'Autodesk compressed drawing', targets: [], engine: 'Autodesk DWF' },
  { ext: 'DWG', name: 'AutoCAD Drawing', category: 'cad', description: 'Autodesk proprietary CAD binary', targets: [], engine: 'Autodesk DWG' },
  { ext: 'DXF', name: 'Drawing Exchange Format', category: 'cad', description: 'ASCII CAD vector geometry', targets: ['SVG', 'PNG', 'JPG', 'PDF'], engine: 'DXF Geometry Renderer' },

  // Fonts (5)
  { ext: 'EOT', name: 'Embedded OpenType', category: 'fonts', description: 'Legacy IE web font', targets: [], engine: 'Font Container' },
  { ext: 'OTF', name: 'OpenType Font', category: 'fonts', description: 'PostScript/CFF outline font', targets: ['WOFF', 'PNG', 'JPG', 'PDF'], engine: 'Canvas + WOFF' },
  { ext: 'TTF', name: 'TrueType Font', category: 'fonts', description: 'Quadratic spline outline font', targets: ['WOFF', 'PNG', 'JPG', 'PDF'], engine: 'Canvas + WOFF' },
  { ext: 'WOFF', name: 'Web Open Font Format', category: 'fonts', description: 'Compressed web font container', targets: ['TTF', 'PNG', 'PDF'], engine: 'WOFF Zlib Engine' },
  { ext: 'WOFF2', name: 'WOFF 2.0', category: 'fonts', description: 'Brotli-compressed web font', targets: [], engine: 'Brotli Font' },
];

export const COMMON_CONVERSIONS: CommonConversion[] = [
  { from: 'PDF', to: 'DOCX', label: 'editable Word document', category: 'documents' },
  { from: 'PDF', to: 'JPG', label: 'high-DPI JPEG pages', category: 'documents' },
  { from: 'DOCX', to: 'PDF', label: 'print-ready PDF', category: 'documents' },
  { from: 'HTML', to: 'TXT', label: 'plain text export', category: 'documents' },
  { from: 'PNG', to: 'WEBP', label: 'modern compressed web image', category: 'images' },
  { from: 'WEBP', to: 'PNG', label: 'lossless transparent PNG', category: 'images' },
  { from: 'WEBP', to: 'JPG', label: 'universal JPEG photo', category: 'images' },
  { from: 'JPG', to: 'PDF', label: 'single-page PDF document', category: 'images' },
  { from: 'SVG', to: 'PNG', label: 'transparent high-DPI raster', category: 'images' },
  { from: 'MOV', to: 'MP4', label: 'universal H.264 MP4 video', category: 'video' },
  { from: 'MP4', to: 'MP3', label: 'extract stereo MP3 audio', category: 'video' },
  { from: 'MP4', to: 'GIF', label: 'animated looping GIF', category: 'video' },
  { from: 'MP4', to: 'WEBM', label: 'web-optimized VP9 stream', category: 'video' },
  { from: 'MP3', to: 'MP4', label: 'MP3 audio in MP4 container', category: 'audio' },
  { from: 'WAV', to: 'MP3', label: 'compressed stereo audio', category: 'audio' },
  { from: 'FLAC', to: 'MP3', label: 'portable MP3 track', category: 'audio' },
  { from: 'OGG', to: 'WAV', label: 'uncompressed PCM audio', category: 'audio' },
  { from: 'XLSX', to: 'CSV', label: 'comma-delimited data export', category: 'spreadsheets' },
  { from: 'CSV', to: 'XLSX', label: 'formatted Excel workbook', category: 'spreadsheets' },
  { from: 'JSON', to: 'YAML', label: 'clean configuration file', category: 'spreadsheets' },
  { from: 'PPTX', to: 'PDF', label: 'portable slide deck', category: 'slides' },
  { from: 'EPUB', to: 'PDF', label: 'printable e-book PDF', category: 'ebooks' },
  { from: 'MD', to: 'EPUB', label: 'digital e-reader book', category: 'ebooks' },
  { from: 'ZIP', to: 'TGZ', label: 'Unix gzipped tarball', category: 'archives' },
  { from: 'TAR', to: 'ZIP', label: 'universal ZIP package', category: 'archives' },
  { from: 'SVG', to: 'PDF', label: 'vector print PDF', category: 'vector' },
  { from: 'DXF', to: 'SVG', label: 'clean web CAD schematic', category: 'cad' },
  { from: 'TTF', to: 'WOFF', label: 'compressed web font', category: 'fonts' },
];

export const ANY_FILE_ARCHIVE_TARGETS = ['ZIP', 'TAR', 'TGZ'];
