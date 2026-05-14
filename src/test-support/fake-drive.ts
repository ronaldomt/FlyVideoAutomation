import { Readable } from 'node:stream';
import { DRIVE_FOLDER_MIME, type DriveClient, type DriveFile } from '../drive/drive-client.js';

export class FakeDriveClient implements DriveClient {
  files = new Map<string, DriveFile & { parents: string[]; content?: Buffer }>();
  createdFolders: string[] = [];
  uploadedFiles: string[] = [];
  verifySharing = true;
  failUploadAfter?: number;
  private counter = 0;

  constructor(rootId = 'root') {
    this.files.set(rootId, { id: rootId, name: 'root', mimeType: DRIVE_FOLDER_MIME, parents: [], permissions: [] });
  }

  async listFiles(query: string): Promise<DriveFile[]> {
    const parentMatch = query.match(/'([^']+)' in parents/);
    const nameMatch = query.match(/name = '((?:\\'|[^'])*)'/);
    const mimeMatch = query.match(/mimeType = '([^']+)'/);
    const parent = parentMatch?.[1];
    const name = nameMatch?.[1]?.replace(/\\'/g, "'");
    return [...this.files.values()].filter((file) => {
      return (!parent || file.parents.includes(parent)) && (!name || file.name === name) && (!mimeMatch?.[1] || file.mimeType === mimeMatch[1]);
    });
  }

  async createFolder(name: string, parentId: string): Promise<DriveFile> {
    const id = this.nextId('folder');
    const folder = { id, name, mimeType: DRIVE_FOLDER_MIME, parents: [parentId], permissions: [], webViewLink: `https://drive.test/${id}` };
    this.files.set(id, folder);
    this.createdFolders.push(name);
    return folder;
  }

  async uploadFile(name: string, parentId: string, body: Readable, mimeType?: string): Promise<DriveFile> {
    if (this.failUploadAfter !== undefined && this.uploadedFiles.length >= this.failUploadAfter) throw new Error('simulated upload failure');
    const id = this.nextId('file');
    const chunks: Buffer[] = [];
    for await (const chunk of body) chunks.push(Buffer.from(chunk));
    const file = { id, name, mimeType, parents: [parentId], content: Buffer.concat(chunks), permissions: [], webViewLink: `https://drive.test/${id}` };
    this.files.set(id, file);
    this.uploadedFiles.push(name);
    return file;
  }

  async updateFile(fileId: string, body: Readable, mimeType?: string): Promise<DriveFile> {
    const existing = this.files.get(fileId);
    if (!existing) throw new Error(`Unknown fake Drive file ${fileId}`);
    const chunks: Buffer[] = [];
    for await (const chunk of body) chunks.push(Buffer.from(chunk));
    const updated = { ...existing, mimeType: mimeType ?? existing.mimeType, content: Buffer.concat(chunks) };
    this.files.set(fileId, updated);
    this.uploadedFiles.push(existing.name);
    return updated;
  }

  async createAnyoneReaderPermission(fileId: string): Promise<void> {
    const file = this.files.get(fileId);
    if (!file) throw new Error(`Unknown fake Drive file ${fileId}`);
    if (this.verifySharing) file.permissions = [...(file.permissions ?? []), { type: 'anyone', role: 'reader' }];
  }

  async getFile(fileId: string): Promise<DriveFile> {
    const file = this.files.get(fileId);
    if (!file) throw new Error(`Unknown fake Drive file ${fileId}`);
    return file;
  }

  private nextId(prefix: string): string {
    this.counter += 1;
    return `${prefix}-${this.counter}`;
  }
}
