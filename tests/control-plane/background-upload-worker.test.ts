import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BackgroundUploadWorker } from '../../src/control-plane/queue/background-upload-worker.js';
import { UploadQueue } from '../../src/control-plane/queue/upload-queue.js';
import type { DriveWorkflow } from '../../src/core/processor.js';
import { FileStore } from '../../src/state/file-store.js';
import { createEmptyLedger, type JobRecord } from '../../src/core/jobs.js';
import { createLedger } from '../../src/core/ledger.js';
import { testConfig, tempDir } from '../test-utils.js';

function job(id: string, root: string): JobRecord {
  const now = '2026-05-13T00:00:00.000Z';
  return { id, localJobPath: path.join(root, id), status: 'local_ready', createdAt: now, updatedAt: now, videos: [] };
}

describe('BackgroundUploadWorker', () => {
  it('drains queued uploads in the background when kicked', async () => {
    const root = await tempDir('fly-bg-upload-');
    const ledger = createLedger(new FileStore(path.join(root, '.state.json'), createEmptyLedger));
    await ledger.createJob(job('job-a', root));
    await ledger.createJob(job('job-b', root));
    const uploaded: string[] = [];
    const drive: DriveWorkflow = {
      async uploadAndShare(current) {
        uploaded.push(current.id);
        return { dateFolderId: `date-${current.id}`, jobFolderId: `folder-${current.id}`, publicLink: `https://drive.test/${current.id}` };
      }
    };
    const queue = new UploadQueue({ ledger, config: testConfig(root), drive });
    await queue.enqueue('job-a');
    await queue.enqueue('job-b');

    const worker = new BackgroundUploadWorker(queue);
    worker.kick();
    await worker.waitForIdle();

    expect(uploaded).toEqual(['job-a', 'job-b']);
    expect((await ledger.getJob('job-a'))?.status).toBe('complete');
    expect((await ledger.getJob('job-b'))?.status).toBe('complete');
  });
});
