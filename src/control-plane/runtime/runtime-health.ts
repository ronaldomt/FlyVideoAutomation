import http from 'node:http';

export interface RuntimeHealth {
  healthy: boolean;
  statusCode?: number;
  message?: string;
  checkedAt: string;
}

export async function checkRuntimeHealth(url: string, timeoutMs = 1000, now = () => new Date()): Promise<RuntimeHealth> {
  if (!url.startsWith('http://127.0.0.1:') && !url.startsWith('http://localhost:')) return { healthy: false, message: `refusing non-local health URL: ${url}`, checkedAt: now().toISOString() };
  return new Promise((resolve) => {
    const request = http.get(url, { timeout: timeoutMs }, (response) => {
      response.resume();
      resolve({ healthy: response.statusCode === 200, statusCode: response.statusCode, checkedAt: now().toISOString() });
    });
    request.on('timeout', () => {
      request.destroy();
      resolve({ healthy: false, message: 'health check timed out', checkedAt: now().toISOString() });
    });
    request.on('error', (error) => resolve({ healthy: false, message: error.message, checkedAt: now().toISOString() }));
  });
}
