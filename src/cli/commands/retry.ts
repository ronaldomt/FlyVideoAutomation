import { access } from 'node:fs/promises';
import { FileStore } from '../../state/file-store.js';
import { createEmptyLedger, Ledger } from '../../core/ledger.js';
import { Processor } from '../../core/processor.js';
import { FrameExtractor } from '../../media/frame-extractor.js';
import { createGoogleDriveClient } from '../../drive/auth.js';
import { GoogleDriveWorkflow } from '../../drive/workflow.js';
import { loadConfig, type AppConfig } from '../../config/config.js';
import type { Logger } from '../../logging/logger.js';
import { OAuthLoginRequiredError, assertOAuthReady } from '../../drive/oauth.js';
import { readOption } from './process.js';

export async function retryCommand(args: string[], deps: { config?: AppConfig; logger: Logger; processor?: Pick<Processor, 'retryJob'>; ledger?: Ledger; load?: (path?: string) => Promise<AppConfig>; authReadyCheck?: (config: AppConfig) => Promise<void> }): Promise<number> {
  const config = deps.config ?? await (deps.load ?? loadConfig)(readOption(args, '--config'));
  const ledger = deps.ledger ?? new Ledger(new FileStore(config.statePath, createEmptyLedger));
  const jobId = readOption(args, '--job');
  const job = await ledger.retryJob(jobId);
  if (!job) {
    deps.logger.info('No failed or pending jobs found for retry');
    return 0;
  }
  try {
    await access(job.localJobPath);
  } catch {
    deps.logger.error('Retry requested but local job folder is missing; manual review needed', { jobId: job.id, localJobPath: job.localJobPath });
    await ledger.markFailed(job.id, 'pending_retry', new Error('local job folder missing'));
    return 1;
  }

  try {
    await (deps.authReadyCheck ?? ((appConfig: AppConfig) => assertOAuthReady(appConfig.googleAuth)))(config);
  } catch (error) {
    if (error instanceof OAuthLoginRequiredError) {
      deps.logger.error('OAuth login required before retry. Run: npm run start -- auth google', { tokenPath: error.tokenPath });
      return 1;
    }
    throw error;
  }

  let processor: Pick<Processor, 'retryJob'>;
  try {
    processor = deps.processor ?? new Processor({ config, ledger, extractor: new FrameExtractor(), drive: new GoogleDriveWorkflow(await createGoogleDriveClient(config)), logger: deps.logger });
  } catch (error) {
    deps.logger.error(`Retry setup failed: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
  await processor.retryJob(job);
  return 0;
}
