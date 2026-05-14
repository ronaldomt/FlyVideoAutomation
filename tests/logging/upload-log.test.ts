import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { UploadLog, parseUploadLog, serializeUploadLog } from '../../src/logging/upload-log.js';
import { tempDir } from '../test-utils.js';

describe('UploadLog', () => {
  it('writes and updates one CSV row per job', async () => {
    const dir = await tempDir();
    const log = new UploadLog(path.join(dir, 'upload-log.csv'));
    await log.upsert({ jobId: 'job-1', uploadDate: '', customerName: 'Maria Silva', driveFolderLink: '', status: 'not uploaded' });
    await log.upsert({ jobId: 'job-1', uploadDate: '2026-05-11T12:00:00Z', customerName: 'Maria Silva', driveFolderLink: 'https://drive.test/folder', status: 'uploaded' });
    expect(await log.readEntries()).toEqual([{ jobId: 'job-1', uploadDate: '2026-05-11T12:00:00Z', customerName: 'Maria Silva', driveFolderLink: 'https://drive.test/folder', status: 'uploaded', message: '' }]);
  });

  it('escapes commas, quotes, and newlines as normal CSV', () => {
    const csv = serializeUploadLog([{ jobId: 'job-1', uploadDate: '', customerName: 'Maria, \"VIP\"\nSilva', driveFolderLink: '', status: 'failed', message: 'bad, thing' }]);
    expect(parseUploadLog(csv)[0].customerName).toBe('Maria, "VIP"\nSilva');
  });
});
