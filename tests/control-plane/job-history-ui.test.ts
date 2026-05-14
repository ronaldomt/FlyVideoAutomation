import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { JOB_STATUS_LABELS } from '../../apps/control-plane-web/src/app-contract.js';

describe('job history UI contract', () => {
  it('supports double-click retry, right-click details, operator labels, and scrollable history contract', async () => {
    const component = await readFile('apps/control-plane-web/src/components/JobHistory.tsx', 'utf8');
    const styles = await readFile('apps/control-plane-web/src/styles.css', 'utf8');
    const app = await readFile('apps/control-plane-web/src/App.tsx', 'utf8');
    expect(component).toContain('onDoubleClick');
    expect(component).toContain('onContextMenu');
    expect(JOB_STATUS_LABELS.local_ready).toContain('safe to remove');
    expect(JOB_STATUS_LABELS.queued).toContain('background upload');
    expect(JOB_STATUS_LABELS.failed_needs_review).toContain('double-click');
    expect(app).toContain('className="scroll-box table-scroll"');
    expect(styles).toContain('.table-scroll');
    expect(styles).toContain('overflow: auto');
    expect(styles).toContain('overscroll-behavior: contain');
    expect(styles).toContain('min-height: 0');
  });
});
