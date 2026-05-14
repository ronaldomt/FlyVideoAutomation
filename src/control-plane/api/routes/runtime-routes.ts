import type { BackendSupervisor } from '../../runtime/backend-supervisor.js';
import type { ApiResponse } from '../server.js';

export async function handleRuntimeRoute(method: string, supervisor: BackendSupervisor): Promise<ApiResponse> {
  if (method !== 'GET') return { status: 405, body: { error: `Unsupported runtime method: ${method}` } };
  return { status: 200, body: { runtime: supervisor.snapshot() } };
}
