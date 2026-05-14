import { describe, expect, it } from 'vitest';
import { DetectionService } from '../../src/control-plane/services/detection-service.js';
import type { SourceDetector } from '../../src/platform/source-detector.js';
import { detectionResult } from '../../src/core/source.js';

const card = { id: 'card', rootPath: '/Volumes/GOPRO', label: 'GOPRO', mediaFolders: [], videos: [], platform: 'macos' };

describe('DetectionService', () => {
  it('starts a managed watcher lifecycle and exposes source-detected state', async () => {
    let watcherStarts = 0;
    const detector: SourceDetector = { async detectSources() { return detectionResult([card], []); } };
    const service = new DetectionService({
      detector,
      platform: 'darwin',
      now: () => new Date('2026-05-12T00:00:00.000Z'),
      startWatcher: () => { watcherStarts += 1; return { close: async () => undefined }; }
    });

    expect((await service.state()).lifecycle.status).toBe('disabled');
    const enabled = await service.setEnabled(true);

    expect(watcherStarts).toBe(1);
    expect(enabled.settings.enabled).toBe(true);
    expect(enabled.lifecycle.status).toBe('source_detected');
    expect(enabled.sources.sources.map((source) => source.id)).toEqual(['card']);
  });

  it('does not create duplicate watcher handles when enabled twice', async () => {
    let watcherStarts = 0;
    const detector: SourceDetector = { async detectSources() { return detectionResult([], []); } };
    const service = new DetectionService({ detector, platform: 'darwin', startWatcher: () => { watcherStarts += 1; return { close: async () => undefined }; } });

    await service.setEnabled(true);
    await service.setEnabled(true);

    expect(watcherStarts).toBe(1);
    expect((await service.state()).lifecycle.status).toBe('watching');
  });

  it('stops and closes the watcher handle', async () => {
    let closed = 0;
    const detector: SourceDetector = { async detectSources() { return detectionResult([], []); } };
    const service = new DetectionService({ detector, platform: 'darwin', startWatcher: () => ({ close: async () => { closed += 1; } }) });

    await service.setEnabled(true);
    const disabled = await service.setEnabled(false);

    expect(closed).toBe(1);
    expect(disabled.settings.enabled).toBe(false);
    expect(disabled.lifecycle.status).toBe('disabled');
    expect(disabled.sources.sources).toEqual([]);
  });

  it('returns explicit unsupported lifecycle instead of pretending Windows is watching', async () => {
    const service = new DetectionService({ platform: 'windows' });
    const result = await service.setEnabled(true);

    expect(result.settings.enabled).toBe(false);
    expect(result.lifecycle.status).toBe('unsupported');
    expect(result.capability).toEqual({ supported: false, platform: 'windows', reason: 'Windows source detection is not implemented yet' });
  });

  it('reports watcher startup failures as recoverable detection errors', async () => {
    const detector: SourceDetector = { async detectSources() { return detectionResult([], []); } };
    const service = new DetectionService({ detector, platform: 'darwin', startWatcher: () => { throw new Error('watcher exploded'); } });

    const result = await service.setEnabled(true);

    expect(result.settings.enabled).toBe(false);
    expect(result.lifecycle.status).toBe('error');
    expect(result.lifecycle.lastError).toBe('watcher exploded');
  });
});
