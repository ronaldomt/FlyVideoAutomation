import { describe, expect, it } from 'vitest';
import { testConfig, tempDir } from '../test-utils.js';
import { ConfigService } from '../../src/control-plane/services/config-service.js';
import { JobService } from '../../src/control-plane/services/job-service.js';
import { createLedger, createEmptyLedger } from '../../src/core/ledger.js';
import { FileStore } from '../../src/state/file-store.js';
import { handleControlPlaneRequest } from '../../src/control-plane/api/server.js';
import path from 'node:path';
import { access, readFile } from 'node:fs/promises';

describe('config routes', () => {
  it('returns structured config and actionable validation errors', async () => {
    const root = await tempDir('fly-config-route-');
    const config = testConfig(root);
    const ledger = createLedger(new FileStore(path.join(root, '.state.json'), createEmptyLedger));
    const deps = { jobService: new JobService({ config, ledger }), configService: new ConfigService(config) };

    const get = await handleControlPlaneRequest({ method: 'GET', url: '/api/config' }, deps);
    const invalid = await handleControlPlaneRequest({ method: 'POST', url: '/api/config?driveRootFolder=bad' }, deps);
    const updated = await handleControlPlaneRequest({ method: 'POST', url: '/api/config?calendar.calendarId=jump-calendar&watcher.mountRoots=/Volumes,/tmp/media&uploadLog.driveFileName=uploads.csv&googleAuth.mode=oauth&googleAuth.profile=dropzone' }, deps);
    const afterUpdate = await handleControlPlaneRequest({ method: 'GET', url: '/api/config' }, deps);

    expect(get.status).toBe(200);
    expect((get.body as any).config.driveRootFolderId).toBe('rootFolderId12345');
    expect((get.body as any).config.googleAuth).toBeTruthy();
    expect((get.body as any).config.calendar.calendarId).toBe('primary');
    expect(invalid.status).toBe(400);
    expect((invalid.body as any).issues).toContain('driveRootFolder must be a Google Drive folder URL or folder ID');
    expect(updated.status).toBe(200);
    expect((afterUpdate.body as any).config.calendar.calendarId).toBe('jump-calendar');
    expect((afterUpdate.body as any).config.watcher.mountRoots).toEqual(['/Volumes', '/tmp/media']);
    expect((afterUpdate.body as any).config.uploadLog.driveFileName).toBe('uploads.csv');
    expect((afterUpdate.body as any).config.googleAuth.mode).toBe('oauth');
    expect((afterUpdate.body as any).config.googleAuth.profile).toBe('dropzone');
  });

  it('creates first-run local directories when saving settings from the UI', async () => {
    const root = await tempDir('fly-config-first-run-');
    const config = {
      ...testConfig(root),
      configPath: path.join(root, 'Application Support', 'com.jairvis.fly-video-control-plane', 'config.json')
    };
    const importRoot = path.join(root, 'missing', 'imports');
    const statePath = path.join(importRoot, '.fly-video-state.json');
    const uploadLogPath = path.join(importRoot, 'logs', 'fly-video-upload-log.csv');
    const service = new ConfigService(config);

    const result = await service.update({
      localImportRoot: importRoot,
      statePath,
      uploadLog: { localPath: uploadLogPath }
    });

    expect(result.ok).toBe(true);
    await expect(access(importRoot)).resolves.toBeUndefined();
    await expect(access(path.dirname(uploadLogPath))).resolves.toBeUndefined();
    const saved = JSON.parse(await readFile(config.configPath, 'utf8'));
    expect(saved.localImportRoot).toBe(importRoot);
    expect(saved.statePath).toBe(statePath);
    expect(saved.uploadLog.localPath).toBe(uploadLogPath);
  });

  it('rebases default-derived state and upload-log paths when local import root changes', async () => {
    const root = await tempDir('fly-config-rebase-');
    const nextImportRoot = path.join(root, 'next-import-root');
    const importRoot = path.join(root, 'imports');
    const service = new ConfigService({
      ...testConfig(importRoot, path.join(importRoot, '.fly-video-state.json')),
      uploadLog: { localPath: path.join(importRoot, 'fly-video-upload-log.csv'), driveFileName: 'fly-video-upload-log.csv' }
    });

    const result = await service.update({ localImportRoot: nextImportRoot });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.localImportRoot).toBe(nextImportRoot);
    expect(result.config.statePath).toBe(path.join(nextImportRoot, '.fly-video-state.json'));
    expect(result.config.uploadLog.localPath).toBe(path.join(nextImportRoot, 'fly-video-upload-log.csv'));
  });

  it('preserves customized state and upload-log paths when local import root changes', async () => {
    const root = await tempDir('fly-config-preserve-');
    const importRoot = path.join(root, 'imports');
    const nextImportRoot = path.join(root, 'next-import-root');
    const config = {
      ...testConfig(importRoot, path.join(root, 'custom', 'state.json')),
      uploadLog: { localPath: path.join(root, 'custom', 'uploads.csv'), driveFileName: 'fly-video-upload-log.csv' }
    };
    const service = new ConfigService(config);

    const result = await service.update({ localImportRoot: nextImportRoot });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.statePath).toBe(path.join(root, 'custom', 'state.json'));
    expect(result.config.uploadLog.localPath).toBe(path.join(root, 'custom', 'uploads.csv'));
  });
});
