import { describe, expect, it } from 'vitest';
import { BackendSupervisor, type ChildProcessLike } from '../../src/control-plane/runtime/backend-supervisor.js';
import { CONTROL_PLANE_HEALTH_URL } from '../../src/control-plane/runtime/control-plane-contract.js';

describe('BackendSupervisor', () => {
  it('starts the backend and marks it healthy after a passing health check', async () => {
    const supervisor = new BackendSupervisor({
      command: 'node', args: ['dist/src/control-plane/runtime/control-plane-backend.js'], healthUrl: CONTROL_PLANE_HEALTH_URL,
      spawnProcess: () => ({ pid: 123, killed: false, kill: () => true }),
      healthCheck: async () => ({ healthy: true, checkedAt: '2026-05-12T00:00:00.000Z' })
    });

    await supervisor.start();
    const state = await supervisor.ensureHealthy();

    expect(state).toMatchObject({ status: 'healthy', pid: 123, restartCount: 0, lastHealthyAt: '2026-05-12T00:00:00.000Z' });
  });

  it('restarts unhealthy backends and eventually enters recovery', async () => {
    let killed = false;
    const child: ChildProcessLike = { pid: 123, get killed() { return killed; }, kill: () => { killed = true; return true; } };
    const supervisor = new BackendSupervisor({
      command: 'node', healthUrl: CONTROL_PLANE_HEALTH_URL, maxRestarts: 0,
      spawnProcess: () => child,
      healthCheck: async () => ({ healthy: false, message: 'connection refused', checkedAt: '2026-05-12T00:00:00.000Z' })
    });

    await supervisor.start();
    const state = await supervisor.ensureHealthy();

    expect(state.status).toBe('recovering');
    expect(state.recoveryReason).toBe('connection refused');
  });
});
