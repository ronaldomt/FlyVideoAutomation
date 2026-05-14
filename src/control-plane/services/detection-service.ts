import { defaultRuntimeState, type LoginStartSettings } from '../runtime/runtime-state.js';
import { detectionResult, type SourceDetectionResult } from '../../core/source.js';
import type { SourceDetector } from '../../platform/source-detector.js';

export type DetectionLifecycleStatus = 'disabled' | 'starting' | 'watching' | 'source_detected' | 'unsupported' | 'error' | 'stopping';

export interface DetectionSettings {
  enabled: boolean;
  platform: string;
  updatedAt: string;
}

export interface DetectionCapability {
  supported: boolean;
  platform: string;
  reason?: string;
}

export interface DetectionRuntimeHandle {
  close(): Promise<void> | void;
}

export interface DetectionLifecycle {
  status: DetectionLifecycleStatus;
  startedAt?: string;
  updatedAt: string;
  lastScanAt?: string;
  lastError?: string;
  unsupportedReason?: string;
}

export interface DetectionState {
  settings: DetectionSettings;
  capability: DetectionCapability;
  lifecycle: DetectionLifecycle;
  sources: SourceDetectionResult;
}

export class DetectionService {
  private settings: DetectionSettings;
  private lifecycle: DetectionLifecycle;
  private sources: SourceDetectionResult = detectionResult([]);
  private handle?: DetectionRuntimeHandle;

  constructor(private readonly deps: { detector?: SourceDetector; platform?: string; now?: () => Date; startWatcher?: (triggerScan: () => void) => DetectionRuntimeHandle | Promise<DetectionRuntimeHandle> }, initial?: Partial<DetectionSettings>) {
    const platform = initial?.platform ?? deps.platform ?? process.platform;
    const updatedAt = this.nowIso();
    this.settings = { enabled: initial?.enabled ?? false, platform, updatedAt };
    this.lifecycle = { status: this.settings.enabled ? 'starting' : 'disabled', updatedAt };
  }

  capability(): DetectionCapability {
    const platform = this.settings.platform;
    if (platform === 'win32' || platform === 'windows') return { supported: Boolean(this.deps.detector), platform, reason: this.deps.detector ? undefined : 'Windows source detection is not implemented yet' };
    if (!this.deps.detector) return { supported: false, platform, reason: 'No source detector configured' };
    return { supported: true, platform };
  }

  async state(): Promise<DetectionState> {
    const capability = this.capability();
    if (this.settings.enabled && capability.supported && this.deps.detector) await this.scanSources();
    if (!this.settings.enabled && !capability.supported) {
      this.sources = detectionResult([], capability.reason ? [capability.reason] : []);
    }
    return { settings: this.settings, capability, lifecycle: this.lifecycle, sources: this.sources };
  }

  async setEnabled(enabled: boolean): Promise<DetectionState> {
    return enabled ? this.start() : this.stop();
  }

  async start(): Promise<DetectionState> {
    const capability = this.capability();
    if (!capability.supported) {
      await this.closeHandle();
      this.sources = detectionResult([], capability.reason ? [capability.reason] : []);
      this.settings = { ...this.settings, enabled: false, updatedAt: this.nowIso() };
      this.lifecycle = { status: 'unsupported', updatedAt: this.settings.updatedAt, unsupportedReason: capability.reason };
      return this.snapshot(capability);
    }

    if (this.handle && this.settings.enabled) {
      await this.scanSources();
      return this.snapshot(capability);
    }

    this.settings = { ...this.settings, enabled: true, updatedAt: this.nowIso() };
    this.lifecycle = { status: 'starting', updatedAt: this.settings.updatedAt };
    try {
      if (this.deps.startWatcher) this.handle = await this.deps.startWatcher(() => { void this.scanSources(); });
      await this.scanSources();
    } catch (error) {
      await this.closeHandle();
      this.sources = detectionResult([], [error instanceof Error ? error.message : String(error)]);
      this.settings = { ...this.settings, enabled: false, updatedAt: this.nowIso() };
      this.lifecycle = { status: 'error', updatedAt: this.settings.updatedAt, lastError: error instanceof Error ? error.message : String(error) };
    }
    return this.snapshot(capability);
  }

  async stop(): Promise<DetectionState> {
    const updatedAt = this.nowIso();
    this.lifecycle = { ...this.lifecycle, status: 'stopping', updatedAt };
    await this.closeHandle();
    this.settings = { ...this.settings, enabled: false, updatedAt: this.nowIso() };
    this.sources = detectionResult([]);
    this.lifecycle = { status: 'disabled', updatedAt: this.settings.updatedAt };
    return this.snapshot(this.capability());
  }

  async dispose(): Promise<void> {
    await this.closeHandle();
  }

  loginStartSettings(): LoginStartSettings {
    return { enabled: defaultRuntimeState().startupEnabled, openBrowserOnLogin: true, updatedAt: this.settings.updatedAt };
  }

  private async scanSources(): Promise<void> {
    if (!this.deps.detector) return;
    try {
      this.sources = await this.deps.detector.detectSources();
      const updatedAt = this.nowIso();
      this.lifecycle = {
        status: this.sources.sources.length > 0 ? 'source_detected' : 'watching',
        startedAt: this.lifecycle.startedAt ?? updatedAt,
        updatedAt,
        lastScanAt: updatedAt
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.sources = detectionResult([], [message]);
      this.lifecycle = { status: 'error', startedAt: this.lifecycle.startedAt, updatedAt: this.nowIso(), lastError: message };
    }
  }

  private snapshot(capability: DetectionCapability): DetectionState {
    return { settings: this.settings, capability, lifecycle: this.lifecycle, sources: this.sources };
  }

  private async closeHandle(): Promise<void> {
    const handle = this.handle;
    this.handle = undefined;
    if (handle) await handle.close();
  }

  private nowIso(): string {
    return (this.deps.now ?? (() => new Date()))().toISOString();
  }
}
