import { describe, expect, it } from 'vitest';
import { WindowsLoginStartAdapter } from '../../../src/platform/windows/login-start.js';

describe('windows login start adapter contract', () => {
  it('persists the same startup settings shape as mac', async () => {
    const adapter = new WindowsLoginStartAdapter();
    await adapter.write({ enabled: false, openBrowserOnLogin: true, updatedAt: '2026-05-12T00:00:00.000Z' });
    expect(await adapter.read()).toEqual({ enabled: false, openBrowserOnLogin: true, updatedAt: '2026-05-12T00:00:00.000Z' });
  });
});
