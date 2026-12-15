import { FORMAT_CATALOG, type FormatCategoryId, type FormatEntry } from '../data/formats';
import {
  getCommonConversionsForCategory,
  getFormatEntry,
  getOptionGroupForTarget,
  getSupportedTargets,
  normalizeExtension,
  type OptionGroup,
} from './conversionLogic';
import { canConvertLocally } from './localConverter';

export interface GuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface ConversionGuide {
  title: string;
  intro: string;
  sections: GuideSection[];
  faqs: GuideFaq[];
}

const ARCHIVE_TARGETS = new Set(['ZIP', 'TAR', 'TGZ', 'TAR.GZ', 'GZ', 'BZ2']);
const LOSSY_IMAGE_TARGETS = new Set(['JPG', 'JPEG', 'JFIF', 'WEBP', 'AVIF', 'GIF']);
const ALPHA_FORMATS = new Set(['PNG', 'WEBP', 'AVIF', 'GIF', 'TIFF', 'TIF', 'SVG', 'ICO']);
const VECTOR_FORMATS = new Set(['SVG', 'EPS', 'PS', 'AI', 'DXF']);
const PLAIN_TEXT_FORMATS = new Set(['TXT', 'MD', 'RST', 'CSV', 'TSV']);
const FLAT_TABLE_FORMATS = new Set(['CSV', 'TSV']);
const STRUCTURED_DATA_FORMATS = new Set(['JSON', 'YAML', 'XML', 'GEOJSON']);
const LOSSLESS_AUDIO_FORMATS = new Set(['FLAC', 'WAV', 'AIFF', 'AIF', 'AIFC']);
const LOSSY_AUDIO_FORMATS = new Set(['MP3', 'AAC', 'OGG', 'OPUS', 'M4A', 'WMA', 'AC3', 'AMR']);
const VIDEO_FORMATS = new Set([
  'MP4', 'WEBM', 'MKV', 'AVI', 'MOV', 'FLV', 'WMV', 'M4V', '3GP', '3G2', 'OGV', 'MPEG', 'MPG', 'VOB', 'DV', 'MXF', 'ASF', 'GIF',
]);
const AUDIO_FORMATS = new Set([
  'MP3', 'WAV', 'AAC', 'FLAC', 'OGG', 'OPUS', 'M4A', 'M4B', 'WMA', 'AIFF', 'AIF', 'AIFC', 'AC3', 'AMR', 'AU', 'CAF', 'OGA', 'VOC', 'WEBA',
]);

const CATEGORY_LABELS: Record<FormatCategoryId, string> = {
  documents: 'documents',
  images: 'images',
  video: 'video',
  audio: 'audio',
  spreadsheets: 'spreadsheets and structured data',
  slides: 'presentations',
  ebooks: 'e-books',
  archives: 'archives',
  vector: 'vector and geospatial graphics',
  cad: 'CAD drawings',
  fonts: 'fonts',
};

function sentence(text: string): string {
  const trimmed = text.trim().replace(/\.$/, '');
  return trimmed ? `${trimmed}.` : '';
}

