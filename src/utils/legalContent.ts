export interface LegalSection {
  id: string;
  title: string;
  body: string[];
  bullets?: string[];
}

export const LEGAL_LAST_REVIEWED = 'December 15, 2026';
export const SUPPORT_EMAIL = 'support@convertb.com';

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: 'operator-contact',
    title: '1. Operator and Contact',
    body: [
      'Convert Bytes is an independent file-conversion service available at https://www.convertb.com. It provides browser conversion for supported formats, approved server conversion jobs, optional accounts, and a REST API.',
      `For privacy questions, account deletion, or other support requests, email ${SUPPORT_EMAIL} or use the contact form at /contact. Do not send passwords, API keys, payment-card details, or identity documents by email.`,
    ],
    bullets: [
      'Service name: Convert Bytes (ConvertB.com)',
      `Support email: ${SUPPORT_EMAIL}`,
      'Contact page: /contact',
    ],
  },
  {
    id: 'files-processing',
    title: '2. Files and Conversion Processing',
    body: [
      'Some conversions run entirely in your browser. For those jobs, the selected file is processed on your device and is not uploaded to Convert Bytes for conversion.',
      'If a conversion needs server processing, the website asks before uploading the file. Approved uploads and public URL imports are placed in a temporary job workspace so the requested conversion can run. File contents are used to provide the conversion, not for advertising or model training.',
      'Only submit files and URLs you own or are authorized to process. Convert Bytes is not designed for regulated sensitive data or as a backup or file-hosting service.',
    ],
  },
  {
    id: 'data-categories-processors',
    title: '3. Data We Process and Service Providers',
    body: [
      'Depending on the features you use, Convert Bytes may process account email and username, authentication identifiers, API keys, webhook URLs, contact-form name/email/message, feedback ratings and comments, conversion job metadata, and technical request data such as IP address, browser user agent, timestamps, and error information.',
      'Aggregate conversion statistics may be kept to operate and understand service usage. Personal conversion history and file names are not stored in account records. If you configure a webhook, job-event messages sent to your chosen endpoint can include the input filename and job status.',
      'Service providers may process data on our behalf or under their own policies. These can include the hosting provider for connection logs and job execution, Supabase when configured for authentication, Resend or an SMTP provider for contact and account email, Google Fonts for font delivery, and Google AdSense for advertising. Provider locations and retention rules can differ from your country.',
    ],
    bullets: [
      'Legal bases, where applicable: providing the service you request, legitimate interests in security and abuse prevention, consent where required for advertising or similar technologies, and compliance with legal obligations.',
      'We do not sell uploaded file contents. Advertising partners may process identifiers and browsing signals as described in the advertising section below.',
    ],
  },
  {
    id: 'retention',
    title: '4. Retention and Deletion',
    body: [
      'For website conversions delivered directly after an approved server upload, the temporary workspace is removed after the response completes or the transfer fails.',
      'API jobs that return download links expire according to the server retention setting, which defaults to 15 minutes. Expired links become unavailable and temporary files are scheduled for cleanup. A job can also be deleted through the job deletion endpoint while it is still available.',
      'Account information is kept while the account remains active or until a verified deletion request is completed. Contact messages and feedback are kept while needed to respond, maintain a support record, prevent abuse, or meet legal obligations. Hosting and email providers may retain their own logs and message records under their policies.',
    ],
  },
  {
    id: 'advertising-cookies',
    title: '5. Advertising, Analytics, and Cookies',
    body: [
      'ConvertB.com is free to use and is supported by advertising. We use Google AdSense, including Auto ads, which may place ads on eligible public pages of this site. Third-party vendors, including Google, may use cookies, web beacons, IP addresses, and similar identifiers to serve, limit, and measure ads, including ads based on prior visits to this and other websites.',
      'Learn how Google uses information from sites that use its services at https://policies.google.com/technologies/partner-sites. You can manage personalized advertising at https://adssettings.google.com and learn about participating companies’ choices at https://www.aboutads.info/choices/. Browser settings can also block or delete cookies, although some site features may then work differently.',
      'The first-party website analytics and ad-event endpoints currently acknowledge requests without retaining page-view, search, or ad-event records. Hosting providers and advertising partners may still process separate technical logs and identifiers under their own policies.',
      'Where consent is required for personalized advertising or similar technologies, the applicable consent controls presented by the site or Google should be used. Non-personalized ads may still be shown where permitted.',
    ],
  },
  {
    id: 'accounts-storage',
    title: '6. Accounts, API Keys, and Browser Storage',
    body: [
      'Basic website conversion does not require an account. If you sign in, the browser stores session information so you can remain signed in. Display name and conversion presets are stored only in this browser on this device; they are not synced by Convert Bytes, and clearing site data removes them.',
      'API keys and webhook URLs are sent to the service when you use account or API features. Keep API keys secret, rotate them if exposed, and only configure webhook endpoints you control.',
    ],
  },
  {
    id: 'security',
    title: '7. Security and Its Limits',
    body: [
      'Convert Bytes uses measures such as temporary job workspaces, public-URL checks for server imports, and archive path checks for extraction routes. No online service can guarantee perfect security, and Convert Bytes has not undergone an external ISO 27001 audit and does not offer a commercial Data Processing Agreement or SLA.',
      'For highly confidential files, use an offline tool you trust or a browser-only conversion after confirming the processing route shown for that format pair.',
    ],
  },
  {
    id: 'rights-children-changes',
    title: '8. Your Rights, Children, and Policy Changes',
    body: [
      `Depending on where you live, you may have rights to access, correct, delete, restrict, or object to processing of your personal data, request portability, withdraw consent where processing relies on consent, and complain to a data-protection authority. Email ${SUPPORT_EMAIL} to make a request. We may need to verify that the request relates to you before acting.`,
      'Convert Bytes is not directed to children under 16. If you believe a child has provided personal data, contact support so the information can be reviewed and removed where appropriate.',
      'We may update this policy when the service, providers, or legal requirements change. The review date on this page will be updated for material changes.',
    ],
  },
];

