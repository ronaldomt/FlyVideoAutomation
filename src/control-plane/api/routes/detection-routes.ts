import type { DetectionService } from '../../services/detection-service.js';
import type { ApiResponse } from '../server.js';

export async function handleDetectionRoute(method: string, service: DetectionService, enabled?: boolean): Promise<ApiResponse> {
  if (method === 'GET') return { status: 200, body: { detection: await service.state() } };
  if (method === 'POST') return { status: 200, body: { detection: await service.setEnabled(Boolean(enabled)) } };
  return { status: 405, body: { error: `Unsupported detection method: ${method}` } };
}
