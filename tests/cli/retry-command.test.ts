import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { retryCommand } from '../../src/cli/commands/retry.js';
import { Ledger, createEmptyLedger } from '../../src/core/ledger.js';
import { FileStore } from '../../src/state/file-store.js';
import { MemoryLogger } from '../../src/logging/logger.js';
import { tempDir, testConfig, writeVideo } from '../test-utils.js';

describe('retryCommand', () => {
  it('retries a failed job from local files without source media', async () => {
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const localJob = path.join(importRoot, 'job-1');
    await writeVideo(path.join(localJob, 'A.MP4'), 'A');
    const now = new Date().toISOString();
    await ledger.createJob({ id: 'job-1', localJobPath: localJob, status: 'failed_needs_review', createdAt: now, updatedAt: now, videos: [{ fingerprint: { sourceId: 'card', relativePath: 'A.MP4', size: 1, mtimeMs: 1 }, sourcePath: '/missing/A.MP4', localPath: path.join(localJob, 'A.MP4'), copiedAt: now }] });
    let retried = 0;
    const code = await retryCommand([], { config: testConfig(importRoot), ledger, logger: new MemoryLogger(), processor: { retryJob: async () => { retried += 1; return (await ledger.getJob('job-1'))!; } } as any });
    expect(code).toBe(0);
    expect(retried).toBe(1);
  });

  it('reports review-needed when local files are missing', async () => {
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const now = new Date().toISOString();
    await ledger.createJob({ id: 'job-1', localJobPath: path.join(importRoot, 'missing'), status: 'failed_needs_review', createdAt: now, updatedAt: now, videos: [] });
    const logger = new MemoryLogger();
    const code = await retryCommand([], { config: testConfig(importRoot), ledger, logger });
    expect(code).toBe(1);
    expect(logger.contains('error', 'local job folder is missing')).toBe(true);
  });
});

import { normalizeConfig } from '../../src/config/config.js';

describe('retryCommand auth readiness', () => {
  it('exits before mutating retry job when OAuth token is missing', async () => {
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const localJob = path.join(importRoot, 'job-1');
    await writeVideo(path.join(localJob, 'A.MP4'), 'A');
    const now = new Date().toISOString();
    await ledger.createJob({ id: 'job-1', localJobPath: localJob, status: 'failed_needs_review', createdAt: now, updatedAt: now, videos: [] });
    const client = path.join(importRoot, 'client.json');
    await writeVideo(client, JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret', redirect_uris: ['urn:ietf:wg:oauth:2.0:oob'] } }));
    const config = normalizeConfig({ localImportRoot: importRoot, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: client, tokenPath: path.join(importRoot, 'missing-token.json') } });
    const logger = new MemoryLogger();
    const code = await retryCommand([], { config, ledger, logger });
    expect(code).toBe(1);
    expect((await ledger.getJob('job-1'))?.status).toBe('failed_needs_review');
    expect(logger.contains('error', 'OAuth login required')).toBe(true);
  });

  it('reaches injected retry workflow when OAuth readiness is mocked as ready', async () => {
    const importRoot = await tempDir();
    const ledger = new Ledger(new FileStore(path.join(importRoot, 'state.json'), createEmptyLedger));
    const localJob = path.join(importRoot, 'job-1');
    await writeVideo(path.join(localJob, 'A.MP4'), 'A');
    const now = new Date().toISOString();
    await ledger.createJob({ id: 'job-1', localJobPath: localJob, status: 'failed_needs_review', createdAt: now, updatedAt: now, videos: [] });
    const config = normalizeConfig({ localImportRoot: importRoot, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: path.join(importRoot, 'client.json'), tokenPath: path.join(importRoot, 'token.json') } });
    let retried = 0;
    const code = await retryCommand([], { config, ledger, logger: new MemoryLogger(), authReadyCheck: async () => undefined, processor: { retryJob: async (job: any) => { retried += 1; return job; } } });
    expect(code).toBe(0);
    expect(retried).toBe(1);
  });
});
