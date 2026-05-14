import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { DRIVE_FOLDER_MIME, type DriveClient } from './drive-client.js';

export class DriveUploader {
  constructor(private readonly client: DriveClient) {}

  async uploadJobFolder(localJobPath: string, parentFolderId: string): Promise<{ jobFolderId: string; uploadedFileIds: string[] }> {
    const jobFolder = await this.client.createFolder(path.basename(localJobPath), parentFolderId);
    if (!jobFolder.id) throw new Error('Drive did not return a job folder id');
    const uploadedFileIds: string[] = [];
    await this.uploadDirectoryContents(localJobPath, jobFolder.id, uploadedFileIds);
    return { jobFolderId: jobFolder.id, uploadedFileIds };
  }

  async uploadDirectoryToFolder(localDir: string, driveFolderId: string): Promise<string[]> {
    const uploadedFileIds: string[] = [];
    await this.uploadDirectoryContents(localDir, driveFolderId, uploadedFileIds, false);
    return uploadedFileIds;
  }

  async uploadCustomerMedia(localPhotosPath: string, localVideosPath: string, photosFolderId: string, videosFolderId: string): Promise<string[]> {
    return [
      ...await this.uploadDirectoryToFolder(localPhotosPath, photosFolderId),
      ...await this.uploadDirectoryToFolder(localVideosPath, videosFolderId)
    ];
  }

  private async uploadDirectoryContents(localDir: string, driveParentId: string, uploadedFileIds: string[], createChildFolders = true): Promise<void> {
    const entries = await readdir(localDir, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const fullPath = path.join(localDir, entry.name);
      if (entry.isDirectory()) {
        if (!createChildFolders) continue;
        const folder = await this.client.createFolder(entry.name, driveParentId);
        if (!folder.id) throw new Error(`Drive did not return folder id for ${entry.name}`);
        await this.uploadDirectoryContents(fullPath, folder.id, uploadedFileIds);
      } else if (entry.isFile()) {
        const file = await this.client.uploadFile(entry.name, driveParentId, createReadStream(fullPath), mimeFromName(entry.name));
        if (file.id) uploadedFileIds.push(file.id);
      }
    }
  }
}

function mimeFromName(name: string): string {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.mov') return 'video/quicktime';
  return 'application/octet-stream';
}
