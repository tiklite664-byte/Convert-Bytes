import { SUPPORT_EMAIL } from './legalContent';

export interface InfoContentSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export const PRICING_SECTIONS: InfoContentSection[] = [
  {
    heading: 'Website converter',
    paragraphs: [
      'The public converter is currently available without a subscription and basic use does not require an account. The free service is supported by advertising on eligible public pages; see the Privacy Policy and Cookie Policy for advertising details.',
      'Supported formats and file-size limits vary by conversion method and device. Browser-only conversion depends on the format pair and available device memory. If server processing is needed, the website asks before upload and shows the current direct-upload limit.',
    ],
  },
  {
    heading: 'API and account tools',
    paragraphs: [
      'Sign in to manage API credentials, webhooks, and developer features. API availability, request limits, authentication, and file-size constraints are described in the API documentation and may depend on the active deployment.',
      'Temporary API download links expire according to the configured retention period, which defaults to 15 minutes.',
    ],
  },
  {
    heading: 'Processing and limits',
    paragraphs: [
      'Supported conversions run in your browser when a local engine is available. Server processing is offered only after you approve an upload. Convert Bytes is a best-effort service without a commercial SLA and is not intended for persistent file hosting or backups.',
    ],
  },
];

export const SECURITY_SECTIONS: InfoContentSection[] = [
  {
    heading: 'Browser-first processing and approved uploads',
    paragraphs: [
      'Supported format pairs can convert in your browser, keeping the selected file on your device for that job. If server processing is needed, the website asks before uploading and shows the current direct-upload limit.',
    ],
  },
  {
    heading: 'Temporary server workspaces and cleanup',
    paragraphs: [
      'Approved website uploads and URL imports use a temporary job workspace. Website conversions delivered directly clean up temporary files after delivery or failure. API download links expire according to the configured retention period, which defaults to 15 minutes, and temporary files are scheduled for cleanup.',
    ],
  },
  {
    heading: 'URL and archive safeguards',
    paragraphs: [
      'Remote URL imports validate HTTP/HTTPS targets and reject localhost, loopback, and private-network destinations. Archive extraction checks entry paths to reduce ZipSlip path-traversal risk.',
      'These safeguards reduce risk but do not make every file or URL safe. Only process content you own or are authorized to use, and do not submit regulated sensitive data.',
    ],
  },
  {
    heading: 'File contents, analytics, and advertising',
    paragraphs: [
      'Uploaded files are used to perform the requested conversion, not for advertising or model training. The first-party analytics and ad-event endpoints currently return without retaining those events. Hosting providers may process connection logs, and Google AdSense may process advertising identifiers as described in the Privacy Policy and Cookie Policy.',
    ],
  },
  {
    heading: 'Accounts and API keys',
    paragraphs: [
      'Basic website conversion does not require an account. Optional account features use sign-in sessions, API credentials, and webhook URLs; keep API keys secret and rotate them if they are exposed.',
    ],
  },
  {
    heading: 'Governance and audit scope',
    paragraphs: [
      'Convert Bytes is an independent open-engine platform. It has not undergone an external ISO 27001 audit and does not offer a commercial Data Processing Agreement or SLA. For highly confidential material, use an offline tool you trust.',
      `Report a security concern to ${SUPPORT_EMAIL} with enough detail to reproduce it. Do not include passwords, API keys, or other people’s private data.`,
    ],
  },
];

export const ABOUT_SECTIONS: InfoContentSection[] = [
  {
    heading: 'What Convert Bytes does',
    paragraphs: [
      'Convert Bytes helps people change files between supported document, image, video, audio, spreadsheet, presentation, e-book, archive, vector, CAD, and font formats. Each format page lists the direct targets available for that source format, and archive-only formats are labeled as packaging or compatibility rather than direct conversion.',
      'The converter is designed to explain the processing route before a file leaves the device: supported pairs can run in the browser, while server processing requires upload approval on the website.',
    ],
  },
  {
    heading: 'How to choose a conversion',
    paragraphs: [
      'Start from the destination requirement: the app that must open the file, whether editing or fixed layout matters, whether transparency or animation must survive, and how much quality or structure can change. Pair pages include format-specific checks, settings guidance, limitations, and troubleshooting for that decision.',
      'Keep the original file. Conversion can change layout, metadata, quality, codecs, or editable structure, especially when the destination format represents content differently.',
    ],
  },
  {
    heading: 'Free service and advertising',
    paragraphs: [
      'The public website converter is currently available without a subscription and basic use does not require an account. Advertising on eligible public pages helps support the free service. File contents are not used for advertising or model training.',
    ],
  },
  {
    heading: 'Imprint and independent operator notice',
    paragraphs: [
      'Convert Bytes (https://www.convertb.com) is an independent open-engine file-conversion platform. It is provided on a best-effort basis without a commercial SLA or Data Processing Agreement.',
    ],
    bullets: [
      'Platform name: Convert Bytes (ConvertB.com)',
      `Support email: ${SUPPORT_EMAIL}`,
      'Contact form: /contact',
      'Privacy Policy: /privacy',
      'Terms of Service: /terms',
    ],
  },
];

