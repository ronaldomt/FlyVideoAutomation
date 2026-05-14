import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { handleControlPlaneRequest } from '../../src/control-plane/api/server.js';
import { AuthService } from '../../src/control-plane/services/auth-service.js';
import { normalizeConfig } from '../../src/config/config.js';
import { tempDir } from '../test-utils.js';

async function configForOAuth(projectRoot: string) {
  const root = await tempDir('fly-auth-route-');
  const clientCredentialsPath = path.join(root, 'client.json');
  const tokenPath = path.join(root, 'tokens', 'oauth-token.json');
  await writeFile(clientCredentialsPath, JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret', redirect_uris: ['http://localhost'] } }));
  return normalizeConfig({
    localImportRoot: root,
    driveRootFolder: 'rootFolderId12345',
    googleAuth: { mode: 'oauth', clientCredentialsPath, tokenPath }
  }, path.join(projectRoot, 'config.json'));
}

describe('auth routes', () => {
  it('generates an OAuth consent URL and completes token exchange from UI-provided code', async () => {
    const projectRoot = await tempDir('fly-auth-project-');
    const config = await configForOAuth(projectRoot);
    const authService = new AuthService(config, {
      projectRoot,
      provider: {
        generateAuthUrl: async (_secrets, scopes) => {
          expect(scopes).toContain('https://www.googleapis.com/auth/drive');
          expect(scopes).toContain('https://www.googleapis.com/auth/calendar.events.readonly');
          return 'https://accounts.google.test/consent';
        },
        exchangeCode: async (_secrets, code) => ({ refresh_token: `refresh-${code}`, scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events.readonly' })
      }
    });
    const deps = { jobService: {} as any, authService };

    const start = await handleControlPlaneRequest({ method: 'POST', url: '/api/auth' }, deps);
    expect(start.status).toBe(200);
    expect((start.body as any).action).toBe('open_oauth_url');
    expect((start.body as any).authUrl).toBe('https://accounts.google.test/consent');

    const complete = await handleControlPlaneRequest({ method: 'POST', url: '/api/auth?action=complete&code=abc123' }, deps);
    expect(complete.status).toBe(200);
    expect((complete.body as any).auth.authenticated).toBe(true);
    expect(JSON.parse(await readFile(config.googleAuth.tokenPath!, 'utf8')).refresh_token).toBe('refresh-abc123');
  });

  it('accepts a pasted OAuth redirect URL and extracts the code for token exchange', async () => {
    const projectRoot = await tempDir('fly-auth-url-project-');
    const config = await configForOAuth(projectRoot);
    const exchangedCodes: string[] = [];
    const authService = new AuthService(config, {
      projectRoot,
      provider: {
        generateAuthUrl: async () => 'https://accounts.google.test/consent',
        exchangeCode: async (_secrets, code) => {
          exchangedCodes.push(code);
          return { refresh_token: `refresh-${code}`, scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events.readonly' };
        }
      }
    });

    const pastedRedirect = encodeURIComponent('http://localhost/?code=redirect-code-123&scope=https%3A%2F%2Fwww.googleapis.com%2Fauth%2Fdrive');
    const complete = await handleControlPlaneRequest({ method: 'POST', url: `/api/auth?action=complete&code=${pastedRedirect}` }, { jobService: {} as any, authService });

    expect(complete.status).toBe(200);
    expect(exchangedCodes).toEqual(['redirect-code-123']);
    expect(JSON.parse(await readFile(config.googleAuth.tokenPath!, 'utf8')).refresh_token).toBe('refresh-redirect-code-123');
  });

  it('does not expose OAuth URL generation when OAuth settings are incomplete', async () => {
    const root = await tempDir('fly-auth-missing-');
    await mkdir(root, { recursive: true });
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth' } });
    const response = await handleControlPlaneRequest({ method: 'POST', url: '/api/auth' }, { jobService: {} as any, authService: new AuthService(config) });
    expect(response.status).toBe(200);
    expect((response.body as any).action).toBe('manual_command');
    expect((response.body as any).message).toContain('OAuth client credentials path or token path is missing');
  });
});
