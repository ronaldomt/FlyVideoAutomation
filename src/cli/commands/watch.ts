import { FileStore } from '../../state/file-store.js';
import { createEmptyLedger, Ledger } from '../../core/ledger.js';
import { Processor } from '../../core/processor.js';
import { FrameExtractor } from '../../media/frame-extractor.js';
import { createGoogleDriveClient } from '../../drive/auth.js';
import { GoogleDriveWorkflow } from '../../drive/workflow.js';
import { loadConfig, type AppConfig } from '../../config/config.js';
import type { Logger } from '../../logging/logger.js';
import { MacSourceDetector } from '../../platform/mac/source-detector.js';
import { WatchCoordinator } from '../../platform/watcher.js';
import { createMacMountWatcher } from '../../platform/mac/watcher.js';
import { MacNotifier } from '../../platform/mac/notifications.js';
import { readOption } from './process.js';

export async function watchCommand(args: string[], deps: { config?: AppConfig; logger: Logger; once?: boolean; coordinator?: WatchCoordinator; load?: (path?: string) => Promise<AppConfig> }): Promise<number> {
  const config = deps.config ?? await (deps.load ?? loadConfig)(readOption(args, '--config'));
  if (deps.coordinator) {
    await deps.coordinator.scanNow();
    return 0;
  }
  const ledger = new Ledger(new FileStore(config.statePath, createEmptyLedger));
  const processor = new Processor({ config, ledger, extractor: new FrameExtractor(), drive: new GoogleDriveWorkflow(await createGoogleDriveClient(config)), logger: deps.logger });
  const coordinator = new WatchCoordinator({ detector: new MacSourceDetector({ mountRoots: config.watcher.mountRoots, logger: deps.logger }), processor, debounceMs: config.watcher.debounceMs, logger: deps.logger, notifier: new MacNotifier() });
  if (deps.once || args.includes('--once')) {
    await coordinator.scanNow();
    return 0;
  }
  createMacMountWatcher(config.watcher.mountRoots, coordinator, config.watcher.stabilityMs, config.watcher.pollIntervalMs, deps.logger);
  deps.logger.info('Watcher running. Press Ctrl+C to stop.', { mountRoots: config.watcher.mountRoots });
  return new Promise(() => undefined);
}
