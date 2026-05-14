import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { authCommand } from '../../src/cli/commands/auth.js';
import { normalizeConfig } from '../../src/config/config.js';
import { MemoryLogger } from '../../src/logging/logger.js';
import { tempDir } from '../test-utils.js';

async function oauthConfig(projectRoot?: string) {
  const root = await tempDir();
  const client = path.join(root, 'client.json');
  await writeFile(client, JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret', redirect_uris: ['urn:ietf:wg:oauth:2.0:oob'] } }));
  return normalizeConfig({
    localImportRoot: root,
    driveRootFolder: 'rootFolderId12345',
    googleAuth: { mode: 'oauth', clientCredentialsPath: client, tokenPath: path.join(root, 'tokens', 'oauth-token.json') }
  });
}

describe('authCommand', () => {
  it('runs mocked OAuth consent flow and stores token outside the repo', async () => {
    const projectRoot = await tempDir();
    const config = await oauthConfig(projectRoot);
    const logger = new MemoryLogger();
    const code = await authCommand(['google'], {
      config,
      logger,
      projectRoot,
      provider: {
        generateAuthUrl: async () => 'https://auth.test/consent',
        exchangeCode: async (_secrets, consentCode) => ({ refresh_token: `refresh-${consentCode}`, scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events.readonly' })
      },
      promptForCode: async (authUrl) => {
        expect(authUrl).toBe('https://auth.test/consent');
        return 'abc';
      }
    });
    expect(code).toBe(0);
    expect(JSON.parse(await readFile(config.googleAuth.tokenPath!, 'utf8')).refresh_token).toBe('refresh-abc');
    expect(logger.contains('info', 'OAuth token saved')).toBe(true);
  });

  it('reports already authenticated when a usable token exists', async () => {
    const projectRoot = await tempDir();
    const config = await oauthConfig(projectRoot);
    await mkdir(path.dirname(config.googleAuth.tokenPath!), { recursive: true });
    await writeFile(config.googleAuth.tokenPath!, JSON.stringify({ refresh_token: 'existing', scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events.readonly' }));
    const logger = new MemoryLogger();
    const code = await authCommand(['google'], { config, logger, projectRoot, provider: { generateAuthUrl: async () => { throw new Error('should not run'); }, exchangeCode: async () => ({}) } });
    expect(code).toBe(0);
    expect(logger.contains('info', 'already authenticated')).toBe(true);
  });

  it('does not write a partial token when exchange fails', async () => {
    const projectRoot = await tempDir();
    const config = await oauthConfig(projectRoot);
    const logger = new MemoryLogger();
    const code = await authCommand(['google'], {
      config,
      logger,
      projectRoot,
      provider: { generateAuthUrl: async () => 'url', exchangeCode: async () => { throw new Error('denied'); } },
      promptForCode: async () => 'bad'
    });
    expect(code).toBe(1);
    await expect(readFile(config.googleAuth.tokenPath!, 'utf8')).rejects.toThrow();
    expect(logger.contains('error', 'OAuth login failed')).toBe(true);
  });

  it('rejects token path inside repo or committed config area', async () => {
    const repo = await tempDir();
    const root = await tempDir();
    const client = path.join(root, 'client.json');
    await writeFile(client, JSON.stringify({ installed: { client_id: 'id', client_secret: 'secret', redirect_uris: ['urn:ietf:wg:oauth:2.0:oob'] } }));
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: client, tokenPath: path.join(repo, 'oauth-token.json') } });
    const code = await authCommand(['google'], { config, logger: new MemoryLogger(), projectRoot: repo, provider: { generateAuthUrl: async () => 'url', exchangeCode: async () => ({ refresh_token: 'secret' }) }, promptForCode: async () => 'code' });
    expect(code).toBe(1);
  });
});

it('defaults to google auth when only --config is provided', async () => {
  const projectRoot = await tempDir();
  const config = await oauthConfig(projectRoot);
  const logger = new MemoryLogger();
  const code = await authCommand(['--config', 'config.json'], {
    config,
    logger,
    projectRoot,
    provider: { generateAuthUrl: async () => 'url', exchangeCode: async () => ({ refresh_token: 'refresh', scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/calendar.events.readonly' }) },
    promptForCode: async () => 'code'
  });
  expect(code).toBe(0);
});
