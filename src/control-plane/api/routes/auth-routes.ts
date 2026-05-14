import type { AuthService } from '../../services/auth-service.js';
import type { ApiResponse } from '../server.js';

export async function handleAuthRoute(method: string, service: AuthService, action?: string | null, code?: string | null): Promise<ApiResponse> {
  if (method === 'GET') return { status: 200, body: { auth: await service.state() } };
  if (method === 'POST' && action === 'complete') {
    const result = await service.completeOAuth(code ?? '');
    return { status: result.ok ? 200 : 400, body: result };
  }
  if (method === 'POST') return { status: 200, body: await service.loginAction() };
  return { status: 405, body: { error: `Unsupported auth method: ${method}` } };
}
