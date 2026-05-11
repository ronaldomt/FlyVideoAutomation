import type { SourceDetectionResult } from '../core/source.js';

export interface SourceDetector {
  detectSources(): Promise<SourceDetectionResult>;
}
