import { describe, expect, it } from 'vitest';
import { DriveSharingService } from '../../src/drive/sharing.js';
import { FakeDriveClient } from '../../src/test-support/fake-drive.js';

describe('DriveSharingService', () => {
  it('creates and verifies public-link sharing', async () => {
    const fake = new FakeDriveClient('root');
    const folder = await fake.createFolder('job', 'root');
    const result = await new DriveSharingService(fake).sharePublicAndVerify(folder.id);
    expect(result.publicLink).toContain(folder.id);
  });

  it('fails when permission verification remains limited', async () => {
    const fake = new FakeDriveClient('root');
    fake.verifySharing = false;
    const folder = await fake.createFolder('job', 'root');
    await expect(new DriveSharingService(fake).sharePublicAndVerify(folder.id)).rejects.toThrow('could not be verified');
  });
});