function lowerFirst(text: string): string {
  if (!text) return text;
  const firstWord = text.split(/[\s/(-]/)[0] || '';
  if (firstWord.length >= 2 && firstWord === firstWord.toUpperCase() && /[A-Z]/.test(firstWord)) {
    return text;
  }
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function isDirectPair(from: string, to: string): boolean {
  return Boolean(getFormatEntry(from)?.targets.includes(to));
}

function processingRouteText(from: string, to: string, direct: boolean): string {
  if (!direct && ARCHIVE_TARGETS.has(to)) {
    return `This route packages the original ${from} file inside a ${to} archive; it does not decode or change the ${from} content. Server packaging requires upload approval on the website, and the archive should be tested with the software that will extract it.`;
  }
  if (canConvertLocally(from, to)) {
    return `This ${from} to ${to} pair has a browser conversion route, so an eligible file can be processed on your device without a server upload. Browser memory and the selected options can still affect whether a large file completes.`;
  }
  return `This ${from} to ${to} pair does not use the browser-only route. If server processing is needed, the website asks before uploading and shows the current direct-upload limit. Temporary website-job files are cleaned up after delivery.`;
}

function targetUseCases(from: string, to: string, toEntry?: FormatEntry): string[] {
  if (ARCHIVE_TARGETS.has(to)) {
    return [
      `Send or store the original ${from} file in a ${to} container that common archive tools can open.`,
      'Bundle the file for handoff without changing the data inside it.',
      `Choose ZIP for broad recipient compatibility; choose TAR or TGZ when the receiving workflow expects a Unix-style archive.`,
    ];
  }
  if (to === 'PDF') {
    return [
      'Share a fixed-page document for reading or printing.',
      'Reduce accidental editing compared with sending an editable source file.',
      'Check pagination, fonts, images, and tables in the exported pages before sending it as a final copy.',
    ];
  }
  if (PLAIN_TEXT_FORMATS.has(to)) {
    return [
      'Extract readable text or rows for editing, search, scripts, or another application.',
      'Avoid proprietary layout features when plain content is more important than appearance.',
      'Check paragraph order, delimiters, character encoding, and line breaks after conversion.',
    ];
  }
  if (FLAT_TABLE_FORMATS.has(to)) {
    return [
      'Move one flat table into spreadsheet, database, or data-analysis tools.',
      'Inspect headers, dates, leading zeros, and quoted fields before importing the result.',
      'Keep the workbook or structured source if formulas, styling, charts, or multiple sheets matter.',
    ];
  }
  if (STRUCTURED_DATA_FORMATS.has(to)) {
    return [
      'Move records into configuration, API, GIS, or data-processing workflows.',
      'Check nested values, missing fields, data types, and key names in the exported structure.',
      'Keep the source if workbook formatting, formulas, or presentation layout must be preserved.',
    ];
  }
  if (to === 'PNG') {
    return [
      'Use the image in editors or upload forms that require PNG.',
      'Keep supported transparency for logos, icons, screenshots, and graphics.',
      'Expect a larger file than an efficiently compressed photo format, especially for photographs.',
    ];
  }
  if (to === 'JPG' || to === 'JPEG' || to === 'JFIF') {
    return [
      'Share a photo or graphic with apps that expect JPEG.',
      'Trade some image detail for a smaller file by choosing the quality setting deliberately.',
      'Flatten transparency onto a background because JPEG has no alpha channel.',
    ];
  }
  if (to === 'WEBP' || to === 'AVIF') {
    return [
      'Prepare an image for websites or apps that support modern image formats.',
      'Balance quality, dimensions, and file size for faster delivery.',
      'Confirm the destination supports the format and check transparency and color in the result.',
    ];
  }
  if (to === 'GIF') {
    return [
      'Create a short looping animation for chat, email, or simple web embeds.',
      'Trim the clip and limit dimensions or frame rate to control file size.',
      'Expect limited color and no audio in the GIF output.',
    ];
  }
  if (AUDIO_FORMATS.has(to)) {
    return [
      LOSSLESS_AUDIO_FORMATS.has(to)
        ? 'Prepare audio for editing or playback software that expects an uncompressed or lossless format.'
        : 'Create a smaller audio copy for phones, players, podcasts, or sharing.',
      'Choose bitrate, sample rate, and channels for the destination rather than using the maximum by default.',
      'Keep the source recording if future editing or lossless archiving matters.',
    ];
  }
  if (VIDEO_FORMATS.has(to)) {
    return [
      'Make the clip easier to play or share in the destination app or device.',
      'Adjust resolution, frame rate, codec, or compression when file size matters.',
      'Check playback, audio sync, subtitles, and aspect ratio in the exported file.',
    ];
  }
  if (toEntry?.category === 'ebooks') {
    return [
      'Read the content in an e-reader or book application that supports the destination format.',
      'Check chapter order, cover, table of contents, and text reflow after conversion.',
      'Use only unencrypted files you are authorized to convert.',
    ];
  }
  if (toEntry?.category === 'fonts') {
    return [
      'Prepare the typeface for the destination design or web workflow.',
      'Check glyph coverage, family and weight names, and licensing before publishing the font.',
      'Test the converted font in the target application because font tables can change during conversion.',
    ];
  }
  return [
    `Open the content in software or a workflow that specifically requires ${to}.`,
    `Keep ${from} as the editable or archival source when its structure or quality matters.`,
    `Compare the ${to} output with the source before replacing or distributing it.`,
  ];
}

function changeChecks(from: string, to: string, fromEntry?: FormatEntry, toEntry?: FormatEntry): string[] {
  const checks: string[] = [];

  if (ARCHIVE_TARGETS.has(to) && !isDirectPair(from, to)) {
    checks.push(`The ${from} file inside the archive is not converted; a recipient still needs software that can open ${from}.`);
    checks.push('File names, folder paths, timestamps, and permissions can be represented differently by archive tools and operating systems.');
    return checks;
  }

  if (from === 'PDF' && !['PNG', 'JPG', 'JPEG', 'WEBP', 'TIFF', 'TIF'].includes(to)) {
    checks.push('Only selectable PDF text can be extracted reliably. Scanned image-only pages require OCR, which this converter does not provide.');
    checks.push('Columns, tables, footnotes, headers, and reading order may need manual correction in the editable output.');
  }
  if (to === 'PDF' && fromEntry?.category === 'documents') {
    checks.push('Document conversion focuses on content and pagination; complex layout, images, styles, and fonts may change.');
  }
  if (VECTOR_FORMATS.has(from) && !VECTOR_FORMATS.has(to)) {
    checks.push(`Raster output has fixed pixel dimensions. Choose enough width, height, or DPI for the intended display or print size.`);
  }
  if (ALPHA_FORMATS.has(from) && (to === 'JPG' || to === 'JPEG' || to === 'JFIF' || to === 'BMP')) {
    checks.push(`${to} does not preserve an alpha channel, so transparent areas are flattened onto a background.`);
  } else if (ALPHA_FORMATS.has(from) && ALPHA_FORMATS.has(to)) {
    checks.push(`Check that transparency from the ${from} source survived in the ${to} output, especially around soft edges.`);
  }
  if (LOSSY_IMAGE_TARGETS.has(to)) {
    checks.push(`${to} encoding can discard image detail. Compare the result at its intended size and keep the ${from} original.`);
  }
  if (to === 'PNG' && LOSSY_IMAGE_TARGETS.has(from)) {
    checks.push('PNG stores decoded pixels losslessly, but it cannot restore detail already discarded by the source image.');
  }
  if (['TIFF', 'TIF', 'ICO'].includes(from)) {
    checks.push(`${from} files can contain multiple pages, sizes, or color data. Inspect which image was exported and its dimensions.`);
  }
  if (fromEntry?.category === 'spreadsheets' || toEntry?.category === 'spreadsheets') {
    checks.push('Formulas, styling, charts, merged cells, multiple sheets, and nested structures may not survive when the destination represents data differently.');
    checks.push('Review dates, leading zeros, decimal separators, blank cells, and header names before importing the result.');
  }
  if (AUDIO_FORMATS.has(from) || AUDIO_FORMATS.has(to)) {
    if (LOSSY_AUDIO_FORMATS.has(to)) {
      checks.push(`${to} is lossy, so re-encoding can discard audio detail and cannot restore information missing from ${from}.`);
    }
    if (LOSSLESS_AUDIO_FORMATS.has(to) && LOSSY_AUDIO_FORMATS.has(from)) {
      checks.push(`${to} can preserve the decoded audio, but it cannot recover detail already removed from the ${from} source.`);
    }
    checks.push('Check duration, channel layout, sample rate, loudness, and tags or cover art in the output.');
  }
  if (VIDEO_FORMATS.has(from) && VIDEO_FORMATS.has(to)) {
    checks.push('Re-encoding can change codecs, resolution, frame rate, audio tracks, subtitles, metadata, and visual quality.');
    checks.push('Play the exported file in the destination app or device before deleting the source.');
  }
  if (VIDEO_FORMATS.has(from) && AUDIO_FORMATS.has(to)) {
    checks.push('Only the selected audio stream is exported; video, subtitles, and chapter information are not carried into an audio file.');
  }
  if (AUDIO_FORMATS.has(from) && VIDEO_FORMATS.has(to)) {
    checks.push('The output is an audio track in a video container, not a music video with newly created visuals.');
  }
  if (fromEntry?.category === 'slides' || toEntry?.category === 'slides') {
    checks.push('Slide layout, fonts, animations, transitions, speaker notes, and embedded media may change or be omitted.');
  }
  if (fromEntry?.category === 'ebooks' || toEntry?.category === 'ebooks') {
    checks.push('Chapter order, cover art, table of contents, links, and text reflow can change between fixed-page and reflowable formats.');
    checks.push('Encrypted or DRM-protected books are not supported.');
  }
  if (fromEntry?.category === 'vector' || toEntry?.category === 'vector') {
    checks.push('Layers, editable paths, geospatial coordinates, styles, and metadata may be simplified when the destination represents geometry differently.');
  }
  if (fromEntry?.category === 'cad' || toEntry?.category === 'cad') {
    checks.push('Drawing scale, units, layers, line weights, text, and entity types should be verified before manufacturing or construction use.');
  }
  if (fromEntry?.category === 'fonts' || toEntry?.category === 'fonts') {
    checks.push('Glyph coverage, hinting, kerning, family names, and license metadata can change. Test the font before publishing it.');
  }
  if (checks.length === 0) {
    checks.push(`Layout, metadata, editable structure, and quality can change because ${from} and ${to} store content differently.`);
    checks.push('Compare the output with the source and keep the original until the converted file is verified.');
  }
  return Array.from(new Set(checks)).slice(0, 5);
}

function settingsGuidance(from: string, to: string, group: OptionGroup): string[] {
  if (ARCHIVE_TARGETS.has(to) && !isDirectPair(from, to)) {
    return [
      'Choose ZIP when recipients use mixed operating systems; choose TAR or TGZ for workflows that expect Unix archives.',
      'Use a clear file name and test extraction before sending the archive.',
      'Archive packaging does not make an unsupported source format readable.',
    ];
  }
  switch (group) {
    case 'image':
      return [
        'Set width and height for the actual destination instead of exporting an oversized image and scaling it later.',
        LOSSY_IMAGE_TARGETS.has(to)
          ? `Start with a high ${to} quality setting when detail matters, then lower it only after comparing file size and appearance.`
          : 'Check dimensions and transparency; lossless encoding does not prevent resizing or color changes.',
        'Use rotation or grayscale only when the destination needs it, and strip metadata before public sharing if location or camera details should not travel with the image.',
      ];
    case 'video':
      return [
        'Match resolution and frame rate to the destination screen or platform instead of always exporting the largest file.',
        'Use compression controls gradually and preview motion, text, and dark scenes for artifacts.',
        'Trim only the section you need when the output is a short clip or GIF; this also reduces processing and file size.',
      ];
    case 'audio':
      return [
        LOSSY_AUDIO_FORMATS.has(to)
          ? 'Speech usually needs a lower bitrate than music. Choose the smallest bitrate that still sounds clean on the destination device.'
          : 'Choose sample rate and channels to match the editing project or playback device.',
        'Use 44.1 kHz for common music workflows and 48 kHz when the audio will be combined with video, unless the destination specifies otherwise.',
        'Trim silence or unwanted sections before export when only part of the recording is needed.',
      ];
    case 'spreadsheet':
      return [
        'Make the first row a clear header row when the destination expects column names.',
        'Flatten nested records first if every field needs its own column.',
        'Open the result in the destination app and verify row count, column count, dates, and numeric identifiers.',
      ];
    case 'archive':
      return [
        'Choose the archive format the recipient can open without extra software.',
        'Test extraction and confirm the expected files and folder structure are present.',
        'Keep the unarchived source until the archive has been verified.',
      ];
    default:
      return [
        to === 'PDF'
          ? 'Choose A4, Letter, or Legal page size for the recipient or printer, then review page breaks.'
          : 'Review the available output options before converting; not every setting applies to every format pair.',
        from === 'PDF' && ['PNG', 'JPG', 'JPEG', 'WEBP', 'TIFF', 'TIF'].includes(to)
          ? 'Choose DPI for the intended use: lower DPI for quick screen sharing, higher DPI for detailed viewing or print, with larger files as the trade-off.'
          : 'Convert a small sample first when the source has complex layout, tables, fonts, or special characters.',
        'Keep the original file until the output has been opened and checked in the destination application.',
      ];
  }
}

function troubleshooting(from: string, to: string, direct: boolean): string[] {
  if (!direct) {
    return [
      `If the recipient still cannot open the file, the archive worked but ${from} decoding is still unavailable. Export ${to === 'ZIP' || to === 'TAR' || to === 'TGZ' ? 'a supported format' : to} from the original application or choose a direct target listed on the ${from} format page.`,
      'If extraction fails, download the archive again and test it with a current archive tool before changing the source file.',
      'If the archive is too large for email or an upload form, split the source files or use a delivery method with a higher limit; packaging alone does not guarantee a smaller file.',
    ];
  }
  const items = [
    `If conversion fails, confirm the file really is ${from}, is not encrypted or corrupted, and is within the limit shown for the processing route.`,
    `If the ${to} output opens but looks wrong, compare it with the source at the intended size or in the destination application before adjusting settings.`,
  ];
  if (from === 'PDF') {
    items.push('If extracted text is empty or incomplete, the PDF may contain scanned page images without a text layer. This converter does not provide OCR, so use a separate OCR tool first or export pages as images.');
  } else if (VIDEO_FORMATS.has(from) || AUDIO_FORMATS.has(from)) {
    items.push('If playback is silent, distorted, or out of sync, try a more widely supported codec or container and check whether the source has multiple audio tracks.');
  } else if (fromEntryCategory(from) === 'spreadsheets') {
    items.push('If columns shift or values change type, inspect delimiters, quoted fields, dates, leading zeros, and whether only the first worksheet was exported.');
  } else if (fromEntryCategory(from) === 'images' || fromEntryCategory(from) === 'vector') {
    items.push('If edges, colors, or transparency look wrong, check the source color profile and alpha channel, then export at the exact destination dimensions.');
  } else {
    items.push('If layout or special characters change, simplify the source structure or choose a fixed-layout output when exact appearance matters more than editability.');
  }
  return items;
}

function fromEntryCategory(ext: string): FormatCategoryId | undefined {
  return getFormatEntry(ext)?.category;
}

export function buildPairGuide(fromRaw: string, toRaw: string): ConversionGuide {
  const from = normalizeExtension(fromRaw);
  const to = normalizeExtension(toRaw);
  const fromEntry = getFormatEntry(from);
  const toEntry = getFormatEntry(to);
  const direct = isDirectPair(from, to);
  const archivePackaging = !direct && ARCHIVE_TARGETS.has(to);
  const fromName = fromEntry?.name || from;
  const toName = toEntry?.name || to;
  const group = getOptionGroupForTarget(from, to);
  const checks = changeChecks(from, to, fromEntry, toEntry);

  const intro = archivePackaging
    ? `${from} (${fromName}) cannot be decoded directly to ${to} here. The available route packages the original ${from} file in a ${to} archive for transport or storage; it does not make the content readable as ${to}.`
    : direct
      ? `${from} (${fromName}) is ${lowerFirst(sentence(fromEntry?.description || 'a supported source format'))} ${to} (${toName}) is ${lowerFirst(sentence(toEntry?.description || 'the selected output format'))} Convert when the destination needs ${to}, and check the trade-offs below before replacing the source.`
      : `Direct ${from} to ${to} conversion is not available here. Check the supported targets on the ${from} format page or package the original file in ZIP, TAR, or TGZ for transport.`;

  return {
    title: archivePackaging
      ? `${from} to ${to}: Packaging Guide and Limitations`
      : direct
        ? `${from} to ${to}: When to Convert, What Changes, and Settings to Check`
        : `${from} to ${to}: Compatibility and Alternatives`,
    intro,
    sections: [
      {
        heading: archivePackaging ? `When ${to} packaging helps` : `When ${to} is the better destination`,
        paragraphs: [
          archivePackaging
            ? `Packaging is useful when the goal is to move or store the original ${from} file, not to change how its content is encoded.`
            : `Choose ${to} for the receiving app, device, or workflow—not simply because it is newer or smaller. Keep ${from} when its editing structure, quality, or features are still needed.`,
        ],
        bullets: targetUseCases(from, to, toEntry),
      },
      {
        heading: `What can change from ${from} to ${to}`,
        paragraphs: [
          direct
            ? `The converter reads supported ${from} content and writes ${to} using the route available for this pair${fromEntry?.engine ? ` (${fromEntry.engine})` : ''}. The destination format determines which features can survive.`
            : 'Archive packaging preserves the original file as an entry in a container; it does not translate the internal format.',
        ],
        bullets: checks,
      },
      {
        heading: 'Settings and processing route',
        paragraphs: [processingRouteText(from, to, direct)],
        bullets: settingsGuidance(from, to, group),
      },
      {
        heading: 'If the result is not what you expected',
        paragraphs: ['Work from the original file when retrying. Repeated lossy conversion can make quality and structure problems worse.'],
        bullets: troubleshooting(from, to, direct),
      },
    ],
    faqs: [
      {
        question: archivePackaging
          ? `Does packaging ${from} as ${to} convert the file?`
          : direct
            ? `Will ${from} to ${to} preserve everything from the original?`
            : `Can I convert ${from} to ${to} here?`,
        answer: archivePackaging
          ? `No. The ${to} archive contains the original ${from} file. The recipient still needs software that can open ${from}.`
          : direct
            ? checks[0]
            : `Direct ${from} to ${to} conversion is not currently available here. Archive packaging does not change the original file format. Check the supported targets on the ${from} format page.`,
      },
      {
        question: `Does ${from} to ${to} upload my file?`,
        answer: processingRouteText(from, to, direct),
      },
      {
        question: `Why can the ${to} file be larger or look different?`,
        answer:
          'File size and appearance depend on how each format stores content and on the selected settings. A less compressed or fixed-layout destination can be larger, while a lossy destination can be smaller but discard detail. Compare the actual output with the source.',
      },
    ],
  };
}

const CATEGORY_GUIDANCE: Record<
  FormatCategoryId,
  { choose: string; checks: string[]; workflow: string[] }
> = {
  documents: {
    choose: 'Choose PDF for fixed-page sharing, DOCX or ODT for editing, HTML or Markdown for web and text workflows, and TXT when only readable characters matter.',
    checks: ['Layout, fonts, tables, images, and page breaks can change.', 'Scanned PDFs without selectable text require OCR, which this converter does not provide.', 'Keep the editable source when future revisions are likely.'],
    workflow: ['Decide whether the recipient must edit or only read the document.', 'Convert a representative page or section first when layout is complex.', 'Open the output and check pagination, headings, tables, and special characters.'],
  },
  images: {
    choose: 'Choose JPG for broad photo sharing, PNG for transparency and graphics, WEBP or AVIF for supported web delivery, and TIFF when the receiving workflow expects a print or scan format.',
    checks: ['JPEG cannot preserve transparency.', 'Lossy encoding can discard detail; PNG cannot restore detail already lost.', 'Dimensions, color profile, metadata, animation, and multipage content should be checked.'],
    workflow: ['Set the destination dimensions before converting.', 'Compare quality at the intended display size, not only at maximum zoom.', 'Strip metadata before public sharing when camera or location details should not be included.'],
  },
  video: {
    choose: 'Choose MP4 with widely supported codecs for general playback, WEBM for supported web workflows, GIF only for short silent loops, and an audio format when only the soundtrack is needed.',
    checks: ['Re-encoding can change quality, frame rate, audio tracks, subtitles, and metadata.', 'Container support does not guarantee codec support on a device.', 'Large files may exceed direct server-upload limits.'],
    workflow: ['Trim to the needed section when possible.', 'Match resolution and frame rate to the destination.', 'Play the result on the target device and check audio sync.'],
  },
  audio: {
    choose: 'Choose MP3 or another lossy format for compact sharing, WAV for editing workflows that expect PCM, and FLAC when lossless compression is supported by the destination.',
    checks: ['Lossy re-encoding cannot restore missing detail.', 'Sample rate, channels, tags, cover art, and loudness can change.', 'A lossless destination can be much larger than a compressed source.'],
    workflow: ['Pick bitrate for speech or music and the destination device.', 'Check the beginning, end, and quiet passages after conversion.', 'Keep the original recording for future editing.'],
  },
  spreadsheets: {
    choose: 'Choose XLSX or ODS for workbook editing, CSV or TSV for one flat table, and JSON, YAML, or XML for structured data exchange.',
    checks: ['Formulas, styling, charts, merged cells, and multiple sheets may not survive.', 'Dates, leading zeros, and identifiers can be reinterpreted by spreadsheet apps.', 'Nested data needs flattening before it becomes clean columns.'],
    workflow: ['Confirm the header row and expected row and column counts.', 'Inspect the output in the destination app before importing it into a database.', 'Keep the workbook source when formulas or presentation matter.'],
  },
  slides: {
    choose: 'Choose PDF for fixed slide sharing, TXT or Markdown for extracting readable content, and an editable presentation format only when the destination supports the same structure.',
    checks: ['Fonts, animations, transitions, notes, and embedded media may change or be omitted.', 'Slide dimensions and pagination should be checked in the output.', 'Keep the presentation source for future edits.'],
    workflow: ['Decide whether the audience needs to present, read, or edit.', 'Check title slides, dense tables, and image-heavy slides after conversion.', 'Export again from the original if layout corrections are needed.'],
  },
  ebooks: {
    choose: 'Choose EPUB or FB2 for reflowable reading where supported, PDF for fixed pages, and TXT, HTML, or Markdown for text reuse.',
    checks: ['Chapter order, cover, contents, links, and reflow can change.', 'Encrypted or DRM-protected books are not supported.', 'Fixed-page output can create awkward breaks from reflowable text.'],
    workflow: ['Use an unencrypted file you are authorized to convert.', 'Check the cover, contents, first chapter, and a table or image-heavy section.', 'Keep the source book for another reader or format.'],
  },
  archives: {
    choose: 'Choose ZIP for broad recipient compatibility and TAR or TGZ for Unix and developer workflows. Archive conversion repackages files; it does not convert the documents or media inside.',
    checks: ['Paths, timestamps, permissions, and compression can differ between tools.', 'Password-protected or damaged archives may not open.', 'Test extraction before deleting or sending the only copy.'],
    workflow: ['Confirm the recipient can open the archive format.', 'Extract a test copy and compare the file list.', 'Keep originals until the archive is verified.'],
  },
  vector: {
    choose: 'Keep SVG or another vector format for scalable artwork, export PNG or JPG for fixed-size use, PDF for print-oriented sharing, and geospatial formats when coordinates and attributes matter.',
    checks: ['Rasterizing fixes pixel dimensions.', 'Layers, paths, styles, coordinates, and metadata can be simplified.', 'Transparency and color should be checked at the final size.'],
    workflow: ['Export at the exact destination dimensions or DPI.', 'Inspect thin lines, text, and transparent edges.', 'Keep the vector source for future resizing.'],
  },
  cad: {
    choose: 'Use DXF for CAD exchange where supported, SVG for web viewing, and PNG, JPG, or PDF for stakeholders who only need to inspect a drawing.',
    checks: ['Scale, units, layers, line weights, text, and entity types can change.', 'A rendered image or PDF is not a substitute for the engineering source.', 'Verify dimensions before manufacturing or construction use.'],
    workflow: ['Confirm the destination unit and scale expectations.', 'Compare key dimensions and layers with the source.', 'Keep the original CAD file as the authoritative version.'],
  },
  fonts: {
    choose: 'Use WOFF for supported web-font workflows, TTF or OTF for desktop and design tools, and PNG or PDF only for specimens or previews.',
    checks: ['Glyph coverage, hinting, kerning, family names, and license metadata can change.', 'A preview image is not an installable font.', 'Check the font license before redistribution or web embedding.'],
    workflow: ['Test the converted font in the target application.', 'Check the characters and weights your project actually uses.', 'Keep the original font package and license file.'],
  },
};

export function buildCategoryGuide(categoryId: FormatCategoryId, categoryTitle: string): ConversionGuide {
  const entries = FORMAT_CATALOG.filter((entry) => entry.category === categoryId);
  const live = entries.filter((entry) => entry.targets.length > 0);
  const archiveOnly = entries.filter((entry) => entry.targets.length === 0);
  const popular = getCommonConversionsForCategory(categoryId);
  const guidance = CATEGORY_GUIDANCE[categoryId];
  const liveNames = live.slice(0, 10).map((entry) => entry.ext).join(', ');
  const archiveNames = archiveOnly.slice(0, 12).map((entry) => entry.ext).join(', ');

  return {
    title: `${categoryTitle}: Choosing a Format and Checking the Result`,
    intro: `This category covers ${CATEGORY_LABELS[categoryId]}. ${live.length} catalog entries have direct conversion targets${liveNames ? `, including ${liveNames}` : ''}. ${archiveOnly.length > 0 ? `${archiveOnly.length} entries are archive-packaging or compatibility only, including ${archiveNames}; packaging does not decode those files.` : 'Every catalog entry in this category has at least one direct target.'}`,
    sections: [
      {
        heading: 'Choose the destination by the job it must do',
        paragraphs: [guidance.choose],
        bullets: popular.length > 0
          ? popular.map((pair) => `${pair.from} to ${pair.to} — ${pair.label}.`)
          : ['Open a format page to see its direct targets before choosing a pair.'],
      },
      {
        heading: 'What to check after converting',
        paragraphs: ['The destination format determines which features can survive. A successful download is not proof that layout, quality, or structure is unchanged.'],
        bullets: guidance.checks,
      },
      {
        heading: 'A reliable conversion workflow',
        paragraphs: ['Work from the original file, especially when the destination is lossy or represents content differently.'],
        bullets: guidance.workflow,
      },
      {
        heading: 'Processing route and limits',
        paragraphs: [
          'Some image and text/data pairs can run in your browser. Other conversions require an approved server upload, and the current direct-upload limit is shown before transfer. Temporary website-job files are cleaned up after delivery; API download links use the configured retention period.',
        ],
      },
    ],
    faqs: [
      {
        question: `Which ${CATEGORY_LABELS[categoryId]} formats convert directly?`,
        answer: live.length > 0
          ? `Direct source formats in this category include ${live.map((entry) => entry.ext).join(', ')}. Open a format page for its exact target list.`
          : 'No direct source formats are currently listed in this category.',
      },
      {
        question: 'Does archive packaging convert the file inside?',
        answer: 'No. ZIP, TAR, and TGZ packaging wraps the original file for transport or storage. The recipient still needs software that can open the original format.',
      },
      {
        question: 'Will conversion preserve every feature?',
        answer: guidance.checks[0],
      },
    ],
  };
}

export function buildFormatGuide(entry: FormatEntry): ConversionGuide {
  const targets = getSupportedTargets(entry.ext);
  const directTargets = entry.targets.filter((target) => target !== entry.ext);
  const archiveTargets = targets.filter((target) => !directTargets.includes(target));
  const guidance = CATEGORY_GUIDANCE[entry.category];
  const direct = directTargets.length > 0;

  return {
    title: direct
      ? `${entry.ext} Converter Guide: Targets, Trade-Offs, and Checks`
      : `${entry.ext} Compatibility Guide: What Is and Is Not Supported`,
    intro: direct
      ? `${entry.ext} (${entry.name}) is ${lowerFirst(sentence(entry.description))} Direct targets listed for this source are ${directTargets.join(', ')}.${archiveTargets.length > 0 ? ` It can also be packaged as ${archiveTargets.join(', ')} without changing the original content.` : ''}`
      : `${entry.ext} (${entry.name}) is ${lowerFirst(sentence(entry.description))} Direct decoding is not available here. The file can be packaged as ${archiveTargets.join(', ') || 'ZIP, TAR, or TGZ'} for transport, but packaging does not make it readable in another format.`,
    sections: [
      {
        heading: direct ? `Choosing a target for ${entry.ext}` : `Alternatives for ${entry.ext}`,
        paragraphs: [guidance.choose],
        bullets: direct
          ? directTargets.slice(0, 8).map((target) => {
              const targetEntry = getFormatEntry(target);
              return `${entry.ext} to ${target}${targetEntry ? ` — ${targetEntry.name}: ${sentence(targetEntry.description)}` : ''}`;
            })
          : [
              `Export a supported format from the application that created the ${entry.ext} file.`,
              `Package ${entry.ext} in ZIP, TAR, or TGZ when the goal is only to send or store the original.`,
              'Check the category page for related formats with direct conversion support.',
            ],
      },
      {
        heading: 'Limitations and output checks',
        paragraphs: [
          direct
            ? `Conversion uses the route available for each ${entry.ext} pair${entry.engine ? `; the catalog engine is ${entry.engine}` : ''}. Available options and processing location vary by target.`
            : 'Compatibility pages are intentionally labeled as packaging or compatibility so they do not promise a decoder that is not available.',
        ],
        bullets: guidance.checks,
      },
      {
        heading: 'Workflow',
        paragraphs: ['Keep the original file until the converted or packaged result has been opened and checked.'],
        bullets: guidance.workflow,
      },
    ],
    faqs: [
      {
        question: direct ? `What can I convert ${entry.ext} to?` : `Can Convert Bytes decode ${entry.ext}?`,
        answer: direct
          ? `Direct targets are ${directTargets.join(', ')}.${archiveTargets.length > 0 ? ` Archive packaging targets are ${archiveTargets.join(', ')}.` : ''}`
          : `No. Direct ${entry.ext} decoding is not available here; only archive packaging is offered for this format.`,
      },
      {
        question: `Will ${entry.ext} conversion preserve every feature?`,
        answer: guidance.checks[0],
      },
      {
        question: 'Does conversion upload my file?',
        answer: direct
          ? 'It depends on the target pair. Supported image and text/data pairs can run in your browser; if server processing is needed, the website asks before uploading.'
          : 'Archive packaging on the website requires an approved server upload. Packaging does not decode or change the original file.',
      },
    ],
  };
}
