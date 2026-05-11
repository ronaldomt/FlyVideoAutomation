import path from 'node:path';
import type { Stats } from 'node:fs';
import type { SourceVideoFingerprint } from './jobs.js';

export const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.m4v', '.avi', '.mts', '.m2ts']);

export interface SourceVideo {
  path: string;
  relativePath: string;
  size: number;
  mtimeMs: number;
  fingerprint: SourceVideoFingerprint;
}

export interface MediaSource {
  id: string;
  rootPath: string;
  label: string;
  mediaFolders: string[];
  videos: SourceVideo[];
  platform?: string;
}

export type SourceDetectionResult =
  | { kind: 'none'; sources: []; issues: string[] }
  | { kind: 'one'; sources: [MediaSource]; issues: string[] }
  | { kind: 'multiple'; sources: MediaSource[]; issues: string[] };

export function isSupportedVideo(filePath: string): boolean {
  if (path.basename(filePath).startsWith('._')) return false;
  return VIDEO_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

export function createSourceId(rootPath: string, label = path.basename(rootPath)): string {
  return `${label}:${path.resolve(rootPath)}`;
}

export function createSourceVideo(rootPath: string, filePath: string, stats: Pick<Stats, 'size' | 'mtimeMs'>, sourceId = createSourceId(rootPath)): SourceVideo {
  const relativePath = path.relative(rootPath, filePath).split(path.sep).join('/');
  return {
    path: filePath,
    relativePath,
    size: stats.size,
    mtimeMs: stats.mtimeMs,
    fingerprint: { sourceId, relativePath, size: stats.size, mtimeMs: stats.mtimeMs }
  };
}

export function detectionResult(sources: MediaSource[], issues: string[] = []): SourceDetectionResult {
  if (sources.length === 0) return { kind: 'none', sources: [], issues };
  if (sources.length === 1) return { kind: 'one', sources: [sources[0]], issues };
  return { kind: 'multiple', sources, issues };
}
