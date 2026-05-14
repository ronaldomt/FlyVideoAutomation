import type { Processor } from '../core/processor.js';
import type { ProcessSourceOptions } from '../core/processor.js';
import type { Logger } from '../logging/logger.js';
import { noopLogger } from '../logging/logger.js';
import type { SourceDetector } from './source-detector.js';
import type { Notifier } from './notifications.js';
import { NoopNotifier } from './notifications.js';

export interface WatchCoordinatorOptions {
  detector: SourceDetector;
  processor: Pick<Processor, 'processSource'>;
  prepareProcessOptions?: () => Promise<ProcessSourceOptions | null>;
  debounceMs: number;
  logger?: Logger;
  notifier?: Notifier;
}

export class WatchCoordinator {
  private timer?: NodeJS.Timeout;
  private readonly processing = new Set<string>();
  private readonly logger: Logger;
  private readonly notifier: Notifier;

  constructor(private readonly options: WatchCoordinatorOptions) {
    this.logger = options.logger ?? noopLogger;
    this.notifier = options.notifier ?? new NoopNotifier();
  }

  triggerScan(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.scanNow(), this.options.debounceMs);
  }

  async scanNow(): Promise<void> {
    const result = await this.options.detector.detectSources();
    if (result.kind === 'none') {
      this.logger.info('Waiting for a valid GoPro or SD media source');
      return;
    }
    if (result.kind === 'multiple') {
      this.logger.warn('Multiple valid media sources detected; operator choice required', { count: result.sources.length });
      await this.notifier.notify('FLY Video Automation', 'Multiple media sources detected. Choose one manually with process --source.');
      return;
    }
    const source = result.sources[0];
    if (this.processing.has(source.id)) {
      this.logger.info('Source is already processing; duplicate event ignored', { source: source.label });
      return;
    }
    this.processing.add(source.id);
    try {
      this.logger.info('Media source detected; starting processor', { source: source.label });
      const processOptions = this.options.prepareProcessOptions ? await this.options.prepareProcessOptions() : {};
      if (!processOptions) {
        this.logger.warn('Customer selection cancelled; processing stopped before copy');
        return;
      }
      await this.options.processor.processSource(source, processOptions);
    } catch (error) {
      this.logger.error('Watcher processing failed before completion', { error: error instanceof Error ? error.message : String(error) });
    } finally {
      this.processing.delete(source.id);
    }
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
  }
}
