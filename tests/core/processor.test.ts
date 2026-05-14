import { readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Processor } from '../../src/core/processor.js';
import { Ledger, createEmptyLedger } from '../../src/core/ledger.js';
import { FileStore } from '../../src/state/file-store.js';
import { createSourceVideo, type MediaSource } from '../../src/core/source.js';
import { prepareCustomerJob } from '../../src/core/customer-job.js';
import { tempDir, testConfig, writeVideo } from '../test-utils.js';
import { FakeDriveClient } from '../../src/test-support/fake-drive.js';
import { GoogleDriveWorkflow } from '../../src/drive/workflow.js';

async function source(root: string): Promise<MediaSource> {
  const statsA = await import('node:fs/promises').then((fs) => fs.stat(path.join(root, 'DCIM', '100', 'A.MP4')));
  const statsB = await import('node:fs/promises').then((fs) => fs.stat(path.join(root, 'DCIM', '100', 'B.MP4')));
  return { id: 'card', rootPath: root, label: 'card', mediaFolders: [path.join(root, 'DCIM')], videos: [createSourceVideo(root, path.join(root, 'DCIM', '100', 'A.MP4'), statsA, 'card'), createSourceVideo(root, path.join(root, 'DCIM', '100', 'B.MP4'), statsB, 'card')] };
}

describe('Processor', () => {
  it('copies only new videos into one local job folder', async () => {
    const card = await tempDir();
    await writeVideo(path.join(card, 'DCIM', '100', 'A.MP4'), 'A');
    await writeVideo(path.join(card, 'DCIM', '100', 'B.MP4'), 'B');
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const media = await source(card);
    const existingJob: any = { id: 'old', localJobPath: importRoot, status: 'complete', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), videos: [] };
    await ledger.createJob(existingJob);
    await ledger.recordImportedVideo('old', { fingerprint: media.videos[0].fingerprint, sourcePath: media.videos[0].path, localPath: '/old/A.MP4', copiedAt: new Date().toISOString() });
    const job = await new Processor({ config: testConfig(importRoot), ledger }).processSource(media);
    expect(job?.videos).toHaveLength(1);
    expect(job?.videos[0].sourcePath).toContain('B.MP4');
    expect(await readFile(job!.videos[0].localPath, 'utf8')).toBe('B');
  });

  it('does not create a misleading job when no new videos exist', async () => {
    const card = await tempDir();
    await writeVideo(path.join(card, 'DCIM', '100', 'A.MP4'), 'A');
    await writeVideo(path.join(card, 'DCIM', '100', 'B.MP4'), 'B');
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const media = await source(card);
    const old: any = { id: 'old', localJobPath: importRoot, status: 'complete', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), videos: [] };
    await ledger.createJob(old);
    for (const video of media.videos) await ledger.recordImportedVideo('old', { fingerprint: video.fingerprint, sourcePath: video.path, localPath: `/old/${video.relativePath}`, copiedAt: new Date().toISOString() });
    expect(await new Processor({ config: testConfig(importRoot), ledger }).processSource(media)).toBeNull();
    expect(Object.keys((await ledger.data()).jobs)).toEqual(['old']);
  });

  it('marks extraction failures as failed/review-needed and keeps local files', async () => {
    const card = await tempDir();
    await writeVideo(path.join(card, 'DCIM', '100', 'A.MP4'), 'A');
    await writeVideo(path.join(card, 'DCIM', '100', 'B.MP4'), 'B');
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const job = await new Processor({ config: testConfig(importRoot), ledger, extractor: { extractJob: async () => { throw new Error('ffmpeg failed'); } } as any }).processSource(await source(card));
    expect(job?.status).toBe('failed_needs_review');
    expect(job?.videos.length).toBeGreaterThan(0);
  });

  it('uses customer context to create TD customer FOTOS and VIDEOS folders', async () => {
    const card = await tempDir();
    await writeVideo(path.join(card, 'DCIM', '100', 'A.MP4'), 'A');
    await writeVideo(path.join(card, 'DCIM', '100', 'B.MP4'), 'B');
    const importRoot = await tempDir();
    const config = testConfig(importRoot);
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const prepared = prepareCustomerJob(config, { customerName: 'Maria Silva', operatingDate: new Date('2026-05-11T12:00:00Z') });
    const job = await new Processor({ config, ledger, extractor: { extractJob: async (request: any) => {
      expect(request.outputDir).toBe(path.join(importRoot, 'TD_Maria Silva', 'FOTOS'));
      return [];
    } } as any }).processSource(await source(card), prepared);
    expect(job?.localJobPath).toBe(path.join(importRoot, 'TD_Maria Silva'));
    expect(job?.videos.every((video) => video.localPath.includes(`${path.sep}VIDEOS${path.sep}`))).toBe(true);
  });

  it('does not mark partially copied videos as imported when copy fails mid-job', async () => {
    const card = await tempDir();
    await writeVideo(path.join(card, 'DCIM', '100', 'A.MP4'), 'A');
    await writeVideo(path.join(card, 'DCIM', '100', 'B.MP4'), 'B');
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const media = await source(card);
    await unlink(path.join(card, 'DCIM', '100', 'B.MP4'));

    const job = await new Processor({ config: testConfig(importRoot), ledger }).processSource(media);

    expect(job?.status).toBe('failed_needs_review');
    expect(Object.keys((await ledger.data()).importedFingerprints)).toHaveLength(0);
  });
});


describe('Processor Drive completion safety', () => {
  it('does not mark complete when public share verification fails', async () => {
    const card = await tempDir();
    await writeVideo(path.join(card, 'DCIM', '100', 'A.MP4'), 'A');
    await writeVideo(path.join(card, 'DCIM', '100', 'B.MP4'), 'B');
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const fakeDrive = new FakeDriveClient('rootFolderId12345');
    fakeDrive.verifySharing = false;
    const job = await new Processor({
      config: testConfig(importRoot),
      ledger,
      extractor: { extractJob: async () => [] } as any,
      drive: new GoogleDriveWorkflow(fakeDrive)
    }).processSource(await source(card));
    expect(job?.status).toBe('failed_needs_review');
    expect(job?.failure?.stage).toBe('uploading');
  });
});
