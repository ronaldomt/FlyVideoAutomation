import { describe, expect, it } from 'vitest';
import { decideShellLaunch } from '../../apps/control-plane-shell/src/bootstrap.js';

describe('control plane shell bootstrap decisions', () => {
  it('starts fresh installs in bootstrap mode and opens the browser', () => {
    expect(decideShellLaunch(null)).toMatchObject({
      mode: 'bootstrap', shouldStartBackend: true, shouldOpenBrowser: true, shouldRemainResident: true, reason: 'first run'
    });
  });

  it('starts configured installs normally', () => {
    expect(decideShellLaunch({ bootstrapComplete: true, backendConfigured: true, startupEnabled: true })).toMatchObject({
      mode: 'normal', shouldStartBackend: true, shouldOpenBrowser: true, shouldRemainResident: true, reason: 'configured install'
    });
  });

  it('resumes partially completed bootstrap instead of silently starting over', () => {
    expect(decideShellLaunch({ bootstrapComplete: false, backendConfigured: false, lastBootstrapStep: 'google-auth' })).toMatchObject({
      mode: 'bootstrap', reason: 'resume google-auth'
    });
  });

  it('opens a recoverable browser flow when runtime components are missing', () => {
    expect(decideShellLaunch({ bootstrapComplete: true, backendConfigured: true }, false)).toMatchObject({
      mode: 'recover', shouldStartBackend: false, shouldOpenBrowser: true, shouldRemainResident: true, reason: 'runtime component missing'
    });
  });
});
