import { access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export type GoogleAuthMode = 'oauth' | 'service_account';

export interface GoogleAuthConfig {
  mode: GoogleAuthMode;
  profile: string;
  credentialsPath?: string;
  clientCredentialsPath?: string;
  tokenPath?: string;
  subjectEmail?: string;
}

export interface WatcherConfig {
  mountRoots: string[];
  debounceMs: number;
  stabilityMs: number;
  pollIntervalMs: number;
}

export interface CalendarConfig {
  calendarId: string;
}

export interface UploadLogConfig {
  localPath: string;
  driveFileName: string;
}

export interface AppConfig {
  configPath?: string;
  localImportRoot: string;
  driveRootFolder: string;
  driveRootFolderId: string;
  timezone: string;
  googleAuth: GoogleAuthConfig;
  ffmpegPath: string;
  statePath: string;
  watcher: WatcherConfig;
  calendar: CalendarConfig;
  uploadLog: UploadLogConfig;
}

export class ConfigError extends Error {
  constructor(message: string, readonly issues: string[] = [message]) {
    super(message);
    this.name = 'ConfigError';
  }
}

const DEFAULT_WATCHER: WatcherConfig = {
  mountRoots: ['/Volumes'],
  debounceMs: 1500,
  stabilityMs: 2000,
  pollIntervalMs: 250
};

export function parseDriveFolderId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  const folderMatch = value.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch?.[1]) return folderMatch[1];
  const idParam = value.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParam?.[1]) return idParam[1];
  if (/^[a-zA-Z0-9_-]{10,}$/.test(value)) return value;
  return null;
}

export function defaultOAuthTokenPath(profile = 'default'): string {
  return path.join(os.homedir(), '.config', 'fly-video', `${profile}-oauth-token.json`);
}

export function defaultStatePath(localImportRoot: string): string {
  return path.join(localImportRoot, '.fly-video-state.json');
}

export function defaultUploadLogLocalPath(localImportRoot: string): string {
  return path.join(localImportRoot, 'fly-video-upload-log.csv');
}

export function normalizeConfig(raw: unknown, configPath?: string): AppConfig {
  const data = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const driveRootFolder = stringField(data, 'driveRootFolder');
  const driveRootFolderId = driveRootFolder ? parseDriveFolderId(driveRootFolder) : null;
  const localImportRoot = stringField(data, 'localImportRoot');
  const ffmpegPath = stringField(data, 'ffmpegPath') || 'ffmpeg';
  const timezone = stringField(data, 'timezone') || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const googleAuthRaw = objectField(data, 'googleAuth');
  const watcherRaw = objectField(data, 'watcher');
  const calendarRaw = objectField(data, 'calendar');
  const uploadLogRaw = objectField(data, 'uploadLog');
  const statePath = stringField(data, 'statePath') || (localImportRoot ? defaultStatePath(localImportRoot) : '.fly-video-state.json');
  const uploadLogLocalPath = stringField(uploadLogRaw, 'localPath') || (localImportRoot ? defaultUploadLogLocalPath(localImportRoot) : 'fly-video-upload-log.csv');

  const profile = stringField(googleAuthRaw, 'profile') || 'default';
  const explicitMode = stringField(googleAuthRaw, 'mode');
  const mode = normalizeAuthMode(explicitMode, googleAuthRaw);
  const tokenPath = stringField(googleAuthRaw, 'tokenPath') || (mode === 'oauth' ? defaultOAuthTokenPath(profile) : '');

  const issues: string[] = [];
  if (!localImportRoot) issues.push('localImportRoot is required');
  if (!driveRootFolder) issues.push('driveRootFolder is required');
  if (driveRootFolder && !driveRootFolderId) issues.push('driveRootFolder must be a Google Drive folder URL or folder ID');
  if (explicitMode && mode === undefined) issues.push(`googleAuth.mode must be one of: oauth, service_account`);

  if (issues.length > 0) throw new ConfigError(`Invalid config: ${issues.join('; ')}`, issues);

  return {
    configPath,
    localImportRoot: path.resolve(expandHome(localImportRoot)),
    driveRootFolder,
    driveRootFolderId: driveRootFolderId!,
    timezone,
    ffmpegPath: expandHome(ffmpegPath),
    statePath: path.resolve(expandHome(statePath)),
    googleAuth: {
      mode: mode!,
      profile,
      credentialsPath: optionalResolved(stringField(googleAuthRaw, 'credentialsPath')),
      clientCredentialsPath: optionalResolved(stringField(googleAuthRaw, 'clientCredentialsPath') || (mode === 'oauth' ? stringField(googleAuthRaw, 'credentialsPath') : '')),
      tokenPath: optionalResolved(tokenPath),
      subjectEmail: stringField(googleAuthRaw, 'subjectEmail') || undefined
    },
    watcher: {
      mountRoots: arrayStringField(watcherRaw, 'mountRoots')?.map(expandHome) ?? DEFAULT_WATCHER.mountRoots,
      debounceMs: numberField(watcherRaw, 'debounceMs') ?? DEFAULT_WATCHER.debounceMs,
      stabilityMs: numberField(watcherRaw, 'stabilityMs') ?? DEFAULT_WATCHER.stabilityMs,
      pollIntervalMs: numberField(watcherRaw, 'pollIntervalMs') ?? DEFAULT_WATCHER.pollIntervalMs
    },
    calendar: {
      calendarId: stringField(calendarRaw, 'calendarId') || 'primary'
    },
    uploadLog: {
      localPath: path.resolve(expandHome(uploadLogLocalPath)),
      driveFileName: stringField(uploadLogRaw, 'driveFileName') || 'fly-video-upload-log.csv'
    }
  };
}

