import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import type { GoogleAuthConfig } from '../config/config.js';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
export const CALENDAR_EVENTS_READONLY_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';
export const GOOGLE_OAUTH_SCOPES = [DRIVE_SCOPE, CALENDAR_EVENTS_READONLY_SCOPE] as const;

export class OAuthLoginRequiredError extends Error {
  constructor(readonly tokenPath?: string) {
    super(`OAuth login required${tokenPath ? `; run auth google to create token: ${tokenPath}` : ''}`);
    this.name = 'OAuthLoginRequiredError';
  }
}

export class UnsafeTokenPathError extends Error {
  constructor(tokenPath: string) {
    super(`Refusing to write OAuth token inside the project/repo directory: ${tokenPath}`);
    this.name = 'UnsafeTokenPathError';
  }
}

export interface OAuthClientSecrets {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface StoredOAuthToken {
  access_token?: string;
  refresh_token?: string;
  expiry_date?: number;
  scope?: string;
  token_type?: string;
  [key: string]: unknown;
}

export interface OAuthProvider {
  generateAuthUrl(secrets: OAuthClientSecrets, scopes: string[]): Promise<string>;
  exchangeCode(secrets: OAuthClientSecrets, code: string): Promise<StoredOAuthToken>;
}

export class GoogleOAuthProvider implements OAuthProvider {
  async makeClient(secrets: OAuthClientSecrets): Promise<any> {
    const { OAuth2Client } = await import('google-auth-library');
    return new OAuth2Client(secrets.clientId, secrets.clientSecret, secrets.redirectUri);
  }

  async generateAuthUrl(secrets: OAuthClientSecrets, scopes: string[]): Promise<string> {
    const client = await this.makeClient(secrets);
    return client.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: scopes });
  }

  async exchangeCode(secrets: OAuthClientSecrets, code: string): Promise<StoredOAuthToken> {
    const client = await this.makeClient(secrets);
    const response = await client.getToken(code);
    return response.tokens as StoredOAuthToken;
  }
}

export async function readOAuthClientSecrets(clientCredentialsPath: string): Promise<OAuthClientSecrets> {
  const raw = JSON.parse(await readFile(clientCredentialsPath, 'utf8')) as Record<string, any>;
  const source = raw.installed ?? raw.web ?? raw;
  const redirectUri = Array.isArray(source.redirect_uris) ? source.redirect_uris[0] : source.redirect_uri;
  if (!source.client_id || !source.client_secret || !redirectUri) {
    throw new Error(`OAuth client credentials are missing client_id, client_secret, or redirect_uris: ${clientCredentialsPath}`);
  }
  return { clientId: source.client_id, clientSecret: source.client_secret, redirectUri };
}

export async function readOAuthToken(tokenPath: string): Promise<StoredOAuthToken> {
  try {
    return JSON.parse(await readFile(tokenPath, 'utf8')) as StoredOAuthToken;
  } catch (error: any) {
    if (error?.code === 'ENOENT') throw new OAuthLoginRequiredError(tokenPath);
    throw error;
  }
}

export function isUsableOAuthToken(token: StoredOAuthToken, requiredScopes: readonly string[] = []): boolean {
  if (!Boolean(token.refresh_token || token.access_token)) return false;
  if (requiredScopes.length === 0) return true;
  if (!token.scope) return false;
  const granted = new Set(token.scope.split(/\s+/).filter(Boolean));
  return requiredScopes.every((scope) => granted.has(scope));
}

export async function assertOAuthReady(config: GoogleAuthConfig, requiredScopes: readonly string[] = GOOGLE_OAUTH_SCOPES): Promise<void> {
  if (config.mode !== 'oauth') return;
  if (!config.tokenPath) throw new OAuthLoginRequiredError();
  const token = await readOAuthToken(config.tokenPath);
  if (!isUsableOAuthToken(token, requiredScopes)) throw new OAuthLoginRequiredError(config.tokenPath);
}

export function assertSafeTokenPath(tokenPath: string, projectRoot = process.cwd()): void {
  const resolvedToken = path.resolve(tokenPath);
  const resolvedRoot = path.resolve(projectRoot);
  const relative = path.relative(resolvedRoot, resolvedToken);
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
    throw new UnsafeTokenPathError(resolvedToken);
  }
}

export async function writeOAuthToken(tokenPath: string, token: StoredOAuthToken, projectRoot = process.cwd()): Promise<void> {
  assertSafeTokenPath(tokenPath, projectRoot);
  await mkdir(path.dirname(tokenPath), { recursive: true });
  await writeFile(tokenPath, `${JSON.stringify(token, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
}

export async function promptForOAuthCode(authUrl: string): Promise<string> {
  output.write(`Open this URL in your browser and approve access:\n${authUrl}\n\n`);
  const rl = readline.createInterface({ input, output });
  try {
    return (await rl.question('Paste the authorization code here: ')).trim();
  } finally {
    rl.close();
  }
}
