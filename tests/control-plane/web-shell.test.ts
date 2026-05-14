import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { CONTROL_PLANE_API_ORIGIN, JOB_HISTORY_INTERACTIONS, OPERATOR_SCREENS } from '../../apps/control-plane-web/src/app-contract.js';

describe('control plane web shell contract', () => {
  it('is same-machine and exposes the required operator screens/interactions', async () => {
    const html = await readFile(new URL('../../apps/control-plane-web/index.html', import.meta.url), 'utf8');

    expect(CONTROL_PLANE_API_ORIGIN).toBe('http://127.0.0.1:8787');
    expect(OPERATOR_SCREENS).toEqual(['setup', 'media-detection', 'queue', 'job-history', 'settings', 'wipe-eligibility']);
    expect(JOB_HISTORY_INTERACTIONS.retry).toContain('double-click');
    expect(JOB_HISTORY_INTERACTIONS.details).toContain('right-click');
    expect(html).toContain('id="root"');
    expect(html).toContain('/src/main.tsx');
  });
});
