import { describe, expect, it } from 'vitest';
import { DriveFolderService, driveMonthFolderName, tandemFolderName } from '../../src/drive/folder-service.js';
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

  it('resolves the required year/month/day/customer/media hierarchy', async () => {
    const fake = new FakeDriveClient('rootFolderId12345');
    const hierarchy = await new DriveFolderService(fake).resolveCustomerHierarchy('rootFolderId12345', 'America/Sao_Paulo', 'TD_Maria Silva', new Date('2026-05-11T15:00:00Z'));
    expect(hierarchy.customerFolderId).toMatch(/^folder-/);
    expect(fake.createdFolders).toEqual(['2026', '05-MAI', 'TANDEM 11/05/2026', 'TD_Maria Silva', 'FOTOS', 'VIDEOS']);
  });

  it('maps every month to the required Portuguese Drive folder name', () => {
    expect(Array.from({ length: 12 }, (_, month) => driveMonthFolderName(new Date(Date.UTC(2026, month, 1)), 'UTC'))).toEqual(['01-JAN', '02-FEV', '03-MAR', '04-ABR', '05-MAI', '06-JUN', '07-JUL', '08-AGO', '09-SET', '10-OUT', '11-NOV', '12-DEZ']);
  });

  it('fails when same-name folders are ambiguous under the same parent', async () => {
    const fake = new FakeDriveClient('rootFolderId12345');
    await fake.createFolder('2026', 'rootFolderId12345');
    await fake.createFolder('2026', 'rootFolderId12345');
    await expect(new DriveFolderService(fake).resolveCustomerHierarchy('rootFolderId12345', 'UTC', 'TD_Maria Silva', new Date('2026-05-11T15:00:00Z'))).rejects.toThrow(/Ambiguous/);
  });
});
