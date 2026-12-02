import type { ConversionOptions } from '../utils/conversionLogic';

export type QueueItemStatus = 'ready' | 'awaiting-consent' | 'converting' | 'finished' | 'error';

export interface QueueItemFeedback {
  rating: number;
  comment?: string;
  submitted: boolean;
  submitting?: boolean;
  error?: string;
}

export interface QueueItem {
  id: string;
  file: File;
  filename: string;
  sizeBytes: number;
  fromFormat: string;
  toFormat: string;
  options: ConversionOptions;
  status: QueueItemStatus;
  progress: number;
  jobId?: string;
  outputFilename?: string;
  outputFormat?: string;
  outputSizeBytes?: number;
  mimeType?: string;
  engineUsed?: string;
  processedLocally?: boolean;
  durationMs?: number;
  downloadUrl?: string;
  previewUrl?: string;
  inlineBlobUrl?: string;
  error?: string;
  feedback?: QueueItemFeedback;
}

export interface StatsData {
  filesConverted: number;
  bytesProcessed: number;
  sessionFilesConverted: number;
  updatedAt: string;
}

export type ActiveModalType =
  | null
  | 'api'
  | 'pricing'
  | 'security'
  | 'status'
  | 'about'
  | 'blog'
  | 'privacy'
  | 'terms'
  | 'cookies'
  | 'dmca'
  | 'imprint'
  | 'contact';
