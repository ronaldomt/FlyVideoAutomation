export type RuntimeHealthStatus = 'stopped' | 'starting' | 'healthy' | 'unhealthy' | 'recovering';

export interface RuntimeState {
  status: RuntimeHealthStatus;
  pid?: number;
  startedAt?: string;
  lastHealthyAt?: string;
  restartCount: number;
  startupEnabled: boolean;
  browserOpenOnLaunch: boolean;
  recoveryReason?: string;
}

export interface LoginStartSettings {
  enabled: boolean;
  openBrowserOnLogin: boolean;
  updatedAt: string;
}

export function defaultRuntimeState(): RuntimeState {
  return { status: 'stopped', restartCount: 0, startupEnabled: true, browserOpenOnLaunch: true };
}

export function defaultLoginStartSettings(now = new Date()): LoginStartSettings {
  return { enabled: true, openBrowserOnLogin: true, updatedAt: now.toISOString() };
}
