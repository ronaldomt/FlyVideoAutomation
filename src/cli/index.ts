#!/usr/bin/env node
import { ConsoleLogger } from '../logging/logger.js';
import { authCommand } from './commands/auth.js';
import { doctorCommand } from './commands/doctor.js';
import { processCommand } from './commands/process.js';
import { retryCommand } from './commands/retry.js';
import { watchCommand } from './commands/watch.js';
import { startControlPlaneBackend } from '../control-plane/runtime/control-plane-backend.js';

export async function runCli(argv = process.argv.slice(2)): Promise<number> {
  const logger = new ConsoleLogger();
  const [command, ...args] = argv;
  if (!command || command === '--help' || command === '-h') {
    logger.info('Usage: fly-video <auth|doctor|process|watch|retry|control-plane> [--config config.json]');
    return 0;
  }
  if (command === 'auth' || command === 'login') return authCommand(args, { configPath: readOption(args, '--config'), logger });
  if (command === 'doctor') return doctorCommand({ configPath: readOption(args, '--config'), logger });
  if (command === 'process') return processCommand(args, { logger });
  if (command === 'retry') return retryCommand(args, { logger });
  if (command === 'watch') return watchCommand(args, { logger });
  if (command === 'control-plane') {
    await startControlPlaneBackend({ configPath: readOption(args, '--config'), logger });
    return new Promise(() => undefined);
  }
  logger.error(`Unknown command: ${command}`);
  return 1;
}

function readOption(args: string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runCli().then((code) => process.exit(code)).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
