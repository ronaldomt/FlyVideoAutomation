import { copyFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { AppConfig } from '../config/config.js';
import type { Logger } from '../logging/logger.js';
import { noopLogger } from '../logging/logger.js';
import type { FrameExtractor } from '../media/frame-extractor.js';
import { fingerprintKey, newJobId, type ImportedVideoRecord, type JobCustomerContext, type JobRecord } from './jobs.js';
import type { Ledger } from './ledger.js';
import { localJobFolder, localPhotosFolder, localVideosFolder, safeLocalFileName } from './paths.js';
import type { MediaSource } from './source.js';

export interface DriveWorkflow {
  uploadAndShare(job: JobRecord, config: AppConfig): Promise<{ dateFolderId: string; jobFolderId: string; publicLink?: string; logSyncFailure?: string }>;
}

export interface ProcessSourceOptions {
  customer?: JobCustomerContext;
  localJobPath?: string;
  queueUpload?: boolean;
  deleteSourceFiles?: boolean;
}

export interface ProcessorDeps {
  config: AppConfig;
  ledger: Ledger;
  extractor?: FrameExtractor;
  drive?: DriveWorkflow;
  logger?: Logger;
  now?: () => Date;
}

export class Processor {
  private readonly logger: Logger;
  private readonly now: () => Date;

  constructor(private readonly deps: ProcessorDeps) {
    this.logger = deps.logger ?? noopLogger;
    this.now = deps.now ?? (() => new Date());
  }

  async processSource(source: MediaSource, options: ProcessSourceOptions = {}): Promise<JobRecord | null> {
    const newVideos = await this.deps.ledger.filterNewVideos(source.videos);
    if (newVideos.length === 0) {
      this.logger.info('No new videos found; nothing to process', { source: source.label });
      return null;
    }

    const createdAt = this.now().toISOString();
    const job: JobRecord = {
      id: newJobId(this.now()),
      sourceId: source.id,
      sourceRoot: source.rootPath,
      localJobPath: options.localJobPath ?? localJobFolder(this.deps.config.localImportRoot, newJobId(this.now()).replace(/^job-/, 'job-')),
      localPhotosPath: undefined,
      localVideosPath: undefined,
      status: 'detected',
      createdAt,
      updatedAt: createdAt,
      videos: [],
      customer: options.customer,
      sourceDeletion: options.deleteSourceFiles
        ? { requested: true, status: 'blocked_verification_failed', reason: 'Pending local verification before deleting source files.' }
        : { requested: false, status: 'not_requested' }
    };
    if (!options.localJobPath) job.localJobPath = localJobFolder(this.deps.config.localImportRoot, job.id);
    job.localPhotosPath = options.customer ? localPhotosFolder(job.localJobPath) : job.localJobPath;
    job.localVideosPath = options.customer ? localVideosFolder(job.localJobPath) : job.localJobPath;
    await this.deps.ledger.createJob(job);

    let currentStage: 'copying' | 'extracting_frames' | 'uploading' | 'sharing' = 'copying';
    try {
      currentStage = 'copying';
      await this.deps.ledger.setStatus(job.id, 'copying');
      await mkdir(job.localJobPath, { recursive: true });
      await mkdir(job.localPhotosPath ?? job.localJobPath, { recursive: true });
      await mkdir(job.localVideosPath ?? job.localJobPath, { recursive: true });
      const existingNames = new Set<string>();
      const copiedVideos: ImportedVideoRecord[] = [];
      for (const video of newVideos) {
        const dest = path.join(job.localVideosPath ?? job.localJobPath, safeLocalFileName(video.relativePath, existingNames));
        await copyFile(video.path, dest);
        const copiedStats = await stat(dest);
        const record: ImportedVideoRecord = {
          fingerprint: video.fingerprint,
          sourcePath: video.path,
          localPath: dest,
          copiedAt: new Date().toISOString()
        };
        if (copiedStats.size !== video.size) throw new Error(`Copied file size mismatch for ${video.relativePath}`);
        copiedVideos.push(record);
      }
      for (const record of copiedVideos) {
        await this.deps.ledger.recordImportedVideo(job.id, record);
      }
      let current = await this.deps.ledger.setStatus(job.id, 'copied');

      if (this.deps.extractor) {
        this.logger.info('Extracting JPG frames', { jobId: job.id });
        currentStage = 'extracting_frames';
        await this.deps.ledger.setStatus(job.id, 'extracting_frames');
        await this.deps.extractor.extractJob({
          ffmpegPath: this.deps.config.ffmpegPath,
          jobFolder: job.localJobPath,
          outputDir: current.localPhotosPath ?? current.localJobPath,
          videos: current.videos.map((video) => video.localPath)
        });
        current = await this.deps.ledger.setStatus(job.id, 'frames_extracted');
      }

      if (this.deps.drive) {
        if (options.queueUpload) {
          current = await this.deps.ledger.setStatus(job.id, 'local_ready');
          return current;
        }
        this.logger.info('Uploading and sharing job folder', { jobId: job.id });
        currentStage = 'uploading';
        await this.deps.ledger.setStatus(job.id, 'uploading');
        const upload = await this.deps.drive.uploadAndShare(current, this.deps.config);
        current = await this.deps.ledger.updateJob(job.id, {
          status: 'complete',
          driveDateFolderId: upload.dateFolderId,
          driveJobFolderId: upload.jobFolderId,
          publicLink: upload.publicLink,
          logSyncFailure: upload.logSyncFailure
        });
      }

      const finalJob = await this.deps.ledger.getJob(job.id);
      this.logger.info('Job processing step complete', { jobId: job.id, status: finalJob?.status });
      return finalJob ?? current;
    } catch (error) {
      this.logger.error('Job failed and needs review', { jobId: job.id, error: error instanceof Error ? error.message : String(error) });
      return this.deps.ledger.markFailed(job.id, currentStage, error);
    }
  }

  async retryJob(job: JobRecord): Promise<JobRecord> {
    let currentStage: 'extracting_frames' | 'uploading' | 'pending_retry' = 'pending_retry';
    try {
      let current = job;
      const failedDuringUploadOrShare = job.failure?.stage === 'uploading' || job.failure?.stage === 'sharing';
      const needsExtraction = job.status === 'copied' || job.failure?.stage === 'extracting_frames' || (job.status === 'pending_retry' && job.videos.length > 0 && !failedDuringUploadOrShare);
      if (this.deps.extractor && needsExtraction) {
        currentStage = 'extracting_frames';
        await this.deps.ledger.setStatus(job.id, 'extracting_frames');
        await this.deps.extractor.extractJob({ ffmpegPath: this.deps.config.ffmpegPath, jobFolder: job.localJobPath, outputDir: job.localPhotosPath ?? job.localJobPath, videos: job.videos.map((video) => video.localPath) });
        current = await this.deps.ledger.setStatus(job.id, 'frames_extracted');
      }
      if (this.deps.drive) {
        currentStage = 'uploading';
        await this.deps.ledger.setStatus(job.id, 'uploading');
        const upload = await this.deps.drive.uploadAndShare(current, this.deps.config);
        return this.deps.ledger.updateJob(job.id, { status: 'complete', driveDateFolderId: upload.dateFolderId, driveJobFolderId: upload.jobFolderId, publicLink: upload.publicLink, logSyncFailure: upload.logSyncFailure });
      }
      return current;
    } catch (error) {
      return this.deps.ledger.markFailed(job.id, currentStage, error);
    }
  }
}
