import { describe, expect, it } from 'vitest';
import { defaultLoginStartSettings } from '../../src/control-plane/runtime/runtime-state.js';

describe('login-start product settings', () => {
  it('defaults to enabled with browser open on login', () => {
    expect(defaultLoginStartSettings(new Date('2026-05-12T00:00:00.000Z'))).toEqual({
      enabled: true,
      openBrowserOnLogin: true,
      updatedAt: '2026-05-12T00:00:00.000Z'
    });
  });
});
