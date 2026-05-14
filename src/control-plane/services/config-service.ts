import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AppConfig } from '../../config/config.js';
import { ConfigError, defaultStatePath, defaultUploadLogLocalPath, normalizeConfig } from '../../config/config.js';

export interface ConfigSnapshot {
  localImportRoot: string;
  driveRootFolder: string;
  driveRootFolderId: string;
  timezone: string;
  googleAuthMode: AppConfig['googleAuth']['mode'];
  googleAuth: AppConfig['googleAuth'];
  ffmpegPath: string;
  statePath: string;
  watcher: AppConfig['watcher'];
  calendar: AppConfig['calendar'];
  uploadLog: AppConfig['uploadLog'];
}

export interface ConfigUpdateInput {
  localImportRoot?: string;
  driveRootFolder?: string;
  timezone?: string;
  googleAuth?: Partial<AppConfig['googleAuth']>;
  ffmpegPath?: string;
  statePath?: string;
  watcher?: Partial<AppConfig['watcher']>;
  calendar?: Partial<AppConfig['calendar']>;
  uploadLog?: Partial<AppConfig['uploadLog']>;
}

export class ConfigService {
  constructor(private config: AppConfig) {}

  snapshot(): ConfigSnapshot {
    return {
      localImportRoot: this.config.localImportRoot,
      driveRootFolder: this.config.driveRootFolder,
      driveRootFolderId: this.config.driveRootFolderId,
      timezone: this.config.timezone,
      googleAuthMode: this.config.googleAuth.mode,
      googleAuth: this.config.googleAuth,
      ffmpegPath: this.config.ffmpegPath,
      statePath: this.config.statePath,
      watcher: this.config.watcher,
      calendar: this.config.calendar,
      uploadLog: this.config.uploadLog
    };
  }

  validateUpdate(input: ConfigUpdateInput): { ok: true; config: AppConfig } | { ok: false; issues: string[] } {
    try {
      const nextLocalImportRoot = input.localImportRoot ?? this.config.localImportRoot;
      const rebasedStatePath = rebaseDefaultPath({
        previousRoot: this.config.localImportRoot,
        nextRoot: nextLocalImportRoot,
        currentValue: this.config.statePath,
        incomingValue: input.statePath,
        defaultForRoot: defaultStatePath
      });
      const rebasedUploadLogPath = rebaseDefaultPath({
        previousRoot: this.config.localImportRoot,
        nextRoot: nextLocalImportRoot,
        currentValue: this.config.uploadLog.localPath,
        incomingValue: input.uploadLog?.localPath,
        defaultForRoot: defaultUploadLogLocalPath
      });
      const raw = {
        ...this.config,
        googleAuth: { ...this.config.googleAuth, ...withoutUndefined(input.googleAuth) },
        watcher: { ...this.config.watcher, ...withoutUndefined(input.watcher) },
        calendar: { ...this.config.calendar, ...withoutUndefined(input.calendar) },
        uploadLog: { ...this.config.uploadLog, ...withoutUndefined(input.uploadLog), localPath: rebasedUploadLogPath },
        ffmpegPath: input.ffmpegPath ?? this.config.ffmpegPath,
        statePath: rebasedStatePath
      };
      if (input.localImportRoot !== undefined) raw.localImportRoot = input.localImportRoot;
      if (input.driveRootFolder !== undefined) raw.driveRootFolder = input.driveRootFolder;
      if (input.timezone !== undefined) raw.timezone = input.timezone;
      const next = normalizeConfig(raw, this.config.configPath);
      return { ok: true, config: next };
    } catch (error) {
      if (error instanceof ConfigError) return { ok: false, issues: error.issues };
      return { ok: false, issues: [error instanceof Error ? error.message : String(error)] };
    }
  }

  async update(input: ConfigUpdateInput): Promise<{ ok: true; config: ConfigSnapshot } | { ok: false; issues: string[] }> {
    const result = this.validateUpdate(input);
    if (!result.ok) return result;
    this.config = result.config;
    await mkdir(this.config.localImportRoot, { recursive: true });
    await mkdir(path.dirname(this.config.statePath), { recursive: true });
    await mkdir(path.dirname(this.config.uploadLog.localPath), { recursive: true });
    if (this.config.configPath) {
      await mkdir(path.dirname(this.config.configPath), { recursive: true });
      await writeFile(this.config.configPath, `${JSON.stringify({
        localImportRoot: this.config.localImportRoot,
        driveRootFolder: this.config.driveRootFolder,
        timezone: this.config.timezone,
        googleAuth: this.config.googleAuth,
        ffmpegPath: this.config.ffmpegPath,
        statePath: this.config.statePath,
        watcher: this.config.watcher,
        calendar: this.config.calendar,
        uploadLog: this.config.uploadLog
      }, null, 2)}\n`, 'utf8');
    }
    return { ok: true, config: this.snapshot() };
  }
}

function withoutUndefined<T extends object>(value?: Partial<T>): Partial<T> {
  if (!value) return {};
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Partial<T>;
}

function rebaseDefaultPath(options: {
  previousRoot: string;
  nextRoot: string;
  currentValue: string;
  incomingValue?: string;
  defaultForRoot: (root: string) => string;
}): string {
  const { previousRoot, nextRoot, currentValue, incomingValue, defaultForRoot } = options;
  if (incomingValue !== undefined) return incomingValue;
  if (previousRoot === nextRoot) return currentValue;
  if (currentValue !== defaultForRoot(previousRoot)) return currentValue;
  return defaultForRoot(nextRoot);
}
