import { describe, expect, it } from 'vitest';
import { WindowsSourceDetectorPlaceholder } from '../../../src/platform/windows/source-detector.placeholder.js';
import { DetectionService } from '../../../src/control-plane/services/detection-service.js';

describe('windows source detector capability', () => {
  it('surfaces truthful placeholder issues instead of silent no-op', async () => {
    const service = new DetectionService({ detector: new WindowsSourceDetectorPlaceholder(), platform: 'windows' });
    const state = await service.setEnabled(true);
    expect(state.capability.supported).toBe(true);
    expect(state.sources.issues[0]).toContain('Windows source detection is not implemented');
  });
});
