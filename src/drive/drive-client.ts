import type { Readable } from 'node:stream';

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

export interface DriveFile {
  id: string;
  name: string;
  mimeType?: string;
  webViewLink?: string;
  permissions?: Array<{ type?: string; role?: string; allowFileDiscovery?: boolean }>;
}

export interface DriveClient {
  listFiles(query: string, fields?: string): Promise<DriveFile[]>;
  createFolder(name: string, parentId: string): Promise<DriveFile>;
  uploadFile(name: string, parentId: string, body: Readable, mimeType?: string): Promise<DriveFile>;
  updateFile(fileId: string, body: Readable, mimeType?: string): Promise<DriveFile>;
  createAnyoneReaderPermission(fileId: string): Promise<void>;
  getFile(fileId: string, fields?: string): Promise<DriveFile>;
}

export function escapeDriveQueryLiteral(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
