import type { ConfigService, ConfigUpdateInput } from '../../services/config-service.js';
import type { ApiResponse } from '../server.js';

export async function handleConfigRoute(method: string, service: ConfigService, input?: ConfigUpdateInput): Promise<ApiResponse> {
  if (method === 'GET') return { status: 200, body: { config: service.snapshot() } };
  if (method === 'PUT' || method === 'POST') {
    const result = await service.update(input ?? {});
    return result.ok ? { status: 200, body: result } : { status: 400, body: result };
  }
  return { status: 405, body: { error: `Unsupported config method: ${method}` } };
}
