export interface CalendarEventInput {
  id?: string;
  summary?: string | null;
  status?: string | null;
  start?: { dateTime?: string | null; date?: string | null } | null;
}

export interface CustomerEventChoice {
  id: string;
  customerName: string;
  summary: string;
  start?: string;
}

const SEPARATORS = /\s+(?:-|–|—|\||\/)\s+|\s*;\s*|\s*,\s*/;

export function customerNameFromSummary(summary: string): string {
  const cleaned = summary.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const [first] = cleaned.split(SEPARATORS).map((part) => part.trim()).filter(Boolean);
  return first || cleaned;
}

export function eventToCustomerChoice(event: CalendarEventInput, index = 0): CustomerEventChoice | null {
  if (event.status === 'cancelled') return null;
  const summary = (event.summary ?? '').replace(/\s+/g, ' ').trim();
  const customerName = customerNameFromSummary(summary);
  if (!customerName) return null;
  const start = event.start?.dateTime ?? event.start?.date ?? undefined;
  return {
    id: event.id ?? `event-${index + 1}`,
    customerName,
    summary,
    start
  };
}

export function eventsToCustomerChoices(events: CalendarEventInput[]): CustomerEventChoice[] {
  return events.map(eventToCustomerChoice).filter((choice): choice is CustomerEventChoice => Boolean(choice));
}
