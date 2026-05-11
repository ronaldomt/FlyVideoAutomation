import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig, normalizeConfig, validateConfigPaths } from '../../src/config/config.js';
import { tempDir } from '../test-utils.js';

describe('auth config', () => {
  it('normalizes OAuth mode with client credentials and token paths', async () => {
    const root = await tempDir();
    const config = normalizeConfig({
      localImportRoot: root,
      driveRootFolder: 'rootFolderId12345',
      googleAuth: { mode: 'oauth', profile: 'dz', clientCredentialsPath: '~/.config/fly-video/client.json', tokenPath: '~/.config/fly-video/token.json' }
    });
    expect(config.googleAuth.mode).toBe('oauth');
    expect(config.googleAuth.clientCredentialsPath).toContain('.config/fly-video/client.json');
    expect(config.googleAuth.tokenPath).toContain('.config/fly-video/token.json');
  });

  it('preserves existing service-account config shape by default', async () => {
    const root = await tempDir();
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { profile: 'fly-video', credentialsPath: '/tmp/key.json' } });
    expect(config.googleAuth.mode).toBe('service_account');
    expect(config.googleAuth.credentialsPath).toBe('/tmp/key.json');
  });

  it('allows OAuth config to validate before token exists but requires readable client credentials', async () => {
    const root = await tempDir();
    const client = path.join(root, 'oauth-client.json');
    await writeFile(client, JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret', redirect_uris: ['urn:ietf:wg:oauth:2.0:oob'] } }));
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: client, tokenPath: path.join(root, 'missing-token.json') } });
    await expect(validateConfigPaths(config)).resolves.toBeUndefined();
  });

  it('fails service-account mode with unreadable key file', async () => {
    const root = await tempDir();
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'service_account', credentialsPath: path.join(root, 'missing.json') } });
    await expect(validateConfigPaths(config)).rejects.toThrow('service-account credentials file is not readable');
  });

  it('committed config example does not embed token or service-account secret values', async () => {
    const example = await readFile('src/config/config.example.json', 'utf8');
    expect(example).not.toContain('refresh_token');
    expect(example).not.toContain('private_key');
    expect(example).toContain('tokenPath');
  });
});
