import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import type { CustomerEventChoice } from '../calendar/customer-events.js';

export interface CustomerSelector {
  selectCustomer(choices: CustomerEventChoice[]): Promise<CustomerEventChoice | null>;
}

export class TerminalCustomerSelector implements CustomerSelector {
  async selectCustomer(choices: CustomerEventChoice[]): Promise<CustomerEventChoice | null> {
    if (choices.length === 0) return null;
    output.write('\nSelect customer for this media dump:\n');
    choices.forEach((choice, index) => {
      const context = [choice.start, choice.summary].filter(Boolean).join(' — ');
      output.write(`${index + 1}. ${choice.customerName}${context ? ` (${context})` : ''}\n`);
    });
    const rl = readline.createInterface({ input, output });
    try {
      const answer = (await rl.question('Customer number (blank to cancel): ')).trim();
      if (!answer) return null;
      const index = Number(answer);
      if (!Number.isInteger(index) || index < 1 || index > choices.length) return null;
      return choices[index - 1];
    } finally {
      rl.close();
    }
  }
}
