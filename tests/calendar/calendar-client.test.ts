import { describe, expect, it } from 'vitest';
import { calendarDayBounds } from '../../src/calendar/calendar-client.js';

describe('calendar day bounds', () => {
  it('builds jump-day bounds in the configured timezone', () => {
    const bounds = calendarDayBounds(new Date('2026-05-11T15:00:00Z'), 'America/Sao_Paulo');
    expect(bounds.timeMin).toBe('2026-05-11T03:00:00.000Z');
    expect(bounds.timeMax).toBe('2026-05-12T03:00:00.000Z');
  });
});
