import { CONTROL_PLANE_API_ORIGIN } from '../app-contract.js';

export interface ControlPlaneVideo {
  sourcePath: string;
  localPath: string;
  fingerprint: { size: number; relativePath: string; sourceId: string; mtimeMs: number };
}

export interface ControlPlaneJob {
  id: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  videos: ControlPlaneVideo[];
  customer?: { customerName: string; customerFolderName: string; operatingDate: string };
  publicLink?: string;
  failure?: { message: string; stage: string };
  sourceDeletion?: { requested: boolean; status: 'not_requested' | 'deleted' | 'blocked_verification_failed' | 'failed'; reason?: string; deletedAt?: string; deletedFiles?: string[] };
  wipeEligibility?: WipeEligibility & { checkedAt: string };
}

export interface ControlPlaneConfig {
  localImportRoot: string;
  driveRootFolder: string;
  driveRootFolderId: string;
  timezone: string;
  googleAuthMode: 'oauth' | 'service_account';
  googleAuth: {
    mode: 'oauth' | 'service_account';
    profile: string;
    credentialsPath?: string;
    clientCredentialsPath?: string;
    tokenPath?: string;
    subjectEmail?: string;
  };
  ffmpegPath: string;
  statePath: string;
  watcher: { mountRoots: string[]; debounceMs: number; stabilityMs: number; pollIntervalMs: number };
  calendar: { calendarId: string };
  uploadLog: { localPath: string; driveFileName: string };
}

export interface ControlPlaneAuth {
  mode: 'oauth' | 'service_account';
  authenticated: boolean;
  actionRequired?: 'none' | 'oauth_login' | 'credentials_missing';
  tokenPath?: string;
  credentialsPath?: string;
}

export interface ControlPlaneReadiness {
  ready: boolean;
  checks: { name: string; ok: boolean }[];
}

export interface ControlPlaneRuntime {
  status: string;
  version: string;
  platform: string;
  uptime: number;
  detectionCapable: boolean;
}

export interface ControlPlaneSourceVideo {
  path: string;
  relativePath: string;
  size: number;
}

export interface ControlPlaneSource {
  id: string;
  rootPath: string;
  label: string;
  videos: ControlPlaneSourceVideo[];
}

export type ControlPlaneDetectionStatus = 'disabled' | 'starting' | 'watching' | 'source_detected' | 'unsupported' | 'error' | 'stopping';

export interface ControlPlaneCustomerChoice {
  id: string;
  customerName: string;
  summary: string;
  start?: string;
}

export interface ControlPlaneCustomers {
  choices: ControlPlaneCustomerChoice[];
  issues: string[];
  date: string;
}

export interface ControlPlaneDetection {
  enabled: boolean;
  status: ControlPlaneDetectionStatus;
  sources: ControlPlaneSource[];
  issues: string[];
  supported: boolean;
  platform: string;
  lastError?: string;
  unsupportedReason?: string;
  lastScanAt?: string;
}

export interface WipeEligibility {
  eligible: boolean;
  reasons: string[];
}

export interface ControlPlaneSnapshot {
  readiness: ControlPlaneReadiness;
  runtime: ControlPlaneRuntime;
  detection: ControlPlaneDetection;
  auth: ControlPlaneAuth;
  config: ControlPlaneConfig;
  jobs: ControlPlaneJob[];
  queue: ControlPlaneJob[];
  customers: ControlPlaneCustomers;
}

export interface ControlPlaneAuthAction {
  action: 'already_authenticated' | 'open_oauth_url' | 'manual_command' | 'not_supported';
  authUrl?: string;
  command?: string[];
  message?: string;
  tokenPath?: string;
}

export interface ControlPlaneAuthCompleteResult {
  ok: boolean;
  auth: ControlPlaneAuth;
  message?: string;
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${CONTROL_PLANE_API_ORIGIN}${path}`, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Control plane request failed: ${response.status} ${path}`);
  return response.json() as Promise<T>;
}

async function postJson<T>(path: string): Promise<T> {
  const response = await fetch(`${CONTROL_PLANE_API_ORIGIN}${path}`, { method: 'POST', cache: 'no-store' });
  if (!response.ok) {
    const message = await response.text().catch(() => '');
    throw new Error(`Control plane request failed: ${response.status} ${path}${message ? ` — ${message}` : ''}`);
  }
  return response.json() as Promise<T>;
}

