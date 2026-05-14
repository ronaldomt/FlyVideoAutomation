import { describe, expect, it } from 'vitest';
import { DetectionService } from '../../src/control-plane/services/detection-service.js';
import { handleDetectionRoute } from '../../src/control-plane/api/routes/detection-routes.js';
import { detectionResult } from '../../src/core/source.js';

describe('detection routes', () => {
  it('toggles detection through the lifecycle service', async () => {
    let watcherStarts = 0;
    const service = new DetectionService({
      platform: 'darwin',
      detector: { detectSources: async () => detectionResult([], []) },
      startWatcher: () => { watcherStarts += 1; return { close: async () => undefined }; }
    });
    const result = await handleDetectionRoute('POST', service, true);

    expect(result.status).toBe(200);
    expect((result.body as any).detection.settings.enabled).toBe(true);
    expect((result.body as any).detection.lifecycle.status).toBe('watching');
    expect(watcherStarts).toBe(1);
  });

  it('returns explicit unsupported platform lifecycle', async () => {
    const service = new DetectionService({ platform: 'windows' });
    const result = await handleDetectionRoute('POST', service, true);

    expect(result.status).toBe(200);
    expect((result.body as any).detection.settings.enabled).toBe(false);
    expect((result.body as any).detection.lifecycle.status).toBe('unsupported');
    expect((result.body as any).detection.capability).toEqual({ supported: false, platform: 'windows', reason: 'Windows source detection is not implemented yet' });
  });
});
