import type { UploadQueue } from './upload-queue.js';
import type { Logger } from '../../logging/logger.js';
import { noopLogger } from '../../logging/logger.js';

export class BackgroundUploadWorker {
  private running = false;
  private requested = false;
  private idleWaiters: Array<() => void> = [];
  private readonly logger: Logger;

  constructor(private readonly queue: UploadQueue, logger: Logger = noopLogger) {
    this.logger = logger;
  }

  kick(): void {
    this.requested = true;
    if (this.running) return;
    this.running = true;
    void this.loop();
  }

  async waitForIdle(): Promise<void> {
    if (!this.running && !this.requested) return;
    await new Promise<void>((resolve) => this.idleWaiters.push(resolve));
  }

  private async loop(): Promise<void> {
    try {
      while (this.requested) {
        this.requested = false;
        await this.queue.drain();
      }
    } catch (error) {
      this.logger.error('Background upload worker failed', { error: error instanceof Error ? error.message : String(error) });
    } finally {
      this.running = false;
      const waiters = this.idleWaiters.splice(0);
      for (const resolve of waiters) resolve();
      if (this.requested) this.kick();
    }
  }
}
