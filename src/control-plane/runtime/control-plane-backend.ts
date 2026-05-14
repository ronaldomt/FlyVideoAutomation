import { FileStore } from '../../state/file-store.js';
import { createEmptyLedger, Ledger } from '../../core/ledger.js';
import type { DriveWorkflow } from '../../core/processor.js';
import { ConfigError, defaultOAuthTokenPath, loadConfig, type AppConfig } from '../../config/config.js';
import { ConsoleLogger, type Logger } from '../../logging/logger.js';
import { MacSourceDetector } from '../../platform/mac/source-detector.js';
import { createMacMountWatcher } from '../../platform/mac/watcher.js';
import { WindowsSourceDetectorPlaceholder } from '../../platform/windows/source-detector.placeholder.js';
import type { SourceDetector } from '../../platform/source-detector.js';
import { createControlPlaneServer, type ControlPlaneServer } from '../api/server.js';
import { UploadQueue } from '../queue/upload-queue.js';
import { BackgroundUploadWorker } from '../queue/background-upload-worker.js';
import { AuthService } from '../services/auth-service.js';
import { ConfigService } from '../services/config-service.js';
import { DetectionService } from '../services/detection-service.js';
import { JobService } from '../services/job-service.js';
import { OperatorLoopService } from '../services/operator-loop-service.js';
import { WipeService } from '../services/wipe-service.js';
import { BackendSupervisor } from './backend-supervisor.js';
import { CONTROL_PLANE_HEALTH_URL, CONTROL_PLANE_HOST, CONTROL_PLANE_PORT, CONTROL_PLANE_ORIGIN } from './control-plane-contract.js';
import { Processor } from '../../core/processor.js';
import { FrameExtractor } from '../../media/frame-extractor.js';
import { GoogleCalendarClient, type CalendarClient } from '../../calendar/calendar-client.js';
import { CustomerService } from '../services/customer-service.js';
import { createGoogleDriveClient } from '../../drive/auth.js';
import { GoogleDriveWorkflow } from '../../drive/workflow.js';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface ControlPlaneBackendOptions {
  configPath?: string;
  config?: AppConfig;
  host?: string;
  port?: number;
  logger?: Logger;
  detector?: SourceDetector;
  calendar?: CalendarClient;
  drive?: DriveWorkflow;
}

export interface ControlPlaneBackendRuntime {
  config: AppConfig;
  server: ControlPlaneServer;
  url: string;
  port: number;
  stop(): Promise<void>;
}

export async function createControlPlaneApiDeps(options: ControlPlaneBackendOptions = {}) {
  const logger = options.logger ?? new ConsoleLogger();
  const config = options.config ?? await loadControlPlaneConfig(options.configPath);
  const ledger = new Ledger(new FileStore(config.statePath, createEmptyLedger));
  const jobService = new JobService({ config, ledger });
  const configService = new ConfigService(config);
  const authService = new AuthService(config);
  const customerService = new CustomerService({ config, calendar: options.calendar ?? new GoogleCalendarClient(config) });
  const detectionService = new DetectionService({
    detector: options.detector ?? defaultDetector(config, logger),
    platform: process.platform,
    startWatcher: process.platform === 'win32' ? undefined : (triggerScan) => createMacMountWatcher(
      config.watcher.mountRoots,
      { triggerScan },
      config.watcher.stabilityMs,
      config.watcher.pollIntervalMs,
      logger
    )
  });
  const drive: DriveWorkflow = options.drive ?? lazyGoogleDriveWorkflow(config);
  const uploadQueue = new UploadQueue({ ledger, config, drive, logger });
  const uploadWorker = new BackgroundUploadWorker(uploadQueue, logger);
  const processor = new Processor({ config, ledger, extractor: new FrameExtractor(), drive, logger });
  const operatorLoopService = new OperatorLoopService({ processor, uploadQueue, updateJob: (jobId, patch) => ledger.updateJob(jobId, patch) });
  const wipeService = new WipeService();
  const runtimeSupervisor = new BackendSupervisor({ command: process.execPath, args: [process.argv[1] ?? 'dist/src/control-plane/runtime/control-plane-backend.js'], healthUrl: CONTROL_PLANE_HEALTH_URL, logger });
  return { config, deps: { jobService, configService, authService, detectionService, uploadQueue, uploadWorker, runtimeSupervisor, operatorLoopService, wipeService, customerService } };
}

export async function createControlPlaneBackend(options: ControlPlaneBackendOptions = {}): Promise<ControlPlaneBackendRuntime> {
  const composed = await createControlPlaneApiDeps(options);
  const server = createControlPlaneServer(composed.deps, options.host ?? CONTROL_PLANE_HOST);
  const started = await server.start(options.port ?? CONTROL_PLANE_PORT);
  return { config: composed.config, server, url: started.url, port: started.port, stop: async () => { await composed.deps.detectionService.dispose(); await server.stop(); } };
}

export async function startControlPlaneBackend(options: ControlPlaneBackendOptions = {}): Promise<ControlPlaneBackendRuntime> {
  const runtime = await createControlPlaneBackend(options);
  (options.logger ?? new ConsoleLogger()).info('Control-plane backend running', { url: runtime.url, origin: CONTROL_PLANE_ORIGIN });
  return runtime;
}

function defaultDetector(config: AppConfig, logger: Logger): SourceDetector {
  if (process.platform === 'win32') return new WindowsSourceDetectorPlaceholder();
  return new MacSourceDetector({ mountRoots: config.watcher.mountRoots, logger });
}

function lazyGoogleDriveWorkflow(config: AppConfig): DriveWorkflow {
  return {
    async uploadAndShare(job, uploadConfig) {
      const client = await createGoogleDriveClient(config);
      return new GoogleDriveWorkflow(client).uploadAndShare(job, uploadConfig);
    }
  };
}

export async function loadControlPlaneConfig(configPath = process.env.FLY_VIDEO_AUTOMATION_CONFIG || 'config.json'): Promise<AppConfig> {
  try {
    return await loadConfig(configPath);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    return bootstrapControlPlaneConfig(configPath, error);
  }
}

function bootstrapControlPlaneConfig(configPath: string, error: ConfigError): AppConfig {
  const localImportRoot = path.join(os.homedir(), 'FlyVideoImports');
  return {
    configPath,
    localImportRoot,
    driveRootFolder: '',
    driveRootFolderId: '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    googleAuth: {
      mode: 'oauth',
      profile: 'fly-video-automation',
      clientCredentialsPath: undefined,
      tokenPath: defaultOAuthTokenPath('fly-video-automation')
    },
    ffmpegPath: 'ffmpeg',
    statePath: path.join(localImportRoot, '.fly-video-state.json'),
    watcher: { mountRoots: ['/Volumes'], debounceMs: 1500, stabilityMs: 2000, pollIntervalMs: 250 },
    calendar: { calendarId: 'primary' },
    uploadLog: {
      localPath: path.join(localImportRoot, 'fly-video-upload-log.csv'),
      driveFileName: 'fly-video-upload-log.csv'
    },
    bootstrapIssue: error.message
  } as AppConfig & { bootstrapIssue: string };
}

if (isDirectEntrypoint()) {
  startControlPlaneBackend({ configPath: readOption(process.argv.slice(2), '--config') }).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

function isDirectEntrypoint(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(path.resolve(process.argv[1]));
  } catch {
    return fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
  }
}

function readOption(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}
