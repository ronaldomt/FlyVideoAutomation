import { describe, expect, it, vi } from 'vitest';
import { WatchCoordinator } from '../../src/platform/watcher.js';
import { MemoryLogger } from '../../src/logging/logger.js';

describe('WatchCoordinator', () => {
  it('pauses and does not process when multiple sources are detected', async () => {
    const logger = new MemoryLogger();
    let processed = 0;
    const detector = { detectSources: async () => ({ kind: 'multiple', sources: [{ id: '1' }, { id: '2' }], issues: [] }) } as any;
    await new WatchCoordinator({ detector, processor: { processSource: async () => { processed += 1; return null; } } as any, debounceMs: 1, logger }).scanNow();
    expect(processed).toBe(0);
    expect(logger.contains('warn', 'Multiple valid media sources')).toBe(true);
  });

  it('invokes processor once for a valid source and ignores overlapping duplicate events', async () => {
    let processed = 0;
    let resolve!: () => void;
    const blocker = new Promise<void>((r) => { resolve = r; });
    const source = { id: 'card', label: 'card', rootPath: '/card', mediaFolders: [], videos: [] };
    const coordinator = new WatchCoordinator({ detector: { detectSources: async () => ({ kind: 'one', sources: [source], issues: [] }) } as any, processor: { processSource: async () => { processed += 1; await blocker; return null; } } as any, debounceMs: 1 });
    const first = coordinator.scanNow();
    const second = coordinator.scanNow();
    await new Promise((r) => setTimeout(r, 10));
    expect(processed).toBe(1);
    resolve();
    await Promise.all([first, second]);
  });

  it('passes prepared customer options before processing a single source', async () => {
    let customerName = '';
    const source = { id: 'card', label: 'card', rootPath: '/card', mediaFolders: [], videos: [] };
    const coordinator = new WatchCoordinator({
      detector: { detectSources: async () => ({ kind: 'one', sources: [source], issues: [] }) } as any,
      processor: { processSource: async (_source: any, options: any) => { customerName = options.customer.customerName; return null; } } as any,
      prepareProcessOptions: async () => ({ customer: { customerName: 'Maria Silva', customerFolderName: 'TD_Maria Silva', operatingDate: '2026-05-11T12:00:00Z' }, localJobPath: '/tmp/TD_Maria Silva' }),
      debounceMs: 1
    });
    await coordinator.scanNow();
    expect(customerName).toBe('Maria Silva');
  });

  it('does not process when customer preparation returns null', async () => {
    let processed = 0;
    const logger = new MemoryLogger();
    const source = { id: 'card', label: 'card', rootPath: '/card', mediaFolders: [], videos: [] };
    const coordinator = new WatchCoordinator({
      detector: { detectSources: async () => ({ kind: 'one', sources: [source], issues: [] }) } as any,
      processor: { processSource: async () => { processed += 1; return null; } } as any,
      prepareProcessOptions: async () => null,
      debounceMs: 1,
      logger
    });
    await coordinator.scanNow();
    expect(processed).toBe(0);
    expect(logger.contains('warn', 'Customer selection cancelled')).toBe(true);
  });
});
