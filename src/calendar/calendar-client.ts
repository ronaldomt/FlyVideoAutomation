import type { AppConfig } from '../config/config.js';
import { createGoogleApiAuth } from '../google/auth.js';
import type { CalendarEventInput } from './customer-events.js';

export interface CalendarClient {
  listEventsForDay(date: Date): Promise<CalendarEventInput[]>;
}

export class GoogleCalendarClient implements CalendarClient {
  constructor(private readonly config: AppConfig) {}

  async listEventsForDay(date: Date): Promise<CalendarEventInput[]> {
    const { google } = await import('googleapis');
    const auth = await createGoogleApiAuth(this.config);
    const calendar = google.calendar({ version: 'v3', auth });
    const { timeMin, timeMax } = calendarDayBounds(date, this.config.timezone);
    const events: CalendarEventInput[] = [];
    let pageToken: string | undefined;
    do {
      const response = await calendar.events.list({
        calendarId: this.config.calendar.calendarId,
        timeMin,
        timeMax,
        timeZone: this.config.timezone,
        singleEvents: true,
        orderBy: 'startTime',
        pageToken
      });
      events.push(...((response.data.items ?? []) as CalendarEventInput[]).filter((event) => event.status !== 'cancelled'));
      pageToken = response.data.nextPageToken ?? undefined;
    } while (pageToken);
    return events;
  }
}

export function calendarDayBounds(date: Date, timezone: string): { timeMin: string; timeMax: string } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const day = Number(parts.find((part) => part.type === 'day')?.value);
  const start = zonedLocalToUtc(year, month, day, 0, 0, timezone);
  const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
  const nextParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(nextDay);
  const end = zonedLocalToUtc(
    Number(nextParts.find((part) => part.type === 'year')?.value),
    Number(nextParts.find((part) => part.type === 'month')?.value),
    Number(nextParts.find((part) => part.type === 'day')?.value),
    0,
    0,
    timezone
  );
  return { timeMin: start.toISOString(), timeMax: end.toISOString() };
}

function zonedLocalToUtc(year: number, month: number, day: number, hour: number, minute: number, timezone: string): Date {
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const offsetMinutes = timeZoneOffsetMinutes(timezone, utcGuess);
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - offsetMinutes * 60_000);
}

function timeZoneOffsetMinutes(timezone: string, date: Date): number {
  const formatter = new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'shortOffset' });
  const value = formatter.formatToParts(date).find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';
  const match = value.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
  if (!match) return 0;
  const sign = match[1] === '-' ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
}