export const CONTACT_SECTIONS: InfoContentSection[] = [
  {
    heading: 'Direct support',
    paragraphs: [
      `Email ${SUPPORT_EMAIL} or use the contact form for conversion questions, bug reports, API inquiries, privacy requests, and copyright notices. Include the page URL, source and target formats, approximate file size, browser, and the exact error message when reporting a conversion problem.`,
      'Do not send passwords, API keys, payment-card details, identity documents, or files containing other people’s private information.',
    ],
  },
  {
    heading: 'What happens to your message',
    paragraphs: [
      'The form sends your name, email address, and message to the support mailbox through the configured email provider. The information is used to respond and maintain a support record. See the Privacy Policy at /privacy for retention and your rights.',
      'Support is best-effort for an independent service. Response time depends on the issue and current volume; a reply is not guaranteed for messages that do not need one.',
    ],
  },
  {
    heading: 'Before contacting support',
    paragraphs: [
      'Check the format page for supported targets and the pair page for limitations and troubleshooting. For engine availability, see /status. For API request formats and limits, see /docs.',
    ],
  },
];

export const STATUS_SECTIONS: InfoContentSection[] = [
  {
    heading: 'What the status page checks',
    paragraphs: [
      'The status page reads the live API health endpoint and separates runtime probes from libraries that are configured but not directly tested. A healthy probe does not guarantee that every file, codec, or format pair will convert successfully.',
      'To verify a specific conversion, test with a small non-sensitive sample in the required source and target formats and inspect the output before using it for important work.',
    ],
  },
  {
    heading: 'If a conversion fails',
    paragraphs: [
      `Check that the source format has the target listed on its format page, the file is not encrypted or corrupted, and the upload is within the limit shown for the processing route. If the problem continues, contact ${SUPPORT_EMAIL} with the formats, approximate size, page URL, and exact error message.`,
    ],
  },
];

export const BLOG_SECTIONS: InfoContentSection[] = [
  {
    heading: 'How to use these guides',
    paragraphs: [
      'The guides explain compatibility, quality, structure, and workflow trade-offs for supported formats. Curated articles cover common decisions in depth, while pair guides connect each direct conversion to its converter, limitations, and related formats.',
      'A guide does not guarantee that a particular file will preserve every feature. Check the output against the source, especially for layout, transparency, metadata, formulas, codecs, and editable structure.',
    ],
  },
  {
    heading: 'Start with the destination requirement',
    paragraphs: [
      'Choose the output format based on the app or person receiving the file, whether the result must remain editable, and which details must survive. The category pages group converters and guides by documents, images, video, audio, spreadsheets, presentations, e-books, archives, vector graphics, CAD, and fonts.',
    ],
  },
];

export function buildApiInfoSections(input: {
  label: string;
  description: string;
  heroLead: string;
  defaultFrom: string;
  defaultTo: string;
}): InfoContentSection[] {
  return [
    {
      heading: `What the ${input.label} covers`,
      paragraphs: [input.description, input.heroLead],
    },
    {
      heading: 'Example conversion route',
      paragraphs: [
        `The interactive example on this page starts with ${input.defaultFrom} to ${input.defaultTo}. Check GET /api/formats for the live source-to-target catalog before integrating, because supported pairs and options can change by deployment.`,
      ],
    },
    {
      heading: 'Authentication, limits, and retention',
      paragraphs: [
        'API credentials are managed from a verified account. Request size, URL-import, rate, and retention limits depend on the active deployment and documented endpoint behavior. Temporary API download links expire according to the configured retention period, which defaults to 15 minutes.',
        'Only submit files and URLs you own or are authorized to process. Verify converted output before production use, and keep API keys secret.',
      ],
    },
  ];
}
