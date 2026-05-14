import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CALENDAR_EVENTS_READONLY_SCOPE, DRIVE_SCOPE, OAuthLoginRequiredError, UnsafeTokenPathError, assertOAuthReady, assertSafeTokenPath, isUsableOAuthToken, readOAuthClientSecrets, readOAuthToken, writeOAuthToken } from '../../src/drive/oauth.js';
import { tempDir } from '../test-utils.js';

describe('OAuth token lifecycle', () => {
  it('parses Google installed-app client secrets', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'client.json');
    await writeFile(file, JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret', redirect_uris: ['urn:ietf:wg:oauth:2.0:oob'] } }));
    await expect(readOAuthClientSecrets(file)).resolves.toEqual({ clientId: 'id', clientSecret: 'secret', redirectUri: 'urn:ietf:wg:oauth:2.0:oob' });
  });

  it('creates token parent directories and writes readable token data', async () => {
    const outside = await tempDir();
    const tokenPath = path.join(outside, 'nested', 'token.json');
    await writeOAuthToken(tokenPath, { refresh_token: 'refresh' }, path.join(outside, 'repo'));
    expect(isUsableOAuthToken(await readOAuthToken(tokenPath))).toBe(true);
  });

  it('rejects token writes inside the project directory', async () => {
    const repo = await tempDir();
    expect(() => assertSafeTokenPath(path.join(repo, 'token.json'), repo)).toThrow(UnsafeTokenPathError);
  });

  it('reports login required for missing OAuth token', async () => {
    const dir = await tempDir();
    await expect(readOAuthToken(path.join(dir, 'missing.json'))).rejects.toBeInstanceOf(OAuthLoginRequiredError);
    await expect(assertOAuthReady({ mode: 'oauth', profile: 'test', clientCredentialsPath: '/tmp/client.json', tokenPath: path.join(dir, 'missing.json') })).rejects.toBeInstanceOf(OAuthLoginRequiredError);
  });

  it('treats Drive-only OAuth tokens as needing re-consent for Calendar scope', () => {
    expect(isUsableOAuthToken({ refresh_token: 'refresh', scope: DRIVE_SCOPE }, [DRIVE_SCOPE, CALENDAR_EVENTS_READONLY_SCOPE])).toBe(false);
    expect(isUsableOAuthToken({ refresh_token: 'refresh', scope: `${DRIVE_SCOPE} ${CALENDAR_EVENTS_READONLY_SCOPE}` }, [DRIVE_SCOPE, CALENDAR_EVENTS_READONLY_SCOPE])).toBe(true);
  });
});