export const TERMS_SECTIONS: LegalSection[] = [
  {
    id: 'service-scope',
    title: '1. Service Scope',
    body: [
      'Convert Bytes provides file-conversion tools and programmatic REST endpoints for lawful document, image, audio, video, spreadsheet, presentation, e-book, archive, vector, CAD, and font processing. The public website converter is currently available without a subscription and is supported by advertising.',
      'Supported formats, processing location, file-size limits, and available options vary by conversion route and deployment. The current server-upload limit is shown before you approve an upload.',
    ],
  },
  {
    id: 'your-content',
    title: '2. Your Content and Responsibilities',
    body: [
      'You must own or have sufficient rights and authorization for every file, URL, and other content you submit. You remain responsible for the content you process and for checking that the output is accurate and suitable before relying on it.',
      'Do not submit regulated sensitive data, unlawful content, malware, or material that infringes another person’s rights. Do not use URL import or archive features to probe private networks or bypass access controls.',
    ],
    bullets: [
      'Automated stress-flooding, port scanning, credential abuse, and attempts to access internal network addresses are prohibited.',
      'Do not interfere with the service, other users, advertising measurement, or security controls.',
      'Keep account credentials and API keys confidential.',
    ],
  },
  {
    id: 'processing-availability',
    title: '3. Processing, Retention, and Availability',
    body: [
      'Files are converted on a best-effort, per-job basis without a commercial SLA. Convert Bytes is not intended for persistent file hosting or backups.',
      'Supported conversions may run in your browser. Server processing requires upload approval on the website. Temporary API download URLs expire according to the configured retention window, which defaults to 15 minutes.',
    ],
  },
  {
    id: 'api-accounts',
    title: '4. Accounts and REST API',
    body: [
      'Developers may use the documented POST /api/v2/jobs workflow and related endpoints. Signed-in accounts with a verified email can access account features such as API credentials and webhooks.',
      'API access remains subject to published endpoint behavior, deployment limits, authentication requirements, and abuse controls. We may suspend accounts, keys, or jobs that threaten the service or violate these terms.',
    ],
  },
  {
    id: 'output-limitations',
    title: '5. Output Limitations',
    body: [
      'Conversion can change layout, fonts, tables, metadata, color, transparency, codecs, quality, or editable structure. Some features cannot be represented in the destination format, and lossy conversion cannot restore information already missing from the source.',
      'Always keep your original file and verify critical outputs before production, legal, medical, financial, or other important use.',
    ],
  },
  {
    id: 'privacy-advertising',
    title: '6. Privacy and Advertising',
    body: [
      'Files are read as needed to perform the conversion you request. File contents are not used for advertising or model training. See the Privacy Policy at /privacy, Cookie Policy at /cookies, and Security overview at /security for processing, advertising, and retention details.',
    ],
  },
  {
    id: 'changes-liability',
    title: '7. Changes, Termination, and Liability',
    body: [
      'We may change, limit, suspend, or discontinue features, formats, limits, or API behavior. Material changes to these terms will be reflected by an updated review date on this page.',
      'The service is provided on an “as available” basis without warranties that every file will convert successfully or that every output will preserve every source feature. To the extent permitted by law, Convert Bytes is not liable for indirect or consequential losses arising from use of the service or reliance on converted output.',
      `Questions about these terms can be sent to ${SUPPORT_EMAIL} or through /contact.`,
    ],
  },
];

