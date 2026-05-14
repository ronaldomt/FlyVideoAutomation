import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { testConfig, tempDir } from '../test-utils.js';
import { FileStore } from '../../src/state/file-store.js';
import { createEmptyLedger, type JobRecord } from '../../src/core/jobs.js';
import { createLedger } from '../../src/core/ledger.js';
import { JobService } from '../../src/control-plane/services/job-service.js';
import { UploadQueue } from '../../src/control-plane/queue/upload-queue.js';
import { createControlPlaneServer, handleControlPlaneRequest, isLocalHost } from '../../src/control-plane/api/server.js';
import type { DriveWorkflow } from '../../src/core/processor.js';
import { mkdir, writeFile } from 'node:fs/promises';

async function setup() {
  const root = await tempDir('fly-api-');
  const ledger = createLedger(new FileStore(path.join(root, '.state.json'), createEmptyLedger));
  const config = testConfig(root);
  const service = new JobService({ ledger, config });
  return { root, ledger, config, service };
}

function job(id: string, root: string, status: JobRecord['status'] = 'local_ready'): JobRecord {
  const now = '2026-05-11T12:00:00.000Z';
  return { id, localJobPath: path.join(root, id), status, createdAt: now, updatedAt: now, videos: [] };
}

describe('control plane API server', () => {
  it('only accepts same-machine bind hosts', () => {
    expect(isLocalHost('127.0.0.1')).toBe(true);
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('0.0.0.0')).toBe(false);
    expect(() => createControlPlaneServer({ jobService: {} as JobService }, '0.0.0.0')).toThrow(/localhost only/);
  });

  it('exposes health and local job history routes', async () => {
    const { root, ledger, service } = await setup();
    await ledger.createJob(job('job-1', root));

    const health = await handleControlPlaneRequest({ method: 'GET', url: '/health' }, { jobService: service });
    const jobs = await handleControlPlaneRequest({ method: 'GET', url: '/api/jobs' }, { jobService: service });
    const details = await handleControlPlaneRequest({ method: 'GET', url: '/api/jobs/job-1' }, { jobService: service });

    expect(health).toEqual({ status: 200, body: { ok: true, scope: 'local-only' } });
    expect(jobs.status).toBe(200);
    expect((jobs.body as { jobs: JobRecord[] }).jobs.map((item) => item.id)).toEqual(['job-1']);
    expect((details.body as { job: JobRecord }).job.status).toBe('local_ready');
  });

  it('routes failed job retry through the upload queue', async () => {
    const { root, ledger, config, service } = await setup();
    await ledger.createJob(job('job-retry', root, 'failed_needs_review'));
    const drive: DriveWorkflow = { async uploadAndShare() { return { dateFolderId: 'date', jobFolderId: 'folder' }; } };
    const queue = new UploadQueue({ ledger, config, drive });
    let kicked = false;

    const response = await handleControlPlaneRequest({ method: 'POST', url: '/api/jobs/job-retry/retry' }, { jobService: service, uploadQueue: queue, uploadWorker: { kick: () => { kicked = true; } } });

    expect(response.status).toBe(200);
    expect((response.body as { job: JobRecord }).job.status).toBe('queued');
    expect(kicked).toBe(true);
  });

  it('persists wipe eligibility verification on the job record', async () => {
    const { root, ledger, service } = await setup();
    const localPath = path.join(root, 'job-wipe', 'VIDEOS', 'GX010001.MP4');
    await mkdir(path.dirname(localPath), { recursive: true });
    await writeFile(localPath, 'video');
    await ledger.createJob({
      ...job('job-wipe', root, 'complete'),
      videos: [{
        sourcePath: '/Volumes/SD/DCIM/100GOPRO/GX010001.MP4',
        localPath,
        copiedAt: '2026-05-11T12:01:00.000Z',
        fingerprint: { sourceId: 'SD:/Volumes/SD', relativePath: 'DCIM/100GOPRO/GX010001.MP4', size: 5, mtimeMs: 1 }
      }]
    });

    const response = await handleControlPlaneRequest({ method: 'GET', url: '/api/jobs/job-wipe/wipe-eligibility' }, { jobService: service });
    const stored = await ledger.getJob('job-wipe');

    expect(response.status).toBe(200);
    expect((response.body as any).wipe.eligible).toBe(true);
    expect(stored?.wipeEligibility).toMatchObject({ eligible: true, reasons: [] });
    expect(stored?.wipeEligibility?.checkedAt).toBeTruthy();
  });
});
