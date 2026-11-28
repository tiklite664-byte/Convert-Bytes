import fs from 'node:fs';
import path from 'node:path';
import { resolveWritableDataDir } from './dataDir';

export interface ConversionFeedbackRecord {
  id: string;
  jobId: string;
  rating: number;
  comment?: string;
  fromFormat: string;
  toFormat: string;
  engineUsed: string;
  isGuest: boolean;
  userId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FeedbackSummary {
  totalCount: number;
  averageRating: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
  recent: ConversionFeedbackRecord[];
}

export class FeedbackValidationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'FeedbackValidationError';
    this.statusCode = statusCode;
  }
}

const DATA_DIR = resolveWritableDataDir();
const FEEDBACK_FILE = path.join(DATA_DIR, 'cc-conversion-feedback.json');
const MAX_FEEDBACK_RECORDS = 2000;
const MAX_COMMENT_LENGTH = 500;

let cachedFeedback: ConversionFeedbackRecord[] | null = null;

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function loadConversionFeedback(storePath = FEEDBACK_FILE): ConversionFeedbackRecord[] {
  const isDefault = storePath === FEEDBACK_FILE;
  if (isDefault && cachedFeedback) {
    return [...cachedFeedback];
  }

  try {
    ensureDir(path.dirname(storePath));
    if (!fs.existsSync(storePath)) {
      if (isDefault) cachedFeedback = [];
      return [];
    }
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(
        (r): r is ConversionFeedbackRecord =>
          Boolean(
            r &&
              typeof r === 'object' &&
              typeof r.id === 'string' &&
              typeof r.rating === 'number' &&
              Number.isInteger(r.rating) &&
              r.rating >= 1 &&
              r.rating <= 5
          )
      );
      if (isDefault) cachedFeedback = valid;
      return [...valid];
    }
  } catch {
    // non-fatal; return empty list
  }

  if (isDefault) cachedFeedback = [];
  return [];
}

function saveConversionFeedback(records: ConversionFeedbackRecord[], storePath = FEEDBACK_FILE) {
  const capped = records.slice(0, MAX_FEEDBACK_RECORDS);
  if (storePath === FEEDBACK_FILE) {
    cachedFeedback = capped;
  }
  try {
    ensureDir(path.dirname(storePath));
    fs.writeFileSync(storePath, JSON.stringify(capped, null, 2), 'utf8');
  } catch {
    // non-fatal
  }
}

export function submitConversionFeedback(
  input: {
    jobId?: string;
    rating: unknown;
    comment?: unknown;
    fromFormat?: string;
    toFormat?: string;
    engineUsed?: string;
    isGuest?: boolean;
    userId?: string;
  },
  storePath = FEEDBACK_FILE
): ConversionFeedbackRecord {
  const numericRating = typeof input.rating === 'number' ? input.rating : Number(input.rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new FeedbackValidationError('Please select a star rating between 1 and 5.');
  }

  let normalizedComment: string | undefined;
  if (input.comment !== undefined && input.comment !== null) {
    if (typeof input.comment !== 'string') {
      throw new FeedbackValidationError('Feedback comment must be plain text.');
    }
    const trimmed = input.comment.trim();
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      throw new FeedbackValidationError(
        `Feedback comment must be ${MAX_COMMENT_LENGTH} characters or fewer.`
      );
    }
    if (trimmed.length > 0) {
      normalizedComment = trimmed;
    }
  }

  const jobId =
    typeof input.jobId === 'string' && input.jobId.trim().length > 0
      ? input.jobId.trim().slice(0, 128)
      : `fb-${Date.now()}`;
  const fromFormat = (input.fromFormat || 'FILE').trim().toUpperCase().slice(0, 24) || 'FILE';
  const toFormat = (input.toFormat || 'FILE').trim().toUpperCase().slice(0, 24) || 'FILE';
  const engineUsed = (input.engineUsed || 'converter').trim().slice(0, 80) || 'converter';

  const existingAll = loadConversionFeedback(storePath);
  const now = Date.now();
  const existingIdx = existingAll.findIndex((item) => item.jobId === jobId);

  if (existingIdx !== -1) {
    const prev = existingAll[existingIdx];
    const updated: ConversionFeedbackRecord = {
      ...prev,
      rating: numericRating,
      comment: normalizedComment,
      fromFormat,
      toFormat,
      engineUsed,
      isGuest: input.isGuest ?? prev.isGuest,
      userId: input.userId || prev.userId,
      updatedAt: now,
    };
    const next = [updated, ...existingAll.filter((_, idx) => idx !== existingIdx)];
    saveConversionFeedback(next, storePath);
    return updated;
  }

  const created: ConversionFeedbackRecord = {
    id: `fb-${now}-${Math.random().toString(36).slice(2, 8)}`,
    jobId,
    rating: numericRating,
    ...(normalizedComment ? { comment: normalizedComment } : {}),
    fromFormat,
    toFormat,
    engineUsed,
    isGuest: input.isGuest ?? !input.userId,
    ...(input.userId ? { userId: input.userId } : {}),
    createdAt: now,
    updatedAt: now,
  };

  saveConversionFeedback([created, ...existingAll], storePath);
  return created;
}

export function getFeedbackSummary(storePath = FEEDBACK_FILE, recentLimit = 50): FeedbackSummary {
  const all = loadConversionFeedback(storePath);
  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  let sum = 0;
  for (const item of all) {
    sum += item.rating;
    const key = item.rating as 1 | 2 | 3 | 4 | 5;
    if (distribution[key] !== undefined) {
      distribution[key] += 1;
    }
  }

  const totalCount = all.length;
  const averageRating = totalCount > 0 ? Math.round((sum / totalCount) * 100) / 100 : 0;

  return {
    totalCount,
    averageRating,
    distribution,
    recent: all.slice(0, recentLimit),
  };
}
