import { parseDriveFolderId } from '../config/config.js';
import { DRIVE_FOLDER_MIME, escapeDriveQueryLiteral, type DriveClient } from './drive-client.js';

export function tandemFolderName(date = new Date(), timezone = 'UTC'): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const year = parts.find((part) => part.type === 'year')?.value;
  return `TANDEM ${day}/${month}/${year}`;
}

export class DriveFolderService {
  constructor(private readonly client: DriveClient) {}

  async findOrCreateDateFolder(rootFolder: string, timezone: string, date = new Date()): Promise<string> {
    const rootId = parseDriveFolderId(rootFolder);
    if (!rootId) throw new Error('Invalid Drive root folder URL or ID');
    const name = tandemFolderName(date, timezone);
    const escaped = escapeDriveQueryLiteral(name);
    const files = await this.client.listFiles(`'${rootId}' in parents and name = '${escaped}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false`, 'files(id,name,mimeType)');
    if (files[0]?.id) return files[0].id;
    const created = await this.client.createFolder(name, rootId);
    if (!created.id) throw new Error(`Drive did not return an id for ${name}`);
    return created.id;
  }
}
