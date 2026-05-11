import type { SourceDetector } from '../source-detector.js';
import { detectionResult, type SourceDetectionResult } from '../../core/source.js';

export class WindowsSourceDetectorPlaceholder implements SourceDetector {
  async detectSources(): Promise<SourceDetectionResult> {
    return detectionResult([], ['Windows source detection is not implemented in v1. Core processor remains platform-neutral.']);
  }
}