export const COOKIES_SECTIONS: LegalSection[] = [
  {
    id: 'essential-storage',
    title: '1. Essential Browser Storage',
    body: [
      'Convert Bytes uses browser storage for functions you choose to use. This storage is not a complete record of cookies that third-party advertising or font providers may set.',
    ],
    bullets: [
      'cc_theme_preference — local storage for your light or dark theme choice.',
      'cc_token and cc_user — local storage for an optional signed-in session and basic account display information.',
      'cc_logged_out — local storage flag used to avoid restoring a session after logout.',
      'cc_supabase_refresh and cc_supabase_pkce — session storage used during supported authentication flows; session storage is cleared when the browser session ends.',
      'cc_local_display_name_v1 and cc_local_presets_v1 keys — local storage for a device-only display name and conversion presets when you save them.',
    ],
  },
  {
    id: 'analytics-fonts',
    title: '2. Analytics and Font Delivery',
    body: [
      'The first-party website analytics and ad-event endpoints currently acknowledge requests without retaining page-view, search, or ad-event records.',
      'Pages load fonts from Google Fonts. When your browser requests those fonts, Google receives technical request information such as your IP address and browser details under Google’s policies.',
    ],
  },
  {
    id: 'adsense-cookies',
    title: '3. Google AdSense and Third-Party Advertising Cookies',
    body: [
      'ConvertB.com uses Google AdSense, including Auto ads, on eligible public pages. Third-party vendors, including Google, may use cookies, web beacons, IP addresses, and similar identifiers to serve, limit, and measure ads, including personalized ads based on prior visits to this and other websites.',
      'Google’s use of advertising cookies enables Google and its partners to serve ads based on visits to this site and other sites on the Internet. Learn more at https://policies.google.com/technologies/partner-sites.',
    ],
    bullets: [
      'Manage personalized Google advertising at https://adssettings.google.com',
      'Review participating companies’ advertising choices at https://www.aboutads.info/choices/',
      'Use your browser settings to block or delete cookies and site data. Blocking essential storage can sign you out or reset preferences.',
    ],
  },
  {
    id: 'consent-choices',
    title: '4. Consent and Privacy Choices',
    body: [
      'Where consent is required for personalized advertising or similar technologies, use the consent controls presented by the site or Google when they appear. You can also change Google advertising settings and browser cookie controls at any time.',
      `Questions about cookies or browser storage can be sent to ${SUPPORT_EMAIL} or through /contact.`,
    ],
  },
];

export const DMCA_SECTIONS: LegalSection[] = [
  {
    id: 'ephemeral-nature',
    title: '1. Automated, Temporary Processing',
    body: [
      'Convert Bytes is an automated, user-directed file-format conversion utility. It does not provide public file libraries, searchable user uploads, or permanent user media galleries.',
      'Server conversions delivered directly through the website clean up their temporary workspace after delivery. Temporary API download links expire according to the configured retention window, which defaults to 15 minutes.',
    ],
  },
  {
    id: 'takedown-procedure',
    title: '2. Copyright Takedown Notices',
    body: [
      `If you believe material available through Convert Bytes infringes your copyright, send a notice to ${SUPPORT_EMAIL} with the subject “DMCA Takedown Notice” or use /contact.`,
    ],
    bullets: [
      'Your physical or electronic signature.',
      'Identification of the copyrighted work you claim has been infringed.',
      'Identification of the allegedly infringing material and information reasonably sufficient to locate it, including the exact ConvertB.com URL where available.',
      'Your name, address, telephone number, and email address.',
      'A statement that you have a good-faith belief the use is not authorized by the copyright owner, its agent, or the law.',
      'A statement, under penalty of perjury, that the information in the notice is accurate and that you are the copyright owner or authorized to act for the owner.',
    ],
  },
  {
    id: 'counter-notice',
    title: '3. Counter-Notices',
    body: [
      `If material you submitted was removed or disabled because of a copyright notice and you believe that was a mistake or misidentification, email ${SUPPORT_EMAIL} with your signature, identification of the material and its prior location, your contact information, a statement under penalty of perjury that you have a good-faith belief the material was removed or disabled by mistake or misidentification, and the consent-to-jurisdiction statement required by applicable law.`,
    ],
  },
  {
    id: 'repeat-infringers',
    title: '4. User Responsibility and Repeat Infringement',
    body: [
      'Users may only upload or import files they own or have explicit legal permission to process. Accounts, API keys, or jobs used for copyright infringement, unauthorized scraping, or other abuse may be suspended or terminated. Repeat infringers may lose access to the service.',
    ],
  },
];

export const LEGAL_SECTIONS_BY_KIND = {
  privacy: PRIVACY_SECTIONS,
  terms: TERMS_SECTIONS,
  cookies: COOKIES_SECTIONS,
  dmca: DMCA_SECTIONS,
} as const;

export type LegalDocumentKind = keyof typeof LEGAL_SECTIONS_BY_KIND;
