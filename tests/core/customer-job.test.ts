import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { prepareCustomerJob } from '../../src/core/customer-job.js';
import { safeCustomerFolderName } from '../../src/core/paths.js';
import { tempDir, testConfig } from '../test-utils.js';

describe('customer job context', () => {
  it('creates a readable safe TD customer folder name', () => {
    expect(safeCustomerFolderName('  Maria/Silva "VIP" 🪂  ')).toBe('TD_Maria Silva VIP 🪂');
  });

  it('prepares customer context below the configured local parent', async () => {
    const root = await tempDir();
    const prepared = prepareCustomerJob(testConfig(root), { customerName: 'Maria Silva', operatingDate: new Date('2026-05-11T12:00:00Z') });
    expect(prepared.customer.customerName).toBe('Maria Silva');
    expect(prepared.customer.customerFolderName).toBe('TD_Maria Silva');
    expect(prepared.localJobPath).toBe(path.join(root, 'TD_Maria Silva'));
  });

  it('rejects missing customer selection before processing', async () => {
    const root = await tempDir();
    expect(() => prepareCustomerJob(testConfig(root), { customerName: '   ' })).toThrow(/Customer selection/);
  });
});