export async function loadConfig(configPath = process.env.FLY_VIDEO_AUTOMATION_CONFIG || 'config.json'): Promise<AppConfig> {
  let content: string;
  try {
    content = await readFile(configPath, 'utf8');
  } catch (error) {
    throw new ConfigError(`Config file not found: ${configPath}. Copy src/config/config.example.json to config.json and fill in localImportRoot and driveRootFolder.`, ['config file not found']);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new ConfigError(`Config file is not valid JSON: ${configPath}`, ['invalid JSON']);
  }
  const config = normalizeConfig(parsed, configPath);
  await validateConfigPaths(config);
  return config;
}

export async function validateConfigPaths(config: AppConfig): Promise<void> {
  const issues: string[] = [];
  try {
    await access(config.localImportRoot, constants.R_OK | constants.W_OK);
  } catch {
    issues.push(`localImportRoot does not exist or is not writable: ${config.localImportRoot}`);
  }
  if (config.googleAuth.mode === 'service_account') {
    if (!config.googleAuth.credentialsPath) issues.push('googleAuth.credentialsPath is required for service_account mode');
    else {
      try { await access(config.googleAuth.credentialsPath, constants.R_OK); }
      catch { issues.push(`Google service-account credentials file is not readable: ${config.googleAuth.credentialsPath}`); }
    }
  }
  if (config.googleAuth.mode === 'oauth') {
    if (!config.googleAuth.clientCredentialsPath) issues.push('googleAuth.clientCredentialsPath is required for oauth mode');
    else {
      try { await access(config.googleAuth.clientCredentialsPath, constants.R_OK); }
      catch { issues.push(`Google OAuth client credentials file is not readable: ${config.googleAuth.clientCredentialsPath}`); }
    }
  }
  if (issues.length > 0) throw new ConfigError(`Invalid config paths: ${issues.join('; ')}`, issues);
}

function normalizeAuthMode(explicitMode: string, googleAuthRaw: Record<string, unknown>): GoogleAuthMode | undefined {
  if (explicitMode === 'oauth' || explicitMode === 'service_account') return explicitMode;
  if (explicitMode) return undefined;
  if (stringField(googleAuthRaw, 'clientCredentialsPath') || stringField(googleAuthRaw, 'tokenPath')) return 'oauth';
  return 'service_account';
}

function stringField(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  return typeof value === 'string' ? value : '';
}
function objectField(data: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = data[key];
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function numberField(data: Record<string, unknown>, key: string): number | undefined {
  const value = data[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
function arrayStringField(data: Record<string, unknown>, key: string): string[] | undefined {
  const value = data[key];
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : undefined;
}
function optionalResolved(value: string): string | undefined {
  return value ? path.resolve(expandHome(value)) : undefined;
}
function expandHome(value: string): string {
  if (value === '~') return os.homedir();
  if (value.startsWith('~/')) return path.join(os.homedir(), value.slice(2));
  return value;
}
