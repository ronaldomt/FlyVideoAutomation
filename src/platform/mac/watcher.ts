import chokidar, { type FSWatcher } from 'chokidar';
import { WatchCoordinator } from '../watcher.js';
import type { Logger } from '../../logging/logger.js';

export interface MacWatcherHandle {
  close(): Promise<void>;
}

export function createMacMountWatcher(paths: string[], coordinator: WatchCoordinator, stabilityMs: number, pollIntervalMs: number, logger?: Logger): MacWatcherHandle {
  const watcher: FSWatcher = chokidar.watch(paths, {
    ignoreInitial: false,
    depth: 0,
    ignorePermissionErrors: true,
    awaitWriteFinish: { stabilityThreshold: stabilityMs, pollInterval: pollIntervalMs }
  });
  watcher.on('addDir', () => coordinator.triggerScan());
  watcher.on('add', () => coordinator.triggerScan());
  watcher.on('change', () => coordinator.triggerScan());
  watcher.on('error', (error) => logger?.warn('Watcher ignored filesystem error', { message: error instanceof Error ? error.message : String(error) }));
  return { close: () => watcher.close().then(() => undefined) };
}
