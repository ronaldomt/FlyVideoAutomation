import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir, writeVideo } from '../test-utils.js';
import { WipeService } from '../../src/control-plane/services/wipe-service.js';
import type { JobRecord } from '../../src/core/jobs.js';

function baseJob(root: string, localPath: string, size: number, status: JobRecord['status'] = 'local_ready'): JobRecord {
  const now = '2026-05-11T12:00:00.000Z';
  return {
    id: 'job-1',
    localJobPath: root,
    status,
    createdAt: now,
    updatedAt: now,
    videos: [{
      sourcePath: '/Volumes/GOPRO/DCIM/100GOPRO/GH010001.MP4',
      localPath,
      copiedAt: now,
      fingerprint: { sourceId: 'card', relativePath: 'DCIM/100GOPRO/GH010001.MP4', size, mtimeMs: 1 }
    }]
  };
}

describe('WipeService', () => {
  it('allows wipe only after local-ready verification confirms matching local files', async () => {
    const root = await tempDir('fly-wipe-');
    const localPath = path.join(root, 'DCIM_100GOPRO_GH010001.MP4');
    await writeVideo(localPath, 'video-content');

    const result = await new WipeService().verify(baseJob(root, localPath, Buffer.byteLength('video-content')));

    expect(result).toEqual({ eligible: true, reasons: [] });
  });

  it('blocks wipe when the job is not locally ready', async () => {
    const root = await tempDir('fly-wipe-status-');
    const localPath = path.join(root, 'DCIM_100GOPRO_GH010001.MP4');
    await writeVideo(localPath, 'video-content');

    const result = await new WipeService().verify(baseJob(root, localPath, Buffer.byteLength('video-content'), 'copying'));

    expect(result.eligible).toBe(false);
    expect(result.reasons).toContain('job is not local-ready: copying');
  });

  it('blocks wipe when a copied file is missing or has the wrong size', async () => {
    const root = await tempDir('fly-wipe-missing-');
    const localPath = path.join(root, 'DCIM_100GOPRO_GH010001.MP4');

    const result = await new WipeService().verify(baseJob(root, localPath, 123));

    expect(result.eligible).toBe(false);
    expect(result.reasons).toContain('missing local file: DCIM_100GOPRO_GH010001.MP4');
  });
});
