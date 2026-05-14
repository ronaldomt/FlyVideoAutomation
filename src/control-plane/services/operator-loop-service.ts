import type { JobRecord } from '../../core/jobs.js';
import type { Processor, ProcessSourceOptions } from '../../core/processor.js';
import type { MediaSource } from '../../core/source.js';
import type { UploadQueue } from '../queue/upload-queue.js';
import { WipeService, type WipeEligibility } from './wipe-service.js';
import { SourceDeletionService } from './source-deletion-service.js';

export interface OperatorLoopResult {
  job: JobRecord | null;
  safeToRemove: boolean;
  wipe?: WipeEligibility;
  sourceDeletion?: JobRecord['sourceDeletion'];
}

export class OperatorLoopService {
  private readonly wipe = new WipeService();
  private readonly sourceDeletion = new SourceDeletionService();
  constructor(private readonly deps: { processor: Processor; uploadQueue: UploadQueue; updateJob?: (jobId: string, patch: Partial<JobRecord>) => Promise<JobRecord> }) {}

  async processSource(source: MediaSource, options: ProcessSourceOptions = {}): Promise<OperatorLoopResult> {
    let job = await this.deps.processor.processSource(source, { ...options, queueUpload: true });
    if (!job) return { job, safeToRemove: false };
    const wipe = await this.wipe.verify(job);
    const sourceDeletion = await this.sourceDeletion.deleteAfterLocalVerification(job, wipe);
    if (this.deps.updateJob && (sourceDeletion.requested || job.sourceDeletion)) {
      job = await this.deps.updateJob(job.id, { sourceDeletion });
    } else {
      job = { ...job, sourceDeletion };
    }
    const finalJob = job.status === 'local_ready' ? await this.deps.uploadQueue.enqueue(job.id) : job;
    return { job: finalJob, safeToRemove: wipe.eligible, wipe, sourceDeletion: finalJob.sourceDeletion };
  }
}
