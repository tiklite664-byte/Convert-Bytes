import fs from 'node:fs';
import path from 'node:path';
import { resolveWritableDataDir } from './dataDir';

export interface StatsState {
  filesConverted: number;
  bytesProcessed: number;
  sessionFilesConverted: number;
  updatedAt: string;
}

const DATA_DIR = resolveWritableDataDir();
const STATS_FILE = path.join(DATA_DIR, 'stats.json');

const DEFAULT_STATS: StatsState = {
  filesConverted: 0,
  bytesProcessed: 0,
  sessionFilesConverted: 0,
  updatedAt: new Date().toISOString(),
};

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function readStats(statsFile: string = STATS_FILE): StatsState {
  try {
    ensureDir(path.dirname(statsFile));
    if (!fs.existsSync(statsFile)) {
      const fresh: StatsState = {
        filesConverted: 0,
        bytesProcessed: 0,
        sessionFilesConverted: 0,
        updatedAt: new Date().toISOString(),
      };
      fs.writeFileSync(statsFile, JSON.stringify(fresh, null, 2));
      return fresh;
    }
    const raw = fs.readFileSync(statsFile, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StatsState>;
    return {
      filesConverted: typeof parsed.filesConverted === 'number' ? parsed.filesConverted : DEFAULT_STATS.filesConverted,
      bytesProcessed: typeof parsed.bytesProcessed === 'number' ? parsed.bytesProcessed : DEFAULT_STATS.bytesProcessed,
      sessionFilesConverted: typeof parsed.sessionFilesConverted === 'number' ? parsed.sessionFilesConverted : 0,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function recordConversionStat(bytes: number, statsFile: string = STATS_FILE): StatsState {
  const current = readStats(statsFile);
  const next: StatsState = {
    filesConverted: current.filesConverted + 1,
    bytesProcessed: current.bytesProcessed + Math.max(0, bytes),
    sessionFilesConverted: current.sessionFilesConverted + 1,
    updatedAt: new Date().toISOString(),
  };
  try {
    ensureDir(path.dirname(statsFile));
    fs.writeFileSync(statsFile, JSON.stringify(next, null, 2));
  } catch {
    // non-fatal
  }
  return next;
}
