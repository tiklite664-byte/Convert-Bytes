import { sign as signJwt } from 'node:crypto';

const SITE_URL = 'https://www.convertb.com/';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const TOKEN_SKEW_SECONDS = 90;

type ReportRange = '7d' | '28d' | '90d';

interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface SearchAnalyticsRow {
  keys?: string[];
  clicks?: number;
  impressions?: number;
  ctr?: number;
  position?: number;
}

interface CachedToken {
  value: string;
  expiresAt: number;
}

export interface SearchConsolePageMetric {
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SearchConsoleReport {
  siteUrl: string;
  startDate: string;
  endDate: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  topPages: SearchConsolePageMetric[];
}

export class GoogleSearchConsoleError extends Error {
  constructor(message: string, readonly statusCode = 502) {
    super(message);
    this.name = 'GoogleSearchConsoleError';
  }
}

let cachedToken: CachedToken | null = null;

function getCredentials(): ServiceAccountCredentials {
  const raw = process.env.GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) {
    throw new GoogleSearchConsoleError(
      'Search Console is not connected. Add GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON in Vercel and grant its service account read access to https://www.convertb.com/.',
      503,
    );
  }

  let credentials: ServiceAccountCredentials;
  try {
    credentials = JSON.parse(raw) as ServiceAccountCredentials;
  } catch {
    throw new GoogleSearchConsoleError('The Search Console service-account JSON is invalid.', 503);
  }

  if (
    typeof credentials.client_email !== 'string' ||
    !credentials.client_email.endsWith('.iam.gserviceaccount.com') ||
    typeof credentials.private_key !== 'string' ||
    !credentials.private_key.includes('PRIVATE KEY')
  ) {
    throw new GoogleSearchConsoleError('The Search Console service-account JSON is missing a valid client_email or private_key.', 503);
  }

  return {
    client_email: credentials.client_email,
    private_key: credentials.private_key.replace(/\\n/g, '\n'),
    token_uri: TOKEN_URL,
  };
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getAccessToken(fetcher: typeof fetch): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt - TOKEN_SKEW_SECONDS > nowSeconds) {
    return cachedToken.value;
  }

  const credentials = getCredentials();
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify({
    iss: credentials.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: nowSeconds,
    exp: nowSeconds + 3600,
  }));
  const unsignedToken = `${header}.${payload}`;

  let assertion: string;
  try {
    assertion = `${unsignedToken}.${signJwt('RSA-SHA256', Buffer.from(unsignedToken), credentials.private_key).toString('base64url')}`;
  } catch {
    throw new GoogleSearchConsoleError('The Search Console service-account private key could not be used.', 503);
  }

  const response = await fetcher(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  const tokenResponse = await response.json().catch(() => ({})) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!response.ok || typeof tokenResponse.access_token !== 'string') {
    throw new GoogleSearchConsoleError('Google could not authorize the Search Console service account. Check the Cloud project API and service-account key.', 502);
  }

  const expiresIn = Number.isFinite(tokenResponse.expires_in) ? Number(tokenResponse.expires_in) : 3600;
  cachedToken = { value: tokenResponse.access_token, expiresAt: nowSeconds + expiresIn };
  return cachedToken.value;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseRange(range: string): number {
  if (range === '7d') return 7;
  if (range === '28d') return 28;
  if (range === '90d') return 90;
  throw new GoogleSearchConsoleError('Choose a supported Search Console range: 7d, 28d, or 90d.', 400);
}

function toMetricRow(row?: SearchAnalyticsRow) {
  return {
    clicks: Math.max(0, Number(row?.clicks) || 0),
    impressions: Math.max(0, Number(row?.impressions) || 0),
    ctr: Math.max(0, Number(row?.ctr) || 0),
    position: Math.max(0, Number(row?.position) || 0),
  };
}

async function querySearchAnalytics(
  fetcher: typeof fetch,
  accessToken: string,
  startDate: string,
  endDate: string,
  dimensions: string[],
): Promise<SearchAnalyticsRow[]> {
  const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE_URL)}/searchAnalytics/query`;
  const response = await fetcher(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ startDate, endDate, dimensions, rowLimit: dimensions.length ? 10 : 1, type: 'web' }),
  });

  if (!response.ok) {
    if (response.status === 403 || response.status === 404) {
      throw new GoogleSearchConsoleError('Google denied access. Add the service-account email as a read-only user to the exact https://www.convertb.com/ Search Console property.', 502);
    }
    throw new GoogleSearchConsoleError(`Google Search Console returned HTTP ${response.status}. Try again later.`, 502);
  }

  const data = await response.json().catch(() => ({})) as { rows?: SearchAnalyticsRow[] };
  return Array.isArray(data.rows) ? data.rows : [];
}

export async function getSearchConsoleReport(
  range: string,
  options: { now?: Date; fetcher?: typeof fetch } = {},
): Promise<SearchConsoleReport> {
  const days = parseRange(range);
  const fetcher = options.fetcher || fetch;
  const end = new Date(options.now || Date.now());
  end.setUTCDate(end.getUTCDate() - 3); // Search Console's latest finalized data can lag by several days.
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const startDate = toIsoDate(start);
  const endDate = toIsoDate(end);
  const accessToken = await getAccessToken(fetcher);
  const [totalsRows, pageRows] = await Promise.all([
    querySearchAnalytics(fetcher, accessToken, startDate, endDate, []),
    querySearchAnalytics(fetcher, accessToken, startDate, endDate, ['page']),
  ]);

  const totals = toMetricRow(totalsRows[0]);
  const topPages = pageRows
    .map((row) => {
      const rawPage = row.keys?.[0] || '';
      try {
        const pageUrl = new URL(rawPage);
        if (pageUrl.origin !== 'https://www.convertb.com') return null;
        return { ...toMetricRow(row), page: pageUrl.pathname };
      } catch {
        return null;
      }
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .map(({ page, clicks, impressions, ctr, position }) => ({ page, clicks, impressions, ctr, position }));

  return { siteUrl: SITE_URL, startDate, endDate, ...totals, topPages };
}
