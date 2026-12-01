import { SUPABASE_PUBLIC_KEY, SUPABASE_URL } from './auth';
import type { AdEventRecord } from './adsTracker';
import type { ConversionEventRecord } from './conversionEvents';
import type { StatsState } from './stats';
import type { CrawlerHitRecord, SearchEventRecord, VisitorEventRecord } from './visitorAnalytics';

export type PersistentTelemetryEventType = 'conversion' | 'visitor' | 'search' | 'crawler' | 'privacy' | 'ad';

export interface PersistentTelemetrySnapshot {
  stats: StatsState;
  privacyRespectCount: number;
  conversions: ConversionEventRecord[];
  visits: VisitorEventRecord[];
  searches: SearchEventRecord[];
  crawlers: CrawlerHitRecord[];
  ads: AdEventRecord[];
}

const TELEMETRY_SECRET = process.env.SUPABASE_TELEMETRY_SECRET || '';
const RPC_TIMEOUT_MS = 3500;

function isConfigured(): boolean {
  return TELEMETRY_SECRET.length >= 32 && Boolean(SUPABASE_URL && SUPABASE_PUBLIC_KEY);
}

async function callTelemetryRpc<T>(name: string, body: Record<string, unknown>): Promise<T | null> {
  if (!isConfigured()) return null;

  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLIC_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLIC_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function persistTelemetryEvent(
  type: PersistentTelemetryEventType,
  id: string,
  timestamp: number,
  payload: object
): Promise<boolean> {
  const result = await callTelemetryRpc<boolean>('record_workspace_telemetry', {
    p_secret: TELEMETRY_SECRET,
    p_event_type: type,
    p_id: id,
    p_timestamp_ms: Math.round(timestamp),
    p_payload: payload,
  });
  return result === true;
}

export async function readPersistentTelemetry(): Promise<PersistentTelemetrySnapshot | null> {
  return callTelemetryRpc<PersistentTelemetrySnapshot>('read_workspace_telemetry', {
    p_secret: TELEMETRY_SECRET,
  });
}
