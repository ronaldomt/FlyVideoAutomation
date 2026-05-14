import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { defaultProcessRunner, type ProcessRunner } from './ffmpeg.js';

export interface ExtractFramesRequest {
  ffmpegPath: string;
  jobFolder: string;
  outputDir?: string;
  videos: string[];
}

export interface ExtractedVideoFrames {
  videoPath: string;
  outputPattern: string;
}

export class FrameExtractionError extends Error {
  constructor(message: string, readonly videoPath?: string) {
    super(message);
    this.name = 'FrameExtractionError';
  }
}

export class FrameExtractor {
  constructor(private readonly runner: ProcessRunner = defaultProcessRunner) {}

  async extractJob(request: ExtractFramesRequest): Promise<ExtractedVideoFrames[]> {
    const outputDir = request.outputDir ?? request.jobFolder;
    await mkdir(outputDir, { recursive: true });
    const outputs: ExtractedVideoFrames[] = [];
    for (let index = 0; index < request.videos.length; index += 1) {
      const videoPath = path.resolve(request.videos[index]);
      assertInside(request.jobFolder, videoPath);
      const base = safeBaseName(videoPath, index);
      const outputPattern = path.join(outputDir, `${base}_frame_%06d.jpg`);
      const args = ['-hide_banner', '-y', '-i', videoPath, '-vf', 'fps=1', '-q:v', '2', outputPattern];
      const result = await this.runner(request.ffmpegPath, args);
      if (result.code !== 0) {
        throw new FrameExtractionError(`FFmpeg failed for ${videoPath}: ${result.stderr || `exit ${result.code}`}`, videoPath);
      }
      outputs.push({ videoPath, outputPattern });
    }
    return outputs;
  }
}

export function buildFrameOutputPattern(jobFolder: string, videoPath: string, index: number): string {
  return path.join(jobFolder, `${safeBaseName(videoPath, index)}_frame_%06d.jpg`);
}

function safeBaseName(videoPath: string, index: number): string {
  const parsed = path.parse(videoPath);
  return `${String(index + 1).padStart(3, '0')}_${parsed.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}`;
}

function assertInside(jobFolder: string, candidatePath: string): void {
  const relative = path.relative(path.resolve(jobFolder), candidatePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new FrameExtractionError(`Refusing to extract from outside local job folder: ${candidatePath}`, candidatePath);
  }
}
