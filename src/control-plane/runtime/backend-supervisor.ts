import { spawn, type ChildProcess } from 'node:child_process';
import type { Logger } from '../../logging/logger.js';
import { noopLogger } from '../../logging/logger.js';
import { checkRuntimeHealth, type RuntimeHealth } from './runtime-health.js';
import { CONTROL_PLANE_HEALTH_URL } from './control-plane-contract.js';
import { defaultRuntimeState, type RuntimeState } from './runtime-state.js';

export interface BackendSupervisorOptions {
  command: string;
  args?: string[];
  healthUrl?: string;
  maxRestarts?: number;
  logger?: Logger;
  now?: () => Date;
  spawnProcess?: (command: string, args: string[]) => ChildProcessLike;
  healthCheck?: (url: string) => Promise<RuntimeHealth>;
}

export interface ChildProcessLike {
  pid?: number;
  killed?: boolean;
  kill(signal?: NodeJS.Signals): boolean;
  unref?(): void;
}

export class BackendSupervisor {
  private child?: ChildProcessLike;
  private state: RuntimeState = defaultRuntimeState();
  private readonly logger: Logger;
  private readonly now: () => Date;

  constructor(private readonly options: BackendSupervisorOptions) {
    this.logger = options.logger ?? noopLogger;
    this.now = options.now ?? (() => new Date());
  }

  snapshot(): RuntimeState {
    return { ...this.state };
  }

  async start(): Promise<RuntimeState> {
    if (this.child && !this.child.killed) return this.snapshot();
    this.state = { ...this.state, status: 'starting', recoveryReason: undefined };
    this.child = (this.options.spawnProcess ?? defaultSpawn)(this.options.command, this.options.args ?? []);
    this.child.unref?.();
    this.state = { ...this.state, status: 'starting', pid: this.child.pid, startedAt: this.now().toISOString() };
    return this.snapshot();
  }

  async ensureHealthy(): Promise<RuntimeState> {
    if (!this.child || this.child.killed) await this.start();
    const health = await (this.options.healthCheck ?? ((url) => checkRuntimeHealth(url)))(this.options.healthUrl ?? CONTROL_PLANE_HEALTH_URL);
    if (health.healthy) {
      this.state = { ...this.state, status: 'healthy', lastHealthyAt: health.checkedAt, recoveryReason: undefined };
      return this.snapshot();
    }
    if (this.state.restartCount >= (this.options.maxRestarts ?? 3)) {
      this.state = { ...this.state, status: 'recovering', recoveryReason: health.message ?? 'backend health check failed' };
      return this.snapshot();
    }
    this.logger.warn('Backend unhealthy; restarting', { reason: health.message, statusCode: health.statusCode });
    await this.restart();
    return this.snapshot();
  }

  async restart(): Promise<RuntimeState> {
    this.child?.kill('SIGTERM');
    this.child = undefined;
    this.state = { ...this.state, status: 'starting', restartCount: this.state.restartCount + 1 };
    return this.start();
  }

  async stop(): Promise<RuntimeState> {
    this.child?.kill('SIGTERM');
    this.child = undefined;
    this.state = { ...this.state, status: 'stopped', pid: undefined };
    return this.snapshot();
  }
}

function defaultSpawn(command: string, args: string[]): ChildProcess {
  return spawn(command, args, { detached: true, stdio: 'ignore' });
}
