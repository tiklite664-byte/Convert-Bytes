import fs from 'node:fs';
import path from 'node:path';
import { resolveWritableDataDir } from './dataDir';

export interface AdEventRecord {
  id: string;
  timestamp: number;
  slot: 'header' | 'footer' | 'sidebar';
  type: 'impression' | 'click';
}

export interface AdMetricsSummary {
  totalImpressions: number;
  totalClicks: number;
  overallCtr: number;
  estimatedEarningsUsd: number;
  bySlot: {
    header: { impressions: number; clicks: number; ctr: number };
    footer: { impressions: number; clicks: number; ctr: number };
    sidebar: { impressions: number; clicks: number; ctr: number };
  };
  trackingStatus: 'active';
  connectedAdSenseClient: string | null;
  lastEventAt: number | null;
}

const DATA_DIR = resolveWritableDataDir();
const ADS_FILE = path.join(DATA_DIR, 'cc-ads-metrics.json');

let cachedEvents: AdEventRecord[] | null = null;

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function getAllAdEvents(limit = 10000): AdEventRecord[] {
  if (cachedEvents) {
    return cachedEvents.slice(0, limit);
  }

  try {
    ensureDir(DATA_DIR);
    if (!fs.existsSync(ADS_FILE)) {
      cachedEvents = [];
      return [];
    }
    const raw = fs.readFileSync(ADS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      cachedEvents = parsed;
    } else {
      cachedEvents = [];
    }
  } catch {
    cachedEvents = [];
  }

  return (cachedEvents || []).slice(0, limit);
}

export function recordAdEvent(slot: 'header' | 'footer' | 'sidebar', type: 'impression' | 'click'): AdEventRecord {
  const all = getAllAdEvents();
  const record: AdEventRecord = {
    id: `ad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    slot,
    type,
  };

  all.unshift(record);
  if (all.length > 10000) {
    all.length = 10000;
  }
  cachedEvents = all;

  try {
    ensureDir(DATA_DIR);
    fs.writeFileSync(ADS_FILE, JSON.stringify(all, null, 2), 'utf8');
  } catch {
    // non-fatal
  }

  return record;
}

export function getAdMetricsSummary(adSenseClientId?: string, eventOverride?: AdEventRecord[]): AdMetricsSummary {
  const events = eventOverride ?? getAllAdEvents();

  const bySlot = {
    header: { impressions: 0, clicks: 0, ctr: 0 },
    footer: { impressions: 0, clicks: 0, ctr: 0 },
    sidebar: { impressions: 0, clicks: 0, ctr: 0 },
  };

  let totalImpressions = 0;
  let totalClicks = 0;
  let lastEventAt: number | null = null;

  for (const ev of events) {
    if (!lastEventAt || ev.timestamp > lastEventAt) {
      lastEventAt = ev.timestamp;
    }
    const slotKey = ev.slot in bySlot ? ev.slot : 'header';
    if (ev.type === 'impression') {
      bySlot[slotKey].impressions++;
      totalImpressions++;
    } else if (ev.type === 'click') {
      bySlot[slotKey].clicks++;
      totalClicks++;
    }
  }

  // Calculate CTRs
  for (const slotKey of ['header', 'footer', 'sidebar'] as const) {
    const s = bySlot[slotKey];
    s.ctr = s.impressions > 0 ? Math.round((s.clicks / s.impressions) * 10000) / 100 : 0;
  }

  const overallCtr = totalImpressions > 0 ? Math.round((totalClicks / totalImpressions) * 10000) / 100 : 0;

  // Estimated revenue based on standard web publisher CPM ($1.50 per 1000 imps + $0.15 per click)
  const estimatedEarningsUsd = Math.round(((totalImpressions / 1000) * 1.5 + totalClicks * 0.15) * 100) / 100;

  return {
    totalImpressions,
    totalClicks,
    overallCtr,
    estimatedEarningsUsd,
    bySlot,
    trackingStatus: 'active',
    connectedAdSenseClient: adSenseClientId || null,
    lastEventAt,
  };
}
