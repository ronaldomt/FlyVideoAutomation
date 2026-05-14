import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AppConfig } from '../src/config/config.js';

export async function tempDir(prefix = 'fly-video-'): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

export async function writeVideo(filePath: string, content = 'video'): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content);
}

export function testConfig(importRoot: string, statePath = path.join(importRoot, '.state.json')): AppConfig {
  return {
    localImportRoot: importRoot,
    driveRootFolder: 'rootFolderId12345',
    driveRootFolderId: 'rootFolderId12345',
    timezone: 'UTC',
    googleAuth: { mode: 'service_account', profile: 'test' },
    ffmpegPath: 'ffmpeg',
    statePath,
    watcher: { mountRoots: [importRoot], debounceMs: 1, stabilityMs: 1, pollIntervalMs: 1 },
    calendar: { calendarId: 'primary' },
    uploadLog: { localPath: path.join(importRoot, 'fly-video-upload-log.csv'), driveFileName: 'fly-video-upload-log.csv' }
  };
}
