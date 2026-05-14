import type { AppConfig } from '../../config/config.js';
import type { JobRecord } from '../../core/jobs.js';
import type { Ledger } from '../../core/ledger.js';
import type { DriveWorkflow } from '../../core/processor.js';
import type { Logger } from '../../logging/logger.js';
import { noopLogger } from '../../logging/logger.js';

export class UploadQueue {
  private running = false;
  private readonly logger: Logger;

  constructor(private readonly deps: { ledger: Ledger; drive: DriveWorkflow; config: AppConfig; logger?: Logger }) {
    this.logger = deps.logger ?? noopLogger;
  }

  async enqueue(jobId: string): Promise<JobRecord> {
    const job = await this.deps.ledger.getJob(jobId);
    if (!job) throw new Error(`Unknown job: ${jobId}`);
    if (job.status !== 'local_ready' && job.status !== 'failed_needs_review') return job;
    return this.deps.ledger.setStatus(jobId, 'queued');
  }

  async queuedJobs(): Promise<JobRecord[]> {
    return (await this.deps.ledger.listJobs()).filter((job) => job.status === 'queued');
  }

  async runNext(): Promise<JobRecord | undefined> {
    if (this.running) return undefined;
    const next = (await this.queuedJobs())[0];
    if (!next) return undefined;
    this.running = true;
    try {
      await this.deps.ledger.setStatus(next.id, 'uploading');
      const upload = await this.deps.drive.uploadAndShare(next, this.deps.config);
      return this.deps.ledger.updateJob(next.id, {
        status: 'complete',
        driveDateFolderId: upload.dateFolderId,
        driveJobFolderId: upload.jobFolderId,
        publicLink: upload.publicLink,
        logSyncFailure: upload.logSyncFailure
      });
    } catch (error) {
      this.logger.error('Queued upload failed', { jobId: next.id, error: error instanceof Error ? error.message : String(error) });
      return this.deps.ledger.markFailed(next.id, 'uploading', error);
    } finally {
      this.running = false;
    }
  }

  async drain(): Promise<JobRecord[]> {
    const completed: JobRecord[] = [];
    while (true) {
      const job = await this.runNext();
      if (!job) return completed;
      completed.push(job);
    }
  }
}
