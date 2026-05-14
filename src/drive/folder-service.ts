import { parseDriveFolderId } from '../config/config.js';
import { DRIVE_FOLDER_MIME, escapeDriveQueryLiteral, type DriveClient } from './drive-client.js';

export function tandemFolderName(date = new Date(), timezone = 'UTC'): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timezone, day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const year = parts.find((part) => part.type === 'year')?.value;
  return `TANDEM ${day}/${month}/${year}`;
}

const MONTH_NAMES = ['01-JAN', '02-FEV', '03-MAR', '04-ABR', '05-MAI', '06-JUN', '07-JUL', '08-AGO', '09-SET', '10-OUT', '11-NOV', '12-DEZ'];

export function driveYearFolderName(date = new Date(), timezone = 'UTC'): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, year: 'numeric' }).format(date);
}

export function driveMonthFolderName(date = new Date(), timezone = 'UTC'): string {
  const month = Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, month: '2-digit' }).format(date));
  return MONTH_NAMES[month - 1];
}

export interface CustomerDriveHierarchy {
  yearFolderId: string;
  monthFolderId: string;
  dateFolderId: string;
  customerFolderId: string;
  photosFolderId: string;
  videosFolderId: string;
}

export class DriveFolderService {
  constructor(private readonly client: DriveClient) {}

  async findOrCreateFolder(parentId: string, name: string): Promise<string> {
    const escaped = escapeDriveQueryLiteral(name);
    const files = await this.client.listFiles(`'${parentId}' in parents and name = '${escaped}' and mimeType = '${DRIVE_FOLDER_MIME}' and trashed = false`, 'files(id,name,mimeType)');
    if (files.length > 1) throw new Error(`Ambiguous Drive folder "${name}" under parent ${parentId}`);
    if (files[0]?.id) return files[0].id;
    const created = await this.client.createFolder(name, parentId);
    if (!created.id) throw new Error(`Drive did not return an id for ${name}`);
    return created.id;
  }

  async findOrCreateDateFolder(rootFolder: string, timezone: string, date = new Date()): Promise<string> {
    const rootId = parseDriveFolderId(rootFolder);
    if (!rootId) throw new Error('Invalid Drive root folder URL or ID');
    return this.findOrCreateFolder(rootId, tandemFolderName(date, timezone));
  }

  async resolveCustomerHierarchy(rootFolder: string, timezone: string, customerFolderName: string, date = new Date()): Promise<CustomerDriveHierarchy> {
    const rootId = parseDriveFolderId(rootFolder);
    if (!rootId) throw new Error('Invalid Drive root folder URL or ID');
    const yearFolderId = await this.findOrCreateFolder(rootId, driveYearFolderName(date, timezone));
    const monthFolderId = await this.findOrCreateFolder(yearFolderId, driveMonthFolderName(date, timezone));
    const dateFolderId = await this.findOrCreateFolder(monthFolderId, tandemFolderName(date, timezone));
    const customerFolderId = await this.findOrCreateFolder(dateFolderId, customerFolderName);
    const photosFolderId = await this.findOrCreateFolder(customerFolderId, 'FOTOS');
    const videosFolderId = await this.findOrCreateFolder(customerFolderId, 'VIDEOS');
    return { yearFolderId, monthFolderId, dateFolderId, customerFolderId, photosFolderId, videosFolderId };
  }
}
