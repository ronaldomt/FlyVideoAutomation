import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { createSourceId, createSourceVideo, detectionResult, isSupportedVideo, type MediaSource, type SourceDetectionResult, type SourceVideo } from '../../core/source.js';
import type { SourceDetector } from '../source-detector.js';
import type { Logger } from '../../logging/logger.js';
import { noopLogger } from '../../logging/logger.js';

export interface MacSourceDetectorOptions {
  mountRoots: string[];
  logger?: Logger;
  maxDepth?: number;
}

export class MacSourceDetector implements SourceDetector {
  private readonly logger: Logger;

  constructor(private readonly options: MacSourceDetectorOptions) {
    this.logger = options.logger ?? noopLogger;
  }

  async detectSources(): Promise<SourceDetectionResult> {
    const sources: MediaSource[] = [];
    const issues: string[] = [];
    for (const mountRoot of this.options.mountRoots) {
      let volumeNames: string[];
      try {
        volumeNames = await readdir(mountRoot);
      } catch (error: any) {
        issues.push(`Cannot read mount root ${mountRoot}: ${error.message}`);
        continue;
      }
      for (const volumeName of volumeNames) {
        const rootPath = path.join(mountRoot, volumeName);
        try {
          const source = await inspectVolume(rootPath, volumeName, this.options.maxDepth ?? 5);
          if (source) sources.push(source);
        } catch (error: any) {
          const message = `Cannot inspect ${rootPath}: ${error.message}`;
          issues.push(message);
          this.logger.warn(message);
        }
      }
    }
    return detectionResult(sources, issues);
  }
}

export async function inspectVolume(rootPath: string, label = path.basename(rootPath), maxDepth = 5): Promise<MediaSource | null> {
  const sourceId = createSourceId(rootPath, label);
  const dcimPath = path.join(rootPath, 'DCIM');
  try {
    const dcimStats = await stat(dcimPath);
    if (!dcimStats.isDirectory()) return null;
  } catch {
    return null;
  }
  const videos = await collectVideos(dcimPath, rootPath, sourceId, maxDepth);
  if (videos.length === 0) return null;
  return {
    id: sourceId,
    rootPath,
    label,
    mediaFolders: [dcimPath],
    videos,
    platform: 'macos'
  };
}

async function collectVideos(currentPath: string, rootPath: string, sourceId: string, depth: number): Promise<SourceVideo[]> {
  if (depth < 0) return [];
  const entries = await readdir(currentPath, { withFileTypes: true });
  const videos: SourceVideo[] = [];
  for (const entry of entries) {
    const fullPath = path.join(currentPath, entry.name);
    if (entry.isDirectory()) {
      videos.push(...await collectVideos(fullPath, rootPath, sourceId, depth - 1));
    } else if (entry.isFile() && isSupportedVideo(fullPath)) {
      const stats = await stat(fullPath);
      videos.push(createSourceVideo(rootPath, fullPath, stats, sourceId));
    }
  }
  return videos.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}
