import type { FileStore } from '../state/file-store.js';
import { createEmptyLedger, fingerprintKey, type ImportedVideoRecord, type JobRecord, type JobStatus, type LedgerData, type SourceVideoFingerprint } from './jobs.js';

export class Ledger {
  constructor(private readonly store: FileStore<LedgerData>) {}

  async data(): Promise<LedgerData> {
    return this.store.read();
  }

  async isNewVideo(fingerprint: SourceVideoFingerprint): Promise<boolean> {
    const data = await this.store.read();
    return !data.importedFingerprints[fingerprintKey(fingerprint)];
  }

  async filterNewVideos<T extends { fingerprint: SourceVideoFingerprint }>(videos: T[]): Promise<T[]> {
    const data = await this.store.read();
    return videos.filter((video) => !data.importedFingerprints[fingerprintKey(video.fingerprint)]);
  }

  async createJob(job: JobRecord): Promise<JobRecord> {
    const data = await this.store.read();
    data.jobs[job.id] = job;
    await this.store.write(data);
    return job;
  }

  async getJob(jobId: string): Promise<JobRecord | undefined> {
    const data = await this.store.read();
    return data.jobs[jobId];
  }

  async listJobs(): Promise<JobRecord[]> {
    const data = await this.store.read();
    return Object.values(data.jobs).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async updateJob(jobId: string, patch: Partial<JobRecord>): Promise<JobRecord> {
    const data = await this.store.read();
    const existing = data.jobs[jobId];
    if (!existing) throw new Error(`Unknown job: ${jobId}`);
    const updated: JobRecord = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    data.jobs[jobId] = updated;
    await this.store.write(data);
    return updated;
  }

  async setStatus(jobId: string, status: JobStatus): Promise<JobRecord> {
    return this.updateJob(jobId, { status });
  }

  async recordImportedVideo(jobId: string, video: ImportedVideoRecord): Promise<void> {
    const data = await this.store.read();
    const job = data.jobs[jobId];
    if (!job) throw new Error(`Unknown job: ${jobId}`);
    data.importedFingerprints[fingerprintKey(video.fingerprint)] = video;
    job.videos = [...job.videos.filter((item) => fingerprintKey(item.fingerprint) !== fingerprintKey(video.fingerprint)), video];
    job.updatedAt = new Date().toISOString();
    data.jobs[jobId] = job;
    await this.store.write(data);
  }

  async markFailed(jobId: string, stage: JobStatus | 'copying' | 'extracting_frames' | 'uploading' | 'sharing', error: unknown): Promise<JobRecord> {
    const message = error instanceof Error ? error.message : String(error);
    return this.updateJob(jobId, {
      status: 'failed_needs_review',
      failure: { stage, message, at: new Date().toISOString() }
    });
  }

  async retryableJobs(): Promise<JobRecord[]> {
    const data = await this.store.read();
    return Object.values(data.jobs).filter((job) => job.status === 'failed_needs_review' || job.status === 'pending_retry');
  }

  async retryJob(jobId?: string): Promise<JobRecord | undefined> {
    if (jobId) return this.getJob(jobId);
    return (await this.retryableJobs())[0];
  }
}

export function createLedger(store: FileStore<LedgerData>): Ledger {
  return new Ledger(store);
}

export { createEmptyLedger };
