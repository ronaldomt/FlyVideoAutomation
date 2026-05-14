import { access } from 'node:fs/promises';
import type { AppConfig } from '../../config/config.js';
import type { JobRecord } from '../../core/jobs.js';
import type { Ledger } from '../../core/ledger.js';
import { isFfmpegAvailable } from '../../media/ffmpeg.js';
import type { WipeEligibility } from './wipe-service.js';

export interface RuntimeReadiness {
  config: { localImportRoot: string; driveRootFolderId: string; timezone: string };
  ffmpeg: boolean;
  statePath: string;
}

export class JobService {
  constructor(private readonly deps: { config: AppConfig; ledger: Ledger }) {}

  async readiness(): Promise<RuntimeReadiness> {
    return {
      config: {
        localImportRoot: this.deps.config.localImportRoot,
        driveRootFolderId: this.deps.config.driveRootFolderId,
        timezone: this.deps.config.timezone
      },
      ffmpeg: await isFfmpegAvailable(this.deps.config.ffmpegPath),
      statePath: this.deps.config.statePath
    };
  }

  async history(): Promise<JobRecord[]> {
    return this.deps.ledger.listJobs();
  }

  async jobDetails(jobId: string): Promise<JobRecord | undefined> {
    return this.deps.ledger.getJob(jobId);
  }

  async canRetry(jobId: string): Promise<boolean> {
    const job = await this.deps.ledger.getJob(jobId);
    if (!job || job.status !== 'failed_needs_review') return false;
    try {
      await access(job.localJobPath);
      return true;
    } catch {
      return false;
    }
  }

  async recordWipeEligibility(jobId: string, wipe: WipeEligibility): Promise<JobRecord> {
    return this.deps.ledger.updateJob(jobId, { wipeEligibility: { ...wipe, checkedAt: new Date().toISOString() } });
  }
}
