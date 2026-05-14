import type { ControlPlaneConfig } from './api-client.js';

export function cloneConfig(config: ControlPlaneConfig): ControlPlaneConfig {
  return structuredClone(config);
}

export function isConfigDirty(base: ControlPlaneConfig, draft: ControlPlaneConfig): boolean {
  return JSON.stringify(base) !== JSON.stringify(draft);
}

export function syncConfigDraft(base: ControlPlaneConfig, draft: ControlPlaneConfig, dirty: boolean): ControlPlaneConfig {
  return dirty ? draft : cloneConfig(base);
}

export function applyLocalImportRootChange(config: ControlPlaneConfig, nextRoot: string): ControlPlaneConfig {
  const previousRoot = config.localImportRoot;
  const next = cloneConfig(config);
  next.localImportRoot = nextRoot;

  if (config.statePath === defaultStatePath(previousRoot)) {
    next.statePath = defaultStatePath(nextRoot);
  }
  if (config.uploadLog.localPath === defaultUploadLogPath(previousRoot)) {
    next.uploadLog.localPath = defaultUploadLogPath(nextRoot);
  }
  return next;
}

export function defaultStatePath(localImportRoot: string): string {
  return joinLocalPath(localImportRoot, '.fly-video-state.json');
}

export function defaultUploadLogPath(localImportRoot: string): string {
  return joinLocalPath(localImportRoot, 'fly-video-upload-log.csv');
}

function joinLocalPath(root: string, leaf: string): string {
  if (!root) return leaf;
  const separator = root.includes('\\') ? '\\' : '/';
  const trimmed = root.replace(/[\\/]+$/, '');
  return trimmed ? `${trimmed}${separator}${leaf}` : leaf;
}
