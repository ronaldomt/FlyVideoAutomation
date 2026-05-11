import { loadConfig, type AppConfig, ConfigError } from '../../config/config.js';
import { isFfmpegAvailable } from '../../media/ffmpeg.js';
import type { Logger } from '../../logging/logger.js';
import { OAuthLoginRequiredError, assertOAuthReady } from '../../drive/oauth.js';

export async function doctorCommand(options: { configPath?: string; logger: Logger; load?: (path?: string) => Promise<AppConfig>; ffmpegCheck?: (path: string) => Promise<boolean>; authReadyCheck?: (config: AppConfig) => Promise<void> }): Promise<number> {
  const load = options.load ?? loadConfig;
  const ffmpegCheck = options.ffmpegCheck ?? isFfmpegAvailable;
  const authReadyCheck = options.authReadyCheck ?? ((appConfig: AppConfig) => assertOAuthReady(appConfig.googleAuth));
  let config: AppConfig;
  try {
    config = await load(options.configPath);
    options.logger.info('Config OK', { configPath: config.configPath, localImportRoot: config.localImportRoot, driveRootFolderId: config.driveRootFolderId });
  } catch (error) {
    const message = error instanceof ConfigError ? error.message : String(error);
    options.logger.error(`Config check failed: ${message}`);
    return 1;
  }

  options.logger.info('Google auth mode', { mode: config.googleAuth.mode, profile: config.googleAuth.profile });
  try {
    await authReadyCheck(config);
    if (config.googleAuth.mode === 'oauth') options.logger.info('OAuth ready', { tokenPath: config.googleAuth.tokenPath });
    else options.logger.info('Service-account auth configured', { credentialsPath: config.googleAuth.credentialsPath });
  } catch (error) {
    if (error instanceof OAuthLoginRequiredError) {
      options.logger.warn('OAuth login required before upload/retry', { tokenPath: error.tokenPath });
    } else {
      options.logger.error(`Auth readiness check failed: ${error instanceof Error ? error.message : String(error)}`);
      return 1;
    }
  }

  const hasFfmpeg = await ffmpegCheck(config.ffmpegPath);
  if (!hasFfmpeg) {
    options.logger.error(`FFmpeg not found or not executable: ${config.ffmpegPath}`);
    return 1;
  }
  options.logger.info('FFmpeg OK', { ffmpegPath: config.ffmpegPath });
  options.logger.info('Doctor complete');
  return 0;
}
