import type { DriveClient } from './drive-client.js';

export class DriveSharingService {
  constructor(private readonly client: DriveClient) {}

  async sharePublicAndVerify(folderId: string): Promise<{ publicLink?: string }> {
    await this.client.createAnyoneReaderPermission(folderId);
    const file = await this.client.getFile(folderId, 'id,name,webViewLink,permissions');
    const hasPublicReader = (file.permissions ?? []).some((permission) => permission.type === 'anyone' && permission.role === 'reader');
    if (!hasPublicReader) throw new Error(`Public link sharing could not be verified for Drive folder ${folderId}`);
    return { publicLink: file.webViewLink };
  }
}
