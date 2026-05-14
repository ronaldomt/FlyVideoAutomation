import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir, writeVideo } from '../test-utils.js';
import { OperatorLoopService } from '../../src/control-plane/services/operator-loop-service.js';
import type { Processor } from '../../src/core/processor.js';
import type { UploadQueue } from '../../src/control-plane/queue/upload-queue.js';
import type { JobRecord } from '../../src/core/jobs.js';
import type { MediaSource } from '../../src/core/source.js';

describe('OperatorLoopService', () => {
  it('returns safe-to-remove after local-ready verification and queues upload serially', async () => {
    const root = await tempDir('fly-operator-loop-');
    await mkdir(root, { recursive: true });
    const sourcePath = path.join(root, 'GH010001.MP4');
    const localPath = path.join(root, 'DCIM_100GOPRO_GH010001.MP4');
    await writeVideo(sourcePath, 'video-content');
    await writeVideo(localPath, 'video-content');
    const now = '2026-05-12T00:00:00.000Z';
    const localReady: JobRecord = {
      id: 'job-1', localJobPath: root, status: 'local_ready', createdAt: now, updatedAt: now,
      videos: [{ sourcePath, localPath, copiedAt: now, fingerprint: { sourceId: 'card', relativePath: 'DCIM/100GOPRO/GH010001.MP4', size: Buffer.byteLength('video-content'), mtimeMs: 1 } }],
      sourceDeletion: { requested: true, status: 'blocked_verification_failed', reason: 'pending' }
    };
    const processor = { async processSource() { return localReady; } } as unknown as Processor;
    let updated = localReady;
    const queue = { async enqueue(jobId: string) { return { ...updated, id: jobId, status: 'queued' as const }; } } as unknown as UploadQueue;
    const source = { id: 'card', rootPath: '/Volumes/GOPRO', label: 'GOPRO', mediaFolders: [], videos: [], platform: 'macos' } as MediaSource;

    const result = await new OperatorLoopService({ processor, uploadQueue: queue, updateJob: async (_jobId, patch) => { updated = { ...updated, ...patch }; return updated; } }).processSource(source, { deleteSourceFiles: true });

    expect(result.safeToRemove).toBe(true);
    expect(result.wipe?.eligible).toBe(true);
    expect(result.job?.status).toBe('queued');
    expect(result.job?.sourceDeletion?.status).toBe('deleted');
    await expect(stat(sourcePath)).rejects.toThrow();
  });
});
