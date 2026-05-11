import { describe, expect, it } from 'vitest';
import { createSourceVideo, detectionResult, isSupportedVideo } from '../../src/core/source.js';

describe('source model', () => {
  it('recognizes supported camera video extensions', () => {
    expect(isSupportedVideo('/x/DCIM/GX010001.MP4')).toBe(true);
    expect(isSupportedVideo('/x/DCIM/._GX010001.MP4')).toBe(false);
    expect(isSupportedVideo('/x/DCIM/photo.JPG')).toBe(false);
  });

  it('creates platform-neutral source video fingerprints', () => {
    const video = createSourceVideo('/Volumes/CARD', '/Volumes/CARD/DCIM/100/GX.MP4', { size: 42, mtimeMs: 12 } as any, 'card');
    expect(video.relativePath).toBe('DCIM/100/GX.MP4');
    expect(video.fingerprint).toMatchObject({ sourceId: 'card', relativePath: 'DCIM/100/GX.MP4', size: 42 });
  });

  it('models zero, one, and multiple source outcomes', () => {
    const source: any = { id: '1' };
    expect(detectionResult([]).kind).toBe('none');
    expect(detectionResult([source]).kind).toBe('one');
    expect(detectionResult([source, { id: '2' } as any]).kind).toBe('multiple');
  });
});
