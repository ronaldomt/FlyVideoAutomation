import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FrameExtractionError, FrameExtractor, buildFrameOutputPattern } from '../../src/media/frame-extractor.js';
import { tempDir, writeVideo } from '../test-utils.js';

describe('FrameExtractor', () => {
  it('requests one-frame-per-second JPG extraction in the job folder', async () => {
    const job = await tempDir();
    const video = path.join(job, 'GX010001.mp4');
    await writeVideo(video);
    const calls: any[] = [];
    const extractor = new FrameExtractor(async (command, args) => { calls.push({ command, args }); return { code: 0, stdout: '', stderr: '' }; });
    await extractor.extractJob({ ffmpegPath: 'ffmpeg', jobFolder: job, videos: [video] });
    expect(calls[0].args).toContain('fps=1');
    expect(calls[0].args.at(-1)).toMatch(/001_GX010001_frame_%06d\.jpg$/);
  });

  it('can write JPG frames to an explicit photo output folder', async () => {
    const job = await tempDir();
    const photos = path.join(job, 'FOTOS');
    const video = path.join(job, 'VIDEOS', 'GX010001.mp4');
    await writeVideo(video);
    const calls: any[] = [];
    await new FrameExtractor(async (command, args) => { calls.push({ command, args }); return { code: 0, stdout: '', stderr: '' }; }).extractJob({ ffmpegPath: 'ffmpeg', jobFolder: job, outputDir: photos, videos: [video] });
    expect(calls[0].args.at(-1)).toContain(`${path.sep}FOTOS${path.sep}`);
  });

  it('uses collision-safe patterns for videos sharing a base name', async () => {
    const job = await tempDir();
    expect(buildFrameOutputPattern(job, path.join(job, 'a', 'GX.MP4'), 0)).not.toBe(buildFrameOutputPattern(job, path.join(job, 'b', 'GX.MP4'), 1));
  });

  it('rejects extraction from outside the local job folder', async () => {
    const job = await tempDir();
    const outside = path.join(await tempDir(), 'GX.MP4');
    await writeVideo(outside);
    await expect(new FrameExtractor(async () => ({ code: 0, stdout: '', stderr: '' })).extractJob({ ffmpegPath: 'ffmpeg', jobFolder: job, videos: [outside] })).rejects.toBeInstanceOf(FrameExtractionError);
  });

  it('maps ffmpeg failure to structured extraction error', async () => {
    const job = await tempDir();
    const video = path.join(job, 'GX.MP4');
    await writeVideo(video);
    await expect(new FrameExtractor(async () => ({ code: 1, stdout: '', stderr: 'bad' })).extractJob({ ffmpegPath: 'ffmpeg', jobFolder: job, videos: [video] })).rejects.toBeInstanceOf(FrameExtractionError);
  });
});
