import type { CustomerService } from '../../services/customer-service.js';
import type { ApiResponse } from '../server.js';

export async function handleCustomerRoute(method: string, service: CustomerService, date?: string | null): Promise<ApiResponse> {
  if (method === 'GET') return { status: 200, body: { customers: await service.choicesForDay(date ?? undefined) } };
  return { status: 405, body: { error: `Unsupported customers method: ${method}` } };
}
