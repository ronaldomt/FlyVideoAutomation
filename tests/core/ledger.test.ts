import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Ledger, createEmptyLedger } from '../../src/core/ledger.js';
import { FileStore } from '../../src/state/file-store.js';
import { fingerprintKey, type JobRecord, type SourceVideoFingerprint } from '../../src/core/jobs.js';
import { tempDir } from '../test-utils.js';

function fp(relativePath = 'DCIM/100GOPRO/GX010001.MP4'): SourceVideoFingerprint { return { sourceId: 'card:/Volumes/CARD', relativePath, size: 10, mtimeMs: 1000 }; }
function job(localJobPath: string): JobRecord { const now = new Date().toISOString(); return { id: 'job-1', localJobPath, status: 'detected', createdAt: now, updatedAt: now, videos: [] }; }

describe('Ledger', () => {
  it('records new fingerprints and excludes duplicates', async () => {
    const dir = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(dir, 'state.json'), createEmptyLedger));
    await ledger.createJob(job(dir));
    expect(await ledger.isNewVideo(fp())).toBe(true);
    await ledger.recordImportedVideo('job-1', { fingerprint: fp(), sourcePath: '/card/a.mp4', localPath: '/local/a.mp4', copiedAt: new Date().toISOString() });
    expect(await ledger.isNewVideo(fp())).toBe(false);
  });

  it('persists failed jobs and retry lookup after reload', async () => {
    const dir = await tempDir();
    const state = path.join(dir, 'state.json');
    const ledger = new Ledger(new FileStore(state, createEmptyLedger));
    await ledger.createJob(job(dir));
    await ledger.recordImportedVideo('job-1', { fingerprint: fp(), sourcePath: '/card/a.mp4', localPath: path.join(dir, 'a.mp4'), copiedAt: new Date().toISOString() });
    await ledger.markFailed('job-1', 'uploading', new Error('upload failed'));
    const reloaded = new Ledger(new FileStore(state, createEmptyLedger));
    const retry = await reloaded.retryJob();
    expect(retry?.id).toBe('job-1');
    expect(retry?.status).toBe('failed_needs_review');
    expect(retry?.videos[0].localPath).toContain('a.mp4');
  });
});
