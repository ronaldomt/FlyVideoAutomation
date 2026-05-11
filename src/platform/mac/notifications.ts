import { spawn } from 'node:child_process';
import type { Notifier } from '../notifications.js';

export class MacNotifier implements Notifier {
  async notify(title: string, message: string): Promise<void> {
    await new Promise<void>((resolve) => {
      const script = `display notification ${JSON.stringify(message)} with title ${JSON.stringify(title)}`;
      const child = spawn('osascript', ['-e', script], { stdio: 'ignore' });
      child.on('close', () => resolve());
      child.on('error', () => resolve());
    });
  }
}
