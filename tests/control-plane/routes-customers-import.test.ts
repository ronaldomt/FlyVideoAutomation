import { describe, expect, it } from 'vitest';
import { handleControlPlaneRequest } from '../../src/control-plane/api/server.js';
import { CustomerService } from '../../src/control-plane/services/customer-service.js';
import { detectionResult } from '../../src/core/source.js';
import { testConfig } from '../test-utils.js';

describe('customer prompt and import routes', () => {
  it('lists calendar customer choices for the UI prompt', async () => {
    const customerService = new CustomerService({
      config: testConfig('/tmp/fly-import-root'),
      calendar: { listEventsForDay: async () => [{ id: 'event-1', summary: 'Maria Silva - Tandem', start: { dateTime: '2026-05-13T09:00:00-03:00' } }] }
    });

    const response = await handleControlPlaneRequest({ method: 'GET', url: '/api/customers?date=2026-05-13' }, { jobService: {} as any, customerService });

    expect(response.status).toBe(200);
    expect((response.body as any).customers.choices[0].customerName).toBe('Maria Silva');
  });

  it('imports a detected source using the selected calendar event and prepared local customer folder', async () => {
    const config = testConfig('/tmp/fly-import-root');
    const customerService = new CustomerService({
      config,
      calendar: { listEventsForDay: async () => [{ id: 'event-1', summary: 'Maria Silva - Tandem', start: { dateTime: '2026-05-13T09:00:00-03:00' } }] }
    });
    const source = { id: 'card', rootPath: '/Volumes/GOPRO', label: 'GOPRO', mediaFolders: [], videos: [], platform: 'macos' };
    let receivedOptions: any;
    let kicked = false;

    const response = await handleControlPlaneRequest({ method: 'POST', url: '/api/import?sourceId=card&eventId=event-1&deleteSourceFiles=true' }, {
      jobService: {} as any,
      customerService,
      detectionService: { state: async () => ({ settings: { enabled: true, platform: 'darwin', updatedAt: '' }, capability: { supported: true, platform: 'darwin' }, lifecycle: { status: 'source_detected', updatedAt: '' }, sources: detectionResult([source as any]) }) } as any,
      operatorLoopService: { processSource: async (_source: any, options: any) => { receivedOptions = options; return { job: { id: 'job-1', status: 'queued' }, safeToRemove: true }; } } as any,
      uploadWorker: { kick: () => { kicked = true; } }
    });

    expect(response.status).toBe(200);
    expect(receivedOptions.customer.customerName).toBe('Maria Silva');
    expect(receivedOptions.customer.calendarEvent.eventId).toBe('event-1');
    expect(receivedOptions.localJobPath).toContain('TD_Maria Silva');
    expect(receivedOptions.queueUpload).toBe(true);
    expect(receivedOptions.deleteSourceFiles).toBe(true);
    expect(kicked).toBe(true);
  });

  it('requires an explicit source deletion decision before import', async () => {
    const source = { id: 'card', rootPath: '/Volumes/GOPRO', label: 'GOPRO', mediaFolders: [], videos: [], platform: 'macos' };
    const response = await handleControlPlaneRequest({ method: 'POST', url: '/api/import?sourceId=card&customerName=Maria' }, {
      jobService: {} as any,
      detectionService: { state: async () => ({ sources: detectionResult([source as any]) }) } as any,
      operatorLoopService: { processSource: async () => { throw new Error('should not import without delete decision'); } } as any
    });

    expect(response.status).toBe(400);
    expect((response.body as any).error).toContain('deleteSourceFiles decision is required');
  });
});
