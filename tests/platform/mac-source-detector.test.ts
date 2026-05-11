import { chmod, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MacSourceDetector } from '../../src/platform/mac/source-detector.js';
import { tempDir, writeVideo } from '../test-utils.js';

describe('MacSourceDetector', () => {
  it('detects one fake mounted volume with DCIM videos', async () => {
    const mounts = await tempDir();
    await writeVideo(path.join(mounts, 'CARD1', 'DCIM', '100GOPRO', 'GX010001.MP4'));
    const result = await new MacSourceDetector({ mountRoots: [mounts] }).detectSources();
    expect(result.kind).toBe('one');
    expect(result.kind).toBe('one');
    if (result.kind === 'one') expect(result.sources[0].videos).toHaveLength(1);
  });

  it('ignores volumes without camera-style media', async () => {
    const mounts = await tempDir();
    await mkdir(path.join(mounts, 'USB', 'Documents'), { recursive: true });
    const result = await new MacSourceDetector({ mountRoots: [mounts] }).detectSources();
    expect(result.kind).toBe('none');
  });

  it('returns multiple-source pause outcome for two valid sources', async () => {
    const mounts = await tempDir();
    await writeVideo(path.join(mounts, 'CARD1', 'DCIM', '100GOPRO', 'A.MP4'));
    await writeVideo(path.join(mounts, 'CARD2', 'DCIM', '100GOPRO', 'B.MP4'));
    const result = await new MacSourceDetector({ mountRoots: [mounts] }).detectSources();
    expect(result.kind).toBe('multiple');
    expect(result.sources).toHaveLength(2);
  });
});
