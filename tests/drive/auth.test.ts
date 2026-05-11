import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createGoogleApiAuth, UnknownGoogleAuthModeError } from '../../src/drive/auth.js';
import { normalizeConfig } from '../../src/config/config.js';
import { OAuthLoginRequiredError } from '../../src/drive/oauth.js';
import { tempDir } from '../test-utils.js';

describe('Drive auth provider selection', () => {
  it('creates OAuth auth client when token exists', async () => {
    const root = await tempDir();
    const client = path.join(root, 'client.json');
    const token = path.join(root, 'token.json');
    await writeFile(client, JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret', redirect_uris: ['urn:ietf:wg:oauth:2.0:oob'] } }));
    await writeFile(token, JSON.stringify({ refresh_token: 'refresh' }));
    const auth = await createGoogleApiAuth(normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: client, tokenPath: token } }));
    expect(auth.credentials.refresh_token).toBe('refresh');
  });

  it('creates service-account auth for service account mode', async () => {
    const root = await tempDir();
    const key = path.join(root, 'key.json');
    await writeFile(key, '{}');
    const auth = await createGoogleApiAuth(normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'service_account', credentialsPath: key } }));
    expect(auth).toBeTruthy();
  });

  it('fails OAuth mode with missing token using login-required error', async () => {
    const root = await tempDir();
    const client = path.join(root, 'client.json');
    await writeFile(client, JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret', redirect_uris: ['urn:ietf:wg:oauth:2.0:oob'] } }));
    await expect(createGoogleApiAuth(normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: client, tokenPath: path.join(root, 'missing.json') } }))).rejects.toBeInstanceOf(OAuthLoginRequiredError);
  });

  it('fails fast for unknown auth mode', async () => {
    const root = await tempDir();
    const config: any = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: '/tmp/client', tokenPath: '/tmp/token' } });
    config.googleAuth.mode = 'mystery';
    await expect(createGoogleApiAuth(config)).rejects.toBeInstanceOf(UnknownGoogleAuthModeError);
  });
});
