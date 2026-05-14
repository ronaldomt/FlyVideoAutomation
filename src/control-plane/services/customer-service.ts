import type { CalendarClient } from '../../calendar/calendar-client.js';
import { eventsToCustomerChoices, type CustomerEventChoice } from '../../calendar/customer-events.js';
import { prepareCustomerJob, type PreparedCustomerJob } from '../../core/customer-job.js';
import type { AppConfig } from '../../config/config.js';

export interface CustomerChoicesState {
  choices: CustomerEventChoice[];
  issues: string[];
  date: string;
}

export class CustomerService {
  constructor(private readonly deps: { config: AppConfig; calendar: CalendarClient; now?: () => Date }) {}

  async choicesForDay(date = this.today()): Promise<CustomerChoicesState> {
    try {
      const events = await this.deps.calendar.listEventsForDay(new Date(`${date}T12:00:00.000Z`));
      return { choices: eventsToCustomerChoices(events), issues: [], date };
    } catch (error) {
      return { choices: [], issues: [error instanceof Error ? error.message : String(error)], date };
    }
  }

  async prepareSelection(input: { eventId?: string; customerName?: string; date?: string }): Promise<PreparedCustomerJob> {
    const date = input.date ?? this.today();
    if (input.eventId) {
      const state = await this.choicesForDay(date);
      const selected = state.choices.find((choice) => choice.id === input.eventId);
      if (!selected) throw new Error(`Calendar customer event not found: ${input.eventId}`);
      return prepareCustomerJob(this.deps.config, {
        customerName: selected.customerName,
        operatingDate: new Date(`${date}T12:00:00.000Z`),
        calendarEvent: { eventId: selected.id, summary: selected.summary, start: selected.start }
      });
    }
    if (!input.customerName?.trim()) throw new Error('Customer selection is required before processing media');
    return prepareCustomerJob(this.deps.config, { customerName: input.customerName, operatingDate: new Date(`${date}T12:00:00.000Z`) });
  }

  private today(): string {
    const now = this.deps.now ?? (() => new Date());
    return new Intl.DateTimeFormat('en-CA', { timeZone: this.deps.config.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now());
  }
}
