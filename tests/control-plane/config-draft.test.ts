import { describe, expect, it } from 'vitest';
import type { ControlPlaneConfig } from '../../apps/control-plane-web/src/lib/api-client.js';
import { applyLocalImportRootChange, cloneConfig, defaultStatePath, defaultUploadLogPath, isConfigDirty, syncConfigDraft } from '../../apps/control-plane-web/src/lib/config-draft.js';

function sampleConfig(root = '/tmp/fly'): ControlPlaneConfig {
  return {
    localImportRoot: root,
    driveRootFolder: 'rootFolderId12345',
    driveRootFolderId: 'rootFolderId12345',
    timezone: 'UTC',
    googleAuthMode: 'oauth',
    googleAuth: { mode: 'oauth', profile: 'dropzone', clientCredentialsPath: '/tmp/client.json', tokenPath: '/tmp/token.json' },
    ffmpegPath: 'ffmpeg',
    statePath: defaultStatePath(root),
    watcher: { mountRoots: ['/Volumes'], debounceMs: 1500, stabilityMs: 2000, pollIntervalMs: 250 },
    calendar: { calendarId: 'primary' },
    uploadLog: { localPath: defaultUploadLogPath(root), driveFileName: 'fly-video-upload-log.csv' }
  };
}

describe('control-plane config draft helpers', () => {
  it('keeps clean drafts synced to backend snapshots but preserves dirty drafts', () => {
    const original = sampleConfig('/tmp/fly');
    const refreshed = sampleConfig('/tmp/fly-2');
    const cleanDraft = cloneConfig(original);
    const dirtyDraft = { ...cloneConfig(original), driveRootFolder: 'new-folder-id' };

    expect(syncConfigDraft(refreshed, cleanDraft, isConfigDirty(original, cleanDraft))).toEqual(refreshed);
    expect(syncConfigDraft(refreshed, dirtyDraft, isConfigDirty(original, dirtyDraft))).toEqual(dirtyDraft);
  });

  it('rebases default-derived state and upload-log paths when local import root changes', () => {
    const updated = applyLocalImportRootChange(sampleConfig('/tmp/fly'), '/tmp/fly-next');

    expect(updated.localImportRoot).toBe('/tmp/fly-next');
    expect(updated.statePath).toBe('/tmp/fly-next/.fly-video-state.json');
    expect(updated.uploadLog.localPath).toBe('/tmp/fly-next/fly-video-upload-log.csv');
  });

  it('preserves customized derived paths when local import root changes', () => {
    const config = sampleConfig('/tmp/fly');
    config.statePath = '/tmp/custom/state.json';
    config.uploadLog.localPath = '/tmp/custom/uploads.csv';

    const updated = applyLocalImportRootChange(config, '/tmp/fly-next');

    expect(updated.statePath).toBe('/tmp/custom/state.json');
    expect(updated.uploadLog.localPath).toBe('/tmp/custom/uploads.csv');
  });
});
