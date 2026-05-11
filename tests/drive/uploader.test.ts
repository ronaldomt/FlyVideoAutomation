import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DriveUploader } from '../../src/drive/uploader.js';
import { FakeDriveClient } from '../../src/test-support/fake-drive.js';
import { tempDir, writeVideo } from '../test-utils.js';

describe('DriveUploader', () => {
  it('uploads all files under a Drive job folder using streams', async () => {
    const local = await tempDir();
    await writeVideo(path.join(local, 'A.MP4'), 'video');
    await writeVideo(path.join(local, 'A_frame_000001.jpg'), 'jpg');
    await writeVideo(path.join(local, 'nested', 'B.MP4'), 'video2');
    const fake = new FakeDriveClient('date');
    const result = await new DriveUploader(fake).uploadJobFolder(local, 'date');
    expect(result.jobFolderId).toMatch(/^folder-/);
    expect(fake.uploadedFiles.sort()).toEqual(['A.MP4', 'A_frame_000001.jpg', 'B.MP4'].sort());
  });

  it('leaves failure visible when upload fails part-way', async () => {
    const local = await tempDir();
    await writeVideo(path.join(local, 'A.MP4'), 'video');
    await writeVideo(path.join(local, 'B.MP4'), 'video');
    const fake = new FakeDriveClient('date');
    fake.failUploadAfter = 1;
    await expect(new DriveUploader(fake).uploadJobFolder(local, 'date')).rejects.toThrow('simulated upload failure');
    expect(fake.uploadedFiles).toEqual(['A.MP4']);
  });
});
