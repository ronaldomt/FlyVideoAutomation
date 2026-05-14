import type { AppConfig } from '../config/config.js';
import type { JobRecord } from '../core/jobs.js';
import type { DriveWorkflow } from '../core/processor.js';
import { createReadStream } from 'node:fs';
import { parseDriveFolderId } from '../config/config.js';
import { UploadLog } from '../logging/upload-log.js';
import { escapeDriveQueryLiteral, type DriveClient } from './drive-client.js';
import { DriveFolderService } from './folder-service.js';
import { DriveSharingService } from './sharing.js';
import { DriveUploader } from './uploader.js';

export class GoogleDriveWorkflow implements DriveWorkflow {
  constructor(private readonly client: DriveClient, private readonly now: () => Date = () => new Date()) {}

  async uploadAndShare(job: JobRecord, config: AppConfig): Promise<{ dateFolderId: string; jobFolderId: string; publicLink?: string; logSyncFailure?: string }> {
    const folderService = new DriveFolderService(this.client);
    const uploader = new DriveUploader(this.client);
    const sharing = new DriveSharingService(this.client);
    const log = new UploadLog(config.uploadLog.localPath);
    const customerName = job.customer?.customerName ?? job.id;
    let logSyncFailure: string | undefined;
    await log.upsert({ jobId: job.id, uploadDate: new Date().toISOString(), customerName, driveFolderLink: '', status: 'not uploaded' });
    logSyncFailure = await this.safeSyncUploadLog(config) ?? logSyncFailure;
    try {
      if (job.customer) {
        const hierarchy = await folderService.resolveCustomerHierarchy(config.driveRootFolder, config.timezone, job.customer.customerFolderName, new Date(job.customer.operatingDate));
        await uploader.uploadCustomerMedia(job.localPhotosPath ?? job.localJobPath, job.localVideosPath ?? job.localJobPath, hierarchy.photosFolderId, hierarchy.videosFolderId);
        const { publicLink } = await sharing.sharePublicAndVerify(hierarchy.customerFolderId);
        await log.upsert({ jobId: job.id, uploadDate: new Date().toISOString(), customerName, driveFolderLink: publicLink ?? '', status: 'uploaded' });
        logSyncFailure = await this.safeSyncUploadLog(config) ?? logSyncFailure;
        return { dateFolderId: hierarchy.dateFolderId, jobFolderId: hierarchy.customerFolderId, publicLink, logSyncFailure };
      }
      const dateFolderId = await folderService.findOrCreateDateFolder(config.driveRootFolder, config.timezone, this.now());
      const { jobFolderId } = await uploader.uploadJobFolder(job.localJobPath, dateFolderId);
      const { publicLink } = await sharing.sharePublicAndVerify(jobFolderId);
      await log.upsert({ jobId: job.id, uploadDate: new Date().toISOString(), customerName, driveFolderLink: publicLink ?? '', status: 'uploaded' });
      logSyncFailure = await this.safeSyncUploadLog(config) ?? logSyncFailure;
      return { dateFolderId, jobFolderId, publicLink, logSyncFailure };
    } catch (error) {
      await log.upsert({ jobId: job.id, uploadDate: new Date().toISOString(), customerName, driveFolderLink: '', status: 'failed', message: error instanceof Error ? error.message : String(error) });
      await this.safeSyncUploadLog(config);
      throw error;
    }
  }

  private async safeSyncUploadLog(config: AppConfig): Promise<string | undefined> {
    try {
      await this.syncUploadLog(config);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }

  private async syncUploadLog(config: AppConfig): Promise<void> {
    const rootId = parseDriveFolderId(config.driveRootFolder);
    if (!rootId) throw new Error('Invalid Drive root folder URL or ID');
    const name = config.uploadLog.driveFileName;
    const matches = await this.client.listFiles(`'${rootId}' in parents and name = '${escapeDriveQueryLiteral(name)}' and trashed = false`, 'files(id,name,mimeType)');
    if (matches.length > 1) throw new Error(`Ambiguous Drive upload log file "${name}"`);
    if (matches[0]?.id) {
      await this.client.updateFile(matches[0].id, createReadStream(config.uploadLog.localPath), 'text/csv');
    } else {
      await this.client.uploadFile(name, rootId, createReadStream(config.uploadLog.localPath), 'text/csv');
    }
  }
}
