import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { testConfig, tempDir } from '../test-utils.js';
import { createControlPlaneApiDeps, createControlPlaneBackend, loadControlPlaneConfig } from '../../src/control-plane/runtime/control-plane-backend.js';
import { CONTROL_PLANE_PORT, CONTROL_PLANE_ORIGIN } from '../../src/control-plane/runtime/control-plane-contract.js';
import { handleControlPlaneRequest } from '../../src/control-plane/api/server.js';

describe('control-plane backend runtime', () => {
  it('composes real services for the canonical localhost API contract', async () => {
    const root = await tempDir('fly-backend-runtime-');
    const { deps } = await createControlPlaneApiDeps({ config: testConfig(root, path.join(root, '.state.json')) });

    const health = await handleControlPlaneRequest({ method: 'GET', url: '/health' }, deps);
    const jobs = await handleControlPlaneRequest({ method: 'GET', url: '/api/jobs' }, deps);
    const config = await handleControlPlaneRequest({ method: 'GET', url: '/api/config' }, deps);
    const detection = await handleControlPlaneRequest({ method: 'GET', url: '/api/detection' }, deps);

    expect(CONTROL_PLANE_ORIGIN).toBe('http://127.0.0.1:8787');
    expect(CONTROL_PLANE_PORT).toBe(8787);
    expect(health).toEqual({ status: 200, body: { ok: true, scope: 'local-only' } });
    expect(jobs.status).toBe(200);
    expect(config.status).toBe(200);
    expect(detection.status).toBe(200);
  });

  it('rejects non-local bind hosts before startup', async () => {
    const root = await tempDir('fly-backend-runtime-host-');
    await expect(createControlPlaneBackend({ config: testConfig(root), host: '0.0.0.0' })).rejects.toThrow(/localhost only/);
  });

  it('starts in bootstrap config mode when no config file exists', async () => {
    const root = await tempDir('fly-backend-bootstrap-');
    const config = await loadControlPlaneConfig(path.join(root, 'missing-config.json'));

    expect(config.configPath).toBe(path.join(root, 'missing-config.json'));
    expect(config.driveRootFolder).toBe('');
    expect(config.driveRootFolderId).toBe('');
    expect(config.googleAuth.mode).toBe('oauth');
    expect(config.calendar.calendarId).toBe('primary');
  });

  it('uses realpath entrypoint detection for packaged apps launched from symlinked paths', async () => {
    const source = await readFile('src/control-plane/runtime/control-plane-backend.ts', 'utf8');
    expect(source).toContain('function isDirectEntrypoint');
    expect(source).toContain('realpathSync(fileURLToPath(import.meta.url))');
    expect(source).toContain('realpathSync(path.resolve(process.argv[1]))');
  });
});
