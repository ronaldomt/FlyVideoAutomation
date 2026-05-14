import type { AppConfig } from '../../config/config.js';
import { loadConfig } from '../../config/config.js';
import type { Logger } from '../../logging/logger.js';
import { GOOGLE_OAUTH_SCOPES, GoogleOAuthProvider, OAuthLoginRequiredError, isUsableOAuthToken, readOAuthClientSecrets, readOAuthToken, type OAuthProvider, promptForOAuthCode, writeOAuthToken } from '../../drive/oauth.js';
import { readOption } from './process.js';

export interface AuthCommandDeps {
  config?: AppConfig;
  configPath?: string;
  logger: Logger;
  load?: (path?: string) => Promise<AppConfig>;
  provider?: OAuthProvider;
  promptForCode?: (authUrl: string) => Promise<string>;
  projectRoot?: string;
}

export async function authCommand(args: string[], deps: AuthCommandDeps): Promise<number> {
  const subcommand = firstPositional(args) ?? 'google';
  if (subcommand !== 'google' && subcommand !== 'login') {
    deps.logger.error(`Unknown auth command: ${subcommand}. Use: auth google`);
    return 1;
  }

  const config = deps.config ?? await (deps.load ?? loadConfig)(readOption(args, '--config') ?? deps.configPath);
  if (config.googleAuth.mode !== 'oauth') {
    deps.logger.info('OAuth login is not required for current auth mode', { mode: config.googleAuth.mode });
    return 0;
  }
  if (!config.googleAuth.clientCredentialsPath || !config.googleAuth.tokenPath) {
    deps.logger.error('OAuth config is missing clientCredentialsPath or tokenPath');
    return 1;
  }

  try {
    const existing = await readOAuthToken(config.googleAuth.tokenPath);
    if (isUsableOAuthToken(existing, GOOGLE_OAUTH_SCOPES)) {
      deps.logger.info('OAuth already authenticated', { tokenPath: config.googleAuth.tokenPath });
      return 0;
    }
  } catch (error) {
    if (!(error instanceof OAuthLoginRequiredError)) throw error;
  }

  try {
    const provider = deps.provider ?? new GoogleOAuthProvider();
    const secrets = await readOAuthClientSecrets(config.googleAuth.clientCredentialsPath);
    const authUrl = await provider.generateAuthUrl(secrets, [...GOOGLE_OAUTH_SCOPES]);
    deps.logger.info('OAuth browser authorization required');
    const code = await (deps.promptForCode ?? promptForOAuthCode)(authUrl);
    const token = await provider.exchangeCode(secrets, code);
    if (!isUsableOAuthToken(token)) throw new Error('OAuth token exchange did not return a usable token');
    await writeOAuthToken(config.googleAuth.tokenPath, token, deps.projectRoot);
    deps.logger.info('OAuth token saved', { tokenPath: config.googleAuth.tokenPath });
    return 0;
  } catch (error) {
    deps.logger.error(`OAuth login failed: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

function firstPositional(args: string[]): string | undefined {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg.startsWith('--')) {
      index += 1;
      continue;
    }
    return arg;
  }
  return undefined;
}