export async function loadSnapshot(): Promise<ControlPlaneSnapshot> {
  const [readiness, runtime, detection, jobs, queue, auth, config, customers] = await Promise.all([
    getJson<unknown>('/api/readiness'),
    getJson<{ runtime?: unknown }>('/api/runtime'),
    getJson<{ detection?: unknown }>('/api/detection'),
    getJson<{ jobs: ControlPlaneJob[] }>('/api/jobs'),
    getJson<{ jobs: ControlPlaneJob[] }>('/api/queue'),
    getJson<{ auth?: ControlPlaneAuth }>('/api/auth'),
    getJson<{ config?: ControlPlaneConfig }>('/api/config'),
    getJson<{ customers?: ControlPlaneCustomers }>('/api/customers').catch((error) => ({ customers: { choices: [], issues: [error instanceof Error ? error.message : String(error)], date: new Date().toISOString().slice(0, 10) } }))
  ]);
  const normalizedReadiness = normalizeReadiness(readiness);
  const normalizedDetection = normalizeDetection(detection.detection);
  return {
    readiness: normalizedReadiness,
    runtime: normalizeRuntime(runtime.runtime, normalizedDetection.supported),
    detection: normalizedDetection,
    auth: auth.auth ?? { mode: 'service_account', authenticated: false, actionRequired: 'credentials_missing' },
    config: normalizeConfigSnapshot(config.config),
    jobs: jobs.jobs,
    queue: queue.jobs,
    customers: customers.customers ?? { choices: [], issues: [], date: new Date().toISOString().slice(0, 10) }
  };
}

export async function requestAuthAction(): Promise<ControlPlaneAuthAction> {
  return postJson<ControlPlaneAuthAction>('/api/auth');
}

export async function completeOAuth(code: string): Promise<ControlPlaneAuthCompleteResult> {
  return postJson<ControlPlaneAuthCompleteResult>(`/api/auth?action=complete&code=${encodeURIComponent(code)}`);
}

export async function setDetection(enabled: boolean): Promise<void> {
  await postJson(`/api/detection?enabled=${enabled}`);
}

export async function retryJob(jobId: string): Promise<void> {
  await postJson(`/api/jobs/${encodeURIComponent(jobId)}/retry`);
}

export async function importSource(sourceId: string, selection: { customerName?: string; eventId?: string; deleteSourceFiles: boolean }): Promise<void> {
  const params = new URLSearchParams({ sourceId });
  if (selection.customerName) params.set('customerName', selection.customerName);
  if (selection.eventId) params.set('eventId', selection.eventId);
  params.set('deleteSourceFiles', String(selection.deleteSourceFiles));
  await postJson(`/api/import?${params.toString()}`);
}

export async function saveConfig(config: ControlPlaneConfig): Promise<void> {
  const params = new URLSearchParams({
    localImportRoot: config.localImportRoot,
    driveRootFolder: config.driveRootFolder,
    timezone: config.timezone,
    ffmpegPath: config.ffmpegPath,
    statePath: config.statePath,
    'googleAuth.mode': config.googleAuth.mode,
    'googleAuth.profile': config.googleAuth.profile,
    'googleAuth.credentialsPath': config.googleAuth.credentialsPath ?? '',
    'googleAuth.clientCredentialsPath': config.googleAuth.clientCredentialsPath ?? '',
    'googleAuth.tokenPath': config.googleAuth.tokenPath ?? '',
    'googleAuth.subjectEmail': config.googleAuth.subjectEmail ?? '',
    'watcher.mountRoots': config.watcher.mountRoots.join(','),
    'watcher.debounceMs': String(config.watcher.debounceMs),
    'watcher.stabilityMs': String(config.watcher.stabilityMs),
    'watcher.pollIntervalMs': String(config.watcher.pollIntervalMs),
    'calendar.calendarId': config.calendar.calendarId,
    'uploadLog.localPath': config.uploadLog.localPath,
    'uploadLog.driveFileName': config.uploadLog.driveFileName
  });
  await postJson(`/api/config?${params.toString()}`);
}

export async function verifyWipeEligibility(jobId: string): Promise<WipeEligibility> {
  const body = await getJson<{ wipe: WipeEligibility }>(`/api/jobs/${encodeURIComponent(jobId)}/wipe-eligibility`);
  return body.wipe;
}

