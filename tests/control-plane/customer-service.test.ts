import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CustomerService } from '../../src/control-plane/services/customer-service.js';
import { testConfig } from '../test-utils.js';

describe('CustomerService', () => {
  it('turns calendar events into customer choices and prepared local folders', async () => {
    const config = testConfig('/tmp/fly-import-root');
    const service = new CustomerService({
      config,
      now: () => new Date('2026-05-13T12:00:00.000Z'),
      calendar: { listEventsForDay: async () => [{ id: 'event-1', summary: 'Maria Silva - Tandem', start: { dateTime: '2026-05-13T09:00:00-03:00' } }] }
    });

    const choices = await service.choicesForDay('2026-05-13');
    const prepared = await service.prepareSelection({ eventId: 'event-1', date: '2026-05-13' });

    expect(choices.choices.map((choice) => choice.customerName)).toEqual(['Maria Silva']);
    expect(prepared.customer.calendarEvent?.eventId).toBe('event-1');
    expect(prepared.localJobPath).toBe(path.join('/tmp/fly-import-root', 'TD_Maria Silva'));
  });
});
