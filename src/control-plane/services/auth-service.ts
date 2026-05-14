import { access } from 'node:fs/promises';
import { GOOGLE_OAUTH_SCOPES, GoogleOAuthProvider, OAuthLoginRequiredError, isUsableOAuthToken, readOAuthClientSecrets, readOAuthToken, writeOAuthToken, type OAuthProvider } from '../../drive/oauth.js';
import type { AppConfig } from '../../config/config.js';

export interface AuthState {
  mode: AppConfig['googleAuth']['mode'];
  authenticated: boolean;
  actionRequired?: 'none' | 'oauth_login' | 'credentials_missing';
  tokenPath?: string;
  credentialsPath?: string;
}

export interface AuthAction {
  action: 'already_authenticated' | 'open_oauth_url' | 'manual_command' | 'not_supported';
  authUrl?: string;
  command?: string[];
  message?: string;
  tokenPath?: string;
}

export interface AuthCompleteResult {
  ok: boolean;
  auth: AuthState;
  message?: string;
}

export class AuthService {
  constructor(private readonly config: AppConfig, private readonly options: { provider?: OAuthProvider; projectRoot?: string } = {}) {}

  async state(): Promise<AuthState> {
    if (this.config.googleAuth.mode === 'service_account') {
      const credentialsPath = this.config.googleAuth.credentialsPath;
      if (!credentialsPath) return { mode: 'service_account', authenticated: false, actionRequired: 'credentials_missing' };
      try {
        await access(credentialsPath);
        return { mode: 'service_account', authenticated: true, actionRequired: 'none', credentialsPath };
      } catch {
        return { mode: 'service_account', authenticated: false, actionRequired: 'credentials_missing', credentialsPath };
      }
    }
    const tokenPath = this.config.googleAuth.tokenPath;
    if (!tokenPath) return { mode: 'oauth', authenticated: false, actionRequired: 'oauth_login' };
    try {
      const token = await readOAuthToken(tokenPath);
      return { mode: 'oauth', authenticated: isUsableOAuthToken(token), actionRequired: isUsableOAuthToken(token) ? 'none' : 'oauth_login', tokenPath };
    } catch (error) {
      if (error instanceof OAuthLoginRequiredError) return { mode: 'oauth', authenticated: false, actionRequired: 'oauth_login', tokenPath };
      return { mode: 'oauth', authenticated: false, actionRequired: 'oauth_login', tokenPath };
    }
  }

  async loginAction(): Promise<AuthAction> {
    const auth = await this.state();
    if (auth.authenticated) return { action: 'already_authenticated', message: 'Google is already authenticated.', tokenPath: auth.tokenPath };
    if (this.config.googleAuth.mode !== 'oauth') {
      return {
        action: 'not_supported',
        message: 'Service-account auth is configured by selecting a readable credentials JSON file in Settings.',
        command: ['npm', 'run', 'start', '--', 'auth', 'google']
      };
    }
    if (!this.config.googleAuth.clientCredentialsPath || !this.config.googleAuth.tokenPath) {
      return {
        action: 'manual_command',
        message: 'OAuth client credentials path or token path is missing. Complete Settings first.',
        command: ['npm', 'run', 'start', '--', 'auth', 'google']
      };
    }
    try {
      const provider = this.options.provider ?? new GoogleOAuthProvider();
      const secrets = await readOAuthClientSecrets(this.config.googleAuth.clientCredentialsPath);
      const authUrl = await provider.generateAuthUrl(secrets, [...GOOGLE_OAUTH_SCOPES]);
      return { action: 'open_oauth_url', authUrl, tokenPath: this.config.googleAuth.tokenPath };
    } catch (error) {
      return {
        action: 'manual_command',
        message: error instanceof Error ? error.message : String(error),
        command: ['npm', 'run', 'start', '--', 'auth', 'google']
      };
    }
  }

  async completeOAuth(code: string): Promise<AuthCompleteResult> {
    if (this.config.googleAuth.mode !== 'oauth') return { ok: false, auth: await this.state(), message: 'OAuth completion is only available in OAuth mode.' };
    if (!this.config.googleAuth.clientCredentialsPath || !this.config.googleAuth.tokenPath) return { ok: false, auth: await this.state(), message: 'OAuth client credentials path or token path is missing.' };
    const authorizationCode = extractOAuthCode(code);
    if (!authorizationCode) return { ok: false, auth: await this.state(), message: 'Authorization code is required.' };
    const provider = this.options.provider ?? new GoogleOAuthProvider();
    const secrets = await readOAuthClientSecrets(this.config.googleAuth.clientCredentialsPath);
    const token = await provider.exchangeCode(secrets, authorizationCode);
    if (!isUsableOAuthToken(token, GOOGLE_OAUTH_SCOPES)) throw new Error('OAuth token exchange did not return a usable Drive + Calendar token');
    await writeOAuthToken(this.config.googleAuth.tokenPath, token, this.options.projectRoot ?? process.cwd());
    return { ok: true, auth: await this.state(), message: 'Google OAuth token saved.' };
  }
}

export function extractOAuthCode(input: string): string {
  const value = input.trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    return parsed.searchParams.get('code')?.trim() || value;
  } catch {
    return value;
  }
}
