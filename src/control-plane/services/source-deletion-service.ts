import { unlink } from 'node:fs/promises';
import type { JobRecord, SourceDeletionDecision } from '../../core/jobs.js';
import type { WipeEligibility } from './wipe-service.js';

export class SourceDeletionService {
  async deleteAfterLocalVerification(job: JobRecord, wipe: WipeEligibility): Promise<SourceDeletionDecision> {
    if (!job.sourceDeletion?.requested) return { requested: false, status: 'not_requested' };
    if (!wipe.eligible) {
      return {
        requested: true,
        status: 'blocked_verification_failed',
        reason: wipe.reasons.join('; ') || 'Local verification failed; source files were not deleted.'
      };
    }

    const deletedFiles: string[] = [];
    try {
      for (const video of job.videos) {
        await unlink(video.sourcePath);
        deletedFiles.push(video.sourcePath);
      }
      return { requested: true, status: 'deleted', deletedAt: new Date().toISOString(), deletedFiles };
    } catch (error) {
      return {
        requested: true,
        status: 'failed',
        reason: error instanceof Error ? error.message : String(error),
        deletedFiles
      };
    }
  }
}
