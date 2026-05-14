import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('control-plane integration preflight', () => {
  it('checks backend, frontend origin, and Tauri asset contracts together', () => {
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', "import { checkIntegrationContract } from './scripts/check-control-plane-integration.mjs'; console.log(JSON.stringify(await checkIntegrationContract()));"], { encoding: 'utf8' });
    const report = JSON.parse(output);
    expect(report.origin).toBe('http://127.0.0.1:8787');
    expect(report.validationOrder).toEqual(['backend-entrypoint', 'frontend-api-origin', 'detection-lifecycle-contract', 'frontend-scroll-containers', 'tauri-frontend-dist-path', 'backend-health']);
    expect(report.checks.map((check: { name: string }) => check.name)).toContain('tauri-frontend-dist-path');
    expect(report.checks.find((check: { name: string }) => check.name === 'frontend-api-origin').ok).toBe(true);
    expect(report.checks.find((check: { name: string }) => check.name === 'detection-lifecycle-contract').ok).toBe(true);
    expect(report.checks.find((check: { name: string }) => check.name === 'frontend-scroll-containers').ok).toBe(true);
  });
});
