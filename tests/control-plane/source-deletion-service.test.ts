import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SourceDeletionService } from '../../src/control-plane/services/source-deletion-service.js';
import type { JobRecord } from '../../src/core/jobs.js';
import { tempDir, writeVideo } from '../test-utils.js';

async function jobWithSource() {
  const root = await tempDir('fly-source-delete-');
  await mkdir(path.join(root, 'source'), { recursive: true });
  await mkdir(path.join(root, 'local'), { recursive: true });
  const sourcePath = path.join(root, 'source', 'GH010001.MP4');
  const localPath = path.join(root, 'local', 'GH010001.MP4');
  await writeVideo(sourcePath, 'video-content');
  await writeVideo(localPath, 'video-content');
  const now = '2026-05-13T00:00:00.000Z';
  const job: JobRecord = {
    id: 'job-1',
    localJobPath: path.join(root, 'local'),
    status: 'local_ready',
    createdAt: now,
    updatedAt: now,
    videos: [{ sourcePath, localPath, copiedAt: now, fingerprint: { sourceId: 'card', relativePath: 'DCIM/GH010001.MP4', size: Buffer.byteLength('video-content'), mtimeMs: 1 } }],
    sourceDeletion: { requested: true, status: 'blocked_verification_failed', reason: 'pending' }
  };
  return { job, sourcePath };
}

describe('SourceDeletionService', () => {
  it('deletes source files only after local verification passes and deletion was requested', async () => {
    const { job, sourcePath } = await jobWithSource();

    const result = await new SourceDeletionService().deleteAfterLocalVerification(job, { eligible: true, reasons: [] });

    expect(result.status).toBe('deleted');
    expect(result.deletedFiles).toEqual([sourcePath]);
    await expect(stat(sourcePath)).rejects.toThrow();
  });

  it('blocks destructive deletion when local verification fails', async () => {
    const { job, sourcePath } = await jobWithSource();

    const result = await new SourceDeletionService().deleteAfterLocalVerification(job, { eligible: false, reasons: ['missing local file'] });

    expect(result.status).toBe('blocked_verification_failed');
    await expect(stat(sourcePath)).resolves.toBeTruthy();
  });

  it('does nothing when the operator chose not to delete source files', async () => {
    const { job, sourcePath } = await jobWithSource();
    job.sourceDeletion = { requested: false, status: 'not_requested' };

    const result = await new SourceDeletionService().deleteAfterLocalVerification(job, { eligible: true, reasons: [] });

    expect(result).toEqual({ requested: false, status: 'not_requested' });
    await expect(stat(sourcePath)).resolves.toBeTruthy();
  });
});
