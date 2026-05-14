import { stat } from 'node:fs/promises';
import path from 'node:path';
import type { JobRecord } from '../../core/jobs.js';

export interface WipeEligibility {
  eligible: boolean;
  reasons: string[];
}

export class WipeService {
  async verify(job: JobRecord): Promise<WipeEligibility> {
    const reasons: string[] = [];
    if (job.status !== 'local_ready' && job.status !== 'queued' && job.status !== 'uploading' && job.status !== 'complete') {
      reasons.push(`job is not local-ready: ${job.status}`);
    }
    for (const video of job.videos) {
      const sourceName = path.basename(video.sourcePath);
      const localName = path.basename(video.localPath);
      if (!localName.includes(path.parse(sourceName).name)) reasons.push(`local filename does not match source: ${sourceName}`);
      try {
        const localStats = await stat(video.localPath);
        if (localStats.size !== video.fingerprint.size) reasons.push(`local size mismatch: ${sourceName}`);
      } catch {
        reasons.push(`missing local file: ${localName}`);
      }
    }
    return { eligible: reasons.length === 0, reasons };
  }
}
