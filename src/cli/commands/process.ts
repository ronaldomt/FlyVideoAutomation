import { FileStore } from '../../state/file-store.js';
import { createEmptyLedger, Ledger } from '../../core/ledger.js';
import { Processor } from '../../core/processor.js';
import { detectionResult, type MediaSource } from '../../core/source.js';
import { MacSourceDetector } from '../../platform/mac/source-detector.js';
import { inspectVolume } from '../../platform/mac/source-detector.js';
import { FrameExtractor } from '../../media/frame-extractor.js';
import { createGoogleDriveClient } from '../../drive/auth.js';
import { GoogleDriveWorkflow } from '../../drive/workflow.js';
import { loadConfig, type AppConfig } from '../../config/config.js';
import type { Logger } from '../../logging/logger.js';
import path from 'node:path';

export interface ProcessCommandDeps {
  config?: AppConfig;
  logger: Logger;
  processor?: Pick<Processor, 'processSource'>;
  detector?: { detectSources(): Promise<ReturnType<typeof detectionResult> | any> };
  load?: (path?: string) => Promise<AppConfig>;
}

export async function processCommand(args: string[], deps: ProcessCommandDeps): Promise<number> {
  const config = deps.config ?? await (deps.load ?? loadConfig)(readOption(args, '--config'));
  const processor = deps.processor ?? await buildProcessor(config, deps.logger);
  const sourcePath = readOption(args, '--source');
  const detector = deps.detector ?? (sourcePath ? { detectSources: async () => detectionResult([await sourceFromPath(sourcePath)]) } : new MacSourceDetector({ mountRoots: config.watcher.mountRoots, logger: deps.logger }));
  const result = await detector.detectSources();
  if (result.kind === 'none') {
    deps.logger.info('No valid GoPro or SD media sources detected');
    return 0;
  }
  if (result.kind === 'multiple') {
    deps.logger.warn('Multiple valid sources detected. Re-run with --source <path> to choose one.', { sources: result.sources.map((source: MediaSource) => source.rootPath) });
    return 2;
  }
  await processor.processSource(result.sources[0]);
  return 0;
}

export async function buildProcessor(config: AppConfig, logger: Logger): Promise<Processor> {
  const store = new FileStore(config.statePath, createEmptyLedger);
  const ledger = new Ledger(store);
  const driveClient = await createGoogleDriveClient(config);
  return new Processor({ config, ledger, extractor: new FrameExtractor(), drive: new GoogleDriveWorkflow(driveClient), logger });
}

export async function sourceFromPath(rootPath: string): Promise<MediaSource> {
  const source = await inspectVolume(rootPath, path.basename(rootPath));
  if (!source) throw new Error(`No valid GoPro or SD media source found at ${rootPath}`);
  return source;
}

export function readOption(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}
