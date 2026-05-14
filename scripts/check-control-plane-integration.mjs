#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
export const CANONICAL_CONTROL_PLANE_ORIGIN = 'http://127.0.0.1:8787';

function repoPath(relativePath) {
  return path.join(REPO_ROOT, relativePath);
}

export async function checkIntegrationContract({ probeBackend = false } = {}) {
  const checks = [];
  const backendEntrypoint = 'dist/src/control-plane/runtime/control-plane-backend.js';
  checks.push({ name: 'backend-entrypoint', ok: existsSync(repoPath(backendEntrypoint)), detail: backendEntrypoint });

  const appContract = await readFile(repoPath('apps/control-plane-web/src/app-contract.ts'), 'utf8');
  checks.push({ name: 'frontend-api-origin', ok: appContract.includes('CONTROL_PLANE_ORIGIN'), detail: CANONICAL_CONTROL_PLANE_ORIGIN });

  const detectionService = await readFile(repoPath('src/control-plane/services/detection-service.ts'), 'utf8');
  const apiClient = await readFile(repoPath('apps/control-plane-web/src/lib/api-client.ts'), 'utf8');
  checks.push({
    name: 'detection-lifecycle-contract',
    ok: detectionService.includes('startWatcher') && detectionService.includes('source_detected') && apiClient.includes('ControlPlaneDetectionStatus'),
    detail: 'POST /api/detection starts/stops a lifecycle-capable watcher state'
  });

  const appSource = await readFile(repoPath('apps/control-plane-web/src/App.tsx'), 'utf8');
  const styles = await readFile(repoPath('apps/control-plane-web/src/styles.css'), 'utf8');
  checks.push({
    name: 'frontend-scroll-containers',
    ok: appSource.includes('scroll-box table-scroll') && appSource.includes('scroll-box queue-list') && appSource.includes('scroll-box wipe-list') && styles.includes('.scroll-box') && styles.includes('overflow: auto'),
    detail: 'Media, queue, history, and wipe panels use reusable scroll containers'
  });

  const tauriConfig = JSON.parse(await readFile(repoPath('apps/control-plane-shell/src-tauri/tauri.conf.json'), 'utf8'));
  const frontendDist = path.resolve(repoPath('apps/control-plane-shell/src-tauri'), tauriConfig.build.frontendDist);
  checks.push({ name: 'tauri-frontend-dist-path', ok: frontendDist === path.resolve(repoPath('apps/control-plane-web/dist')), detail: tauriConfig.build.frontendDist });
  checks.push({ name: 'tauri-frontend-dist-exists', ok: existsSync(frontendDist), detail: path.relative(REPO_ROOT, frontendDist) });

  if (probeBackend) {
    try {
      const response = await fetch(`${CANONICAL_CONTROL_PLANE_ORIGIN}/health`);
      checks.push({ name: 'backend-health', ok: response.ok, detail: `${response.status}` });
    } catch (error) {
      checks.push({ name: 'backend-health', ok: false, detail: error instanceof Error ? error.message : String(error) });
    }
  }

  return { ok: checks.every((check) => check.ok), origin: CANONICAL_CONTROL_PLANE_ORIGIN, validationOrder: ['backend-entrypoint', 'frontend-api-origin', 'detection-lifecycle-contract', 'frontend-scroll-containers', 'tauri-frontend-dist-path', 'backend-health'], checks };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const probeBackend = process.argv.includes('--probe-backend');
  const report = await checkIntegrationContract({ probeBackend });
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exit(1);
}
