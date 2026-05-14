export type ShellLaunchMode = 'bootstrap' | 'normal' | 'recover';

export interface ShellInstallState {
  installedAt?: string;
  bootstrapComplete?: boolean;
  backendConfigured?: boolean;
  lastBootstrapStep?: string;
  startupEnabled?: boolean;
  backendArtifactPath?: string;
  lastRecoveryReason?: string;
}

export interface ShellRuntimeInputs {
  runtimeAvailable?: boolean;
  backendArtifactAvailable?: boolean;
  duplicateInstance?: boolean;
}

export interface ShellLaunchDecision {
  mode: ShellLaunchMode;
  shouldStartBackend: boolean;
  shouldOpenBrowser: boolean;
  shouldRemainResident: boolean;
  shouldFocusExistingInstance: boolean;
  startupEnabled: boolean;
  reason: string;
}

export function decideShellLaunch(state: ShellInstallState | null, runtime: boolean | ShellRuntimeInputs = true): ShellLaunchDecision {
  const inputs: ShellRuntimeInputs = typeof runtime === 'boolean' ? { runtimeAvailable: runtime, backendArtifactAvailable: runtime } : runtime;
  const startupEnabled = state?.startupEnabled ?? true;
  if (inputs.duplicateInstance) {
    return { mode: 'normal', shouldStartBackend: false, shouldOpenBrowser: true, shouldRemainResident: false, shouldFocusExistingInstance: true, startupEnabled, reason: 'reuse existing launcher instance' };
  }
  if (inputs.runtimeAvailable === false || inputs.backendArtifactAvailable === false) {
    return { mode: 'recover', shouldStartBackend: false, shouldOpenBrowser: true, shouldRemainResident: true, shouldFocusExistingInstance: false, startupEnabled, reason: state?.lastRecoveryReason ?? 'runtime component missing' };
  }
  if (!state || !state.bootstrapComplete || !state.backendConfigured) {
    return { mode: 'bootstrap', shouldStartBackend: true, shouldOpenBrowser: true, shouldRemainResident: true, shouldFocusExistingInstance: false, startupEnabled, reason: state?.lastBootstrapStep ? `resume ${state.lastBootstrapStep}` : 'first run' };
  }
  return { mode: 'normal', shouldStartBackend: true, shouldOpenBrowser: true, shouldRemainResident: true, shouldFocusExistingInstance: false, startupEnabled, reason: 'configured install' };
}
