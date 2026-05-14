import { describe, expect, it } from 'vitest';
import { customerNameFromSummary, eventsToCustomerChoices } from '../../src/calendar/customer-events.js';

describe('customer event parsing', () => {
  it('extracts a name from mixed tandem calendar title formats', () => {
    expect(customerNameFromSummary('Maria Silva - 11999999999 - 32 - 70kg - HC')).toBe('Maria Silva');
    expect(customerNameFromSummary('João Souza')).toBe('João Souza');
    expect(customerNameFromSummary('Ana Pereira | WhatsApp | VIP')).toBe('Ana Pereira');
  });

  it('preserves raw context for duplicate parsed names', () => {
    const choices = eventsToCustomerChoices([
      { id: 'a', summary: 'Maria Silva - HC', start: { dateTime: '2026-05-11T09:00:00-03:00' } },
      { id: 'b', summary: 'Maria Silva - AFF', start: { dateTime: '2026-05-11T11:00:00-03:00' } },
      { id: 'c', summary: 'Cancelled', status: 'cancelled' }
    ]);
    expect(choices).toHaveLength(2);
    expect(choices.map((choice) => choice.customerName)).toEqual(['Maria Silva', 'Maria Silva']);
    expect(choices[1].summary).toContain('AFF');
  });
});