function normalizeReadiness(value: unknown): ControlPlaneReadiness {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const config = data.config && typeof data.config === 'object' ? data.config as Record<string, unknown> : {};
  const checks = [
    { name: 'Local import root', ok: Boolean(config.localImportRoot) },
    { name: 'Drive root folder', ok: Boolean(config.driveRootFolderId) },
    { name: 'Timezone', ok: Boolean(config.timezone) },
    { name: 'FFmpeg available', ok: data.ffmpeg === true },
    { name: 'Local ledger state', ok: Boolean(data.statePath) }
  ];
  return { ready: checks.every(check => check.ok), checks };
}

function normalizeDetection(value: unknown): ControlPlaneDetection {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const settings = data.settings && typeof data.settings === 'object' ? data.settings as Record<string, unknown> : {};
  const capability = data.capability && typeof data.capability === 'object' ? data.capability as Record<string, unknown> : {};
  const lifecycle = data.lifecycle && typeof data.lifecycle === 'object' ? data.lifecycle as Record<string, unknown> : {};
  const sourcesData = data.sources && typeof data.sources === 'object' ? data.sources as Record<string, unknown> : {};
  const sources = Array.isArray(sourcesData.sources) ? sourcesData.sources as ControlPlaneSource[] : [];
  const issues = Array.isArray(sourcesData.issues) ? sourcesData.issues.map(String) : [];
  const enabled = settings.enabled === true;
  const rawStatus = typeof lifecycle.status === 'string' ? lifecycle.status : undefined;
  const status = normalizeDetectionStatus(rawStatus, enabled, sources.length);
  const unsupportedReason = typeof lifecycle.unsupportedReason === 'string' ? lifecycle.unsupportedReason : typeof capability.reason === 'string' ? capability.reason : undefined;
  const lastError = typeof lifecycle.lastError === 'string' ? lifecycle.lastError : undefined;
  const lastScanAt = typeof lifecycle.lastScanAt === 'string' ? lifecycle.lastScanAt : undefined;
  return {
    enabled,
    status,
    sources,
    issues,
    supported: capability.supported === true,
    platform: typeof capability.platform === 'string' ? capability.platform : 'unknown',
    lastError,
    unsupportedReason,
    lastScanAt
  };
}

function normalizeDetectionStatus(raw: string | undefined, enabled: boolean, sourceCount: number): ControlPlaneDetectionStatus {
  if (raw === 'disabled' || raw === 'starting' || raw === 'watching' || raw === 'source_detected' || raw === 'unsupported' || raw === 'error' || raw === 'stopping') return raw;
  if (!enabled) return 'disabled';
  return sourceCount > 0 ? 'source_detected' : 'watching';
}

function normalizeRuntime(value: unknown, detectionCapable: boolean): ControlPlaneRuntime {
  const data = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const startedAt = typeof data.startedAt === 'string' ? Date.parse(data.startedAt) : NaN;
  const uptime = Number.isFinite(startedAt) ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0;
  const rawStatus = typeof data.status === 'string' ? data.status : 'healthy';
  return {
    status: rawStatus === 'stopped' ? 'healthy' : rawStatus,
    version: '0.1.0',
    platform: navigator.platform || 'unknown',
    uptime,
    detectionCapable
  };
}

function normalizeConfigSnapshot(value: ControlPlaneConfig | undefined): ControlPlaneConfig {
  const fallback = defaultConfig();
  if (!value) return fallback;
  return {
    ...fallback,
    ...value,
    googleAuth: { ...fallback.googleAuth, ...(value.googleAuth ?? { mode: value.googleAuthMode, profile: 'default' }) },
    watcher: { ...fallback.watcher, ...(value.watcher ?? {}) },
    calendar: { ...fallback.calendar, ...(value.calendar ?? {}) },
    uploadLog: { ...fallback.uploadLog, ...(value.uploadLog ?? {}) }
  };
}

function defaultConfig(): ControlPlaneConfig {
  return {
    localImportRoot: '',
    driveRootFolder: '',
    driveRootFolderId: '',
    timezone: 'UTC',
    googleAuthMode: 'oauth',
    googleAuth: { mode: 'oauth', profile: 'default' },
    ffmpegPath: 'ffmpeg',
    statePath: '',
    watcher: { mountRoots: [], debounceMs: 1500, stabilityMs: 2000, pollIntervalMs: 250 },
    calendar: { calendarId: 'primary' },
    uploadLog: { localPath: '', driveFileName: 'fly-video-upload-log.csv' }
  };
}
