import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { testConfig, tempDir } from '../test-utils.js';
import { FileStore } from '../../src/state/file-store.js';
import { createLedger } from '../../src/core/ledger.js';
import { createEmptyLedger, type JobRecord } from '../../src/core/jobs.js';
import { UploadQueue } from '../../src/control-plane/queue/upload-queue.js';
import type { DriveWorkflow } from '../../src/core/processor.js';

async function ledgerFor(root: string) {
  return createLedger(new FileStore(path.join(root, '.state.json'), createEmptyLedger));
}

function job(id: string, root: string, status: JobRecord['status'] = 'local_ready'): JobRecord {
  const now = '2026-05-11T12:00:00.000Z';
  return {
    id,
    localJobPath: path.join(root, id),
    status,
    createdAt: now,
    updatedAt: now,
    videos: []
  };
}

describe('UploadQueue', () => {
  it('enqueues local-ready jobs and uploads one job at a time', async () => {
    const root = await tempDir('fly-queue-');
    await mkdir(path.join(root, 'job-a'), { recursive: true });
    const ledger = await ledgerFor(root);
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
    const first = await queue.runNext();

    expect(uploaded).toEqual(['job-a']);
    expect(first?.status).toBe('complete');
    expect(first?.driveJobFolderId).toBe('folder-job-a');
    expect((await queue.queuedJobs()).map((item) => item.id)).toEqual(['job-b']);
  });

  it('marks queued upload failures as needing review', async () => {
    const root = await tempDir('fly-queue-fail-');
    const ledger = await ledgerFor(root);
    await ledger.createJob(job('job-fail', root));
    const drive: DriveWorkflow = {
      async uploadAndShare() {
        throw new Error('network down');
      }
    };
    const queue = new UploadQueue({ ledger, config: testConfig(root), drive });

    await queue.enqueue('job-fail');
    const failed = await queue.runNext();

    expect(failed?.status).toBe('failed_needs_review');
    expect(failed?.failure?.stage).toBe('uploading');
    expect(failed?.failure?.message).toContain('network down');
  });

  it('keeps non-local-ready jobs unchanged when enqueue is requested', async () => {
    const root = await tempDir('fly-queue-ignore-');
    const ledger = await ledgerFor(root);
    await ledger.createJob(job('job-copying', root, 'copying'));
    const drive: DriveWorkflow = { async uploadAndShare() { throw new Error('should not run'); } };
    const queue = new UploadQueue({ ledger, config: testConfig(root), drive });

    const unchanged = await queue.enqueue('job-copying');

    expect(unchanged.status).toBe('copying');
    expect(await queue.queuedJobs()).toEqual([]);
  });
});
