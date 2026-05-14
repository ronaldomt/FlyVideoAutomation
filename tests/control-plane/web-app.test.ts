import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('live control-plane web app scaffold', () => {
  it('uses React/Vite and calls live localhost APIs', async () => {
    const pkg = JSON.parse(await readFile('apps/control-plane-web/package.json', 'utf8'));
    const html = await readFile('apps/control-plane-web/index.html', 'utf8');
    const app = await readFile('apps/control-plane-web/src/App.tsx', 'utf8');
    const api = await readFile('apps/control-plane-web/src/lib/api-client.ts', 'utf8');

    expect(html).toContain('/src/main.tsx');
    expect(pkg.dependencies.react).toBeTruthy();
    expect(pkg.dependencies.vite).toBeTruthy();
    expect(app).toContain('setInterval');
    expect(api).toContain('/api/detection');
    expect(api).toContain('/api/jobs');
    expect(api).toContain('/api/queue');
    expect(api).toContain('/api/customers');
    expect(api).toContain('ControlPlaneDetectionStatus');
    expect(api).toContain('source_detected');
    expect(app).toContain('wipe: job.wipeEligibility');
    expect(app).toContain('Start watching for media');
    expect(app).toContain('Watching for SD/GoPro');
    expect(app).toContain('cp-nav-button');
    expect(app).toContain('onDetectionToggle(!detectionUi.active)');
    expect(app).toContain('Who do these files belong to?');
    expect(app).toContain('eventId: choice.id');
    expect(app).toContain('Delete files from SD/GoPro after local verification?');
    expect(app).toContain('deletes only source video files that were copied locally and verified by name/size');
    expect(app).toContain('deleteSourceFiles === null');
    expect(app).toContain('requestAuthAction');
    expect(app).toContain('completeOAuth');
    expect(app).toContain('Open Google consent');
    expect(app).toContain('full localhost redirect URL');
    expect(app).toContain('Auth code or URL');
    expect(app).toContain('Save Google token');
    expect(app).toContain('OAuth client JSON');
    expect(app).toContain('Calendar ID');
    expect(app).toContain('Mount roots');
    expect(app).toContain('Upload log path');
    expect(app).toContain('Runtime services that already opened paths or watchers may need the app restarted');
    expect(app).toContain('Unsaved changes stay in this form while the rest of the control plane keeps refreshing every 3 seconds.');
    expect(app).toContain('applyLocalImportRootChange');
    expect(app).toContain('syncConfigDraft');
    expect(app).toContain('Could not save settings');
    expect(app).not.toContain("alert('Run: npm run start -- auth google')");
    expect(app).not.toContain('onChange={onToggle}');
  });
});
