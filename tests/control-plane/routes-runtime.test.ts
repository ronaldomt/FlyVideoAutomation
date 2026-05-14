import { describe, expect, it } from 'vitest';
import { BackendSupervisor } from '../../src/control-plane/runtime/backend-supervisor.js';
import { handleRuntimeRoute } from '../../src/control-plane/api/routes/runtime-routes.js';
import { CONTROL_PLANE_HEALTH_URL } from '../../src/control-plane/runtime/control-plane-contract.js';

describe('runtime routes', () => {
  it('returns launcher/backend runtime state', async () => {
    const supervisor = new BackendSupervisor({ command: 'node', healthUrl: CONTROL_PLANE_HEALTH_URL, spawnProcess: () => ({ pid: 7, killed: false, kill: () => true }) });
    await supervisor.start();

    const response = await handleRuntimeRoute('GET', supervisor);

    expect(response.status).toBe(200);
    expect((response.body as any).runtime).toMatchObject({ status: 'starting', pid: 7, startupEnabled: true });
  });
});
