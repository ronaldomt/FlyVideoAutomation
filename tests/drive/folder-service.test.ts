import { describe, expect, it } from 'vitest';
import { DriveFolderService, tandemFolderName } from '../../src/drive/folder-service.js';
import { FakeDriveClient } from '../../src/test-support/fake-drive.js';

describe('DriveFolderService', () => {
  it('creates TANDEM date folder when missing', async () => {
    const fake = new FakeDriveClient('rootFolderId12345');
    const id = await new DriveFolderService(fake).findOrCreateDateFolder('rootFolderId12345', 'UTC', new Date('2026-05-07T12:00:00Z'));
    expect(id).toMatch(/^folder-/);
    expect(fake.createdFolders).toContain('TANDEM 07/05/2026');
  });

  it('reuses an existing date folder', async () => {
    const fake = new FakeDriveClient('rootFolderId12345');
    const existing = await fake.createFolder('TANDEM 07/05/2026', 'rootFolderId12345');
    const id = await new DriveFolderService(fake).findOrCreateDateFolder('rootFolderId12345', 'UTC', new Date('2026-05-07T12:00:00Z'));
    expect(id).toBe(existing.id);
    expect(fake.createdFolders.filter((name) => name === 'TANDEM 07/05/2026')).toHaveLength(1);
  });
});
