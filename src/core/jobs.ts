export type JobStatus =
  | 'detected'
  | 'copying'
  | 'copied'
  | 'extracting_frames'
  | 'frames_extracted'
  | 'local_ready'
  | 'queued'
  | 'uploading'
  | 'uploaded'
  | 'sharing'
  | 'complete'
  | 'failed_needs_review'
  | 'pending_retry';

export interface SourceVideoFingerprint {
  sourceId: string;
  relativePath: string;
  size: number;
  mtimeMs: number;
}

export interface ImportedVideoRecord {
  fingerprint: SourceVideoFingerprint;
  sourcePath: string;
  localPath: string;
  copiedAt: string;
}

export interface JobFailure {
  stage: JobStatus | 'copying' | 'extracting_frames' | 'uploading' | 'sharing';
  message: string;
  at: string;
}

export interface SelectedCustomerEvent {
  eventId?: string;
  summary?: string;
  start?: string;
}

export interface JobCustomerContext {
  customerName: string;
  customerFolderName: string;
  operatingDate: string;
  calendarEvent?: SelectedCustomerEvent;
}

export interface SourceDeletionDecision {
  requested: boolean;
  status: 'not_requested' | 'deleted' | 'blocked_verification_failed' | 'failed';
  reason?: string;
  deletedAt?: string;
  deletedFiles?: string[];
}

export interface WipeEligibilityRecord {
  eligible: boolean;
  reasons: string[];
  checkedAt: string;
}

export interface JobRecord {
  id: string;
  sourceId?: string;
  sourceRoot?: string;
  localJobPath: string;
  localPhotosPath?: string;
  localVideosPath?: string;
  status: JobStatus;
  createdAt: string;
  updatedAt: string;
  videos: ImportedVideoRecord[];
  driveDateFolderId?: string;
  driveJobFolderId?: string;
  publicLink?: string;
  failure?: JobFailure;
  customer?: JobCustomerContext;
  sourceDeletion?: SourceDeletionDecision;
  wipeEligibility?: WipeEligibilityRecord;
  logSyncFailure?: string;
}

export interface LedgerData {
  version: 1;
  importedFingerprints: Record<string, ImportedVideoRecord>;
  jobs: Record<string, JobRecord>;
}

export function createEmptyLedger(): LedgerData {
  return { version: 1, importedFingerprints: {}, jobs: {} };
}

export function fingerprintKey(fingerprint: SourceVideoFingerprint): string {
  return [fingerprint.sourceId, fingerprint.relativePath, fingerprint.size, Math.round(fingerprint.mtimeMs)].join('|');
}

export function newJobId(now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return `job-${stamp}-${Math.random().toString(36).slice(2, 8)}`;
}
