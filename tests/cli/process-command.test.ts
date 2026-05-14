import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizeConfig } from '../../src/config/config.js';
import { doctorCommand } from '../../src/cli/commands/doctor.js';
import { processCommand } from '../../src/cli/commands/process.js';
import { MemoryLogger } from '../../src/logging/logger.js';
import { tempDir } from '../test-utils.js';

describe('config and CLI commands', () => {
  it('loads normalized config values from a complete config', async () => {
    const root = await tempDir();
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'https://drive.google.com/drive/folders/abc123DEF456', timezone: 'America/Sao_Paulo', ffmpegPath: '/opt/ffmpeg' });
    expect(config.localImportRoot).toBe(root);
    expect(config.driveRootFolderId).toBe('abc123DEF456');
    expect(config.timezone).toBe('America/Sao_Paulo');
    expect(config.ffmpegPath).toBe('/opt/ffmpeg');
    expect(config.calendar.calendarId).toBe('primary');
    expect(config.uploadLog.driveFileName).toBe('fly-video-upload-log.csv');
  });

  it('doctor reports missing config without trying to process media', async () => {
    const logger = new MemoryLogger();
    const code = await doctorCommand({ logger, load: async () => { throw new Error('Config file not found'); } });
    expect(code).toBe(1);
    expect(logger.contains('error', 'Config check failed')).toBe(true);
  });

  it('doctor reports missing ffmpeg dependency', async () => {
    const root = await tempDir();
    const logger = new MemoryLogger();
    const code = await doctorCommand({ logger, load: async () => normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345' }), ffmpegCheck: async () => false });
    expect(code).toBe(1);
    expect(logger.contains('error', 'FFmpeg not found')).toBe(true);
  });

  it('process command invokes shared processor for one detected source', async () => {
    const logger = new MemoryLogger();
    let called = 0;
    const detector = { detectSources: async () => ({ kind: 'one', sources: [{ id: 's1', rootPath: '/source', label: 'source', mediaFolders: [], videos: [] }], issues: [] }) };
    const code = await processCommand([], {
      logger,
      detector,
      processor: { processSource: async (_source: any, options: any) => { called += 1; expect(options.customer.customerName).toBe('Maria Silva'); return null; } } as any,
      config: normalizeConfig({ localImportRoot: await tempDir(), driveRootFolder: 'rootFolderId12345' }),
      calendar: { listEventsForDay: async () => [{ id: 'evt-1', summary: 'Maria Silva - WhatsApp - HC', start: { dateTime: '2026-05-11T09:00:00-03:00' } }] },
      selector: { selectCustomer: async (choices) => choices[0] }
    });
    expect(code).toBe(0);
    expect(called).toBe(1);
  });

  it('stops before processing when no Calendar customer choices exist', async () => {
    const logger = new MemoryLogger();
    let called = 0;
    const detector = { detectSources: async () => ({ kind: 'one', sources: [{ id: 's1', rootPath: '/source', label: 'source', mediaFolders: [], videos: [] }], issues: [] }) };
    const code = await processCommand([], {
      logger,
      detector,
      processor: { processSource: async () => { called += 1; return null; } } as any,
      config: normalizeConfig({ localImportRoot: await tempDir(), driveRootFolder: 'rootFolderId12345' }),
      calendar: { listEventsForDay: async () => [] },
      selector: { selectCustomer: async () => { throw new Error('should not select'); } }
    });
    expect(code).toBe(2);
    expect(called).toBe(0);
    expect(logger.contains('warn', 'No Calendar customer events')).toBe(true);
  });

  it('stops before processing when the operator cancels customer selection', async () => {
    const logger = new MemoryLogger();
    let called = 0;
    const detector = { detectSources: async () => ({ kind: 'one', sources: [{ id: 's1', rootPath: '/source', label: 'source', mediaFolders: [], videos: [] }], issues: [] }) };
    const code = await processCommand([], {
      logger,
      detector,
      processor: { processSource: async () => { called += 1; return null; } } as any,
      config: normalizeConfig({ localImportRoot: await tempDir(), driveRootFolder: 'rootFolderId12345' }),
      calendar: { listEventsForDay: async () => [{ id: 'evt-1', summary: 'Maria Silva' }] },
      selector: { selectCustomer: async () => null }
    });
    expect(code).toBe(2);
    expect(called).toBe(0);
    expect(logger.contains('warn', 'Customer selection cancelled')).toBe(true);
  });
});

describe('doctor auth readiness output', () => {
  it('reports OAuth ready when token exists', async () => {
    const root = await tempDir();
    const logger = new MemoryLogger();
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: '/tmp/client.json', tokenPath: '/tmp/token.json' } });
    const code = await doctorCommand({ logger, load: async () => config, ffmpegCheck: async () => true, authReadyCheck: async () => undefined });
    expect(code).toBe(0);
    expect(logger.contains('info', 'OAuth ready')).toBe(true);
  });

  it('reports OAuth login required without treating config as broken', async () => {
    const root = await tempDir();
    const logger = new MemoryLogger();
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'oauth', clientCredentialsPath: '/tmp/client.json', tokenPath: '/tmp/token.json' } });
    const code = await doctorCommand({ logger, load: async () => config, ffmpegCheck: async () => true });
    expect(code).toBe(0);
    expect(logger.contains('warn', 'OAuth login required')).toBe(true);
  });

  it('reports service-account mode when configured', async () => {
    const root = await tempDir();
    const logger = new MemoryLogger();
    const config = normalizeConfig({ localImportRoot: root, driveRootFolder: 'rootFolderId12345', googleAuth: { mode: 'service_account', credentialsPath: '/tmp/key.json' } });
    const code = await doctorCommand({ logger, load: async () => config, ffmpegCheck: async () => true });
    expect(code).toBe(0);
    expect(logger.contains('info', 'Service-account auth configured')).toBe(true);
  });
});
