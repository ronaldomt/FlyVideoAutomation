import { describe, expect, it } from 'vitest';
import { MemoryLoginStartAdapter } from '../../../src/platform/mac/login-start.js';

describe('mac login start adapter contract', () => {
  it('persists the shared product-level startup settings shape', async () => {
    const adapter = new MemoryLoginStartAdapter();
    await adapter.write({ enabled: false, openBrowserOnLogin: false, updatedAt: '2026-05-12T00:00:00.000Z' });
    expect(await adapter.read()).toEqual({ enabled: false, openBrowserOnLogin: false, updatedAt: '2026-05-12T00:00:00.000Z' });
  });
});
