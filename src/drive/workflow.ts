import type { AppConfig } from '../config/config.js';
import type { JobRecord } from '../core/jobs.js';
import type { DriveWorkflow } from '../core/processor.js';
import type { DriveClient } from './drive-client.js';
import { DriveFolderService } from './folder-service.js';
import { DriveSharingService } from './sharing.js';
import { DriveUploader } from './uploader.js';

export class GoogleDriveWorkflow implements DriveWorkflow {
  constructor(private readonly client: DriveClient, private readonly now: () => Date = () => new Date()) {}

  async uploadAndShare(job: JobRecord, config: AppConfig): Promise<{ dateFolderId: string; jobFolderId: string; publicLink?: string }> {
    const folderService = new DriveFolderService(this.client);
    const uploader = new DriveUploader(this.client);
    const sharing = new DriveSharingService(this.client);
    const dateFolderId = await folderService.findOrCreateDateFolder(config.driveRootFolder, config.timezone, this.now());
    const { jobFolderId } = await uploader.uploadJobFolder(job.localJobPath, dateFolderId);
    const { publicLink } = await sharing.sharePublicAndVerify(jobFolderId);
    return { dateFolderId, jobFolderId, publicLink };
  }
}
