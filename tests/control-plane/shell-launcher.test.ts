import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { decideShellLaunch } from '../../apps/control-plane-shell/src/bootstrap.js';

describe('Tauri shell launcher contract', () => {
  it('has a Tauri v2 launcher scaffold for resident browser-first supervision', async () => {
    const config = JSON.parse(await readFile('apps/control-plane-shell/src-tauri/tauri.conf.json', 'utf8'));
    const lib = await readFile('apps/control-plane-shell/src-tauri/src/lib.rs', 'utf8');

    expect(config.productName).toBe('FLY Video Control Plane');
    expect(config.identifier).toBe('com.jairvis.fly-video-control-plane');
    expect(config.bundle.active).toBe(true);
    expect(config.plugins?.autostart).toBeUndefined();
    expect(lib).toContain('residentSupervisor');
    expect(lib).toContain('tauri_plugin_autostart');
    expect(lib).toContain('MacosLauncher::LaunchAgent');
  });

  it('reuses an existing launcher instance instead of starting duplicate supervisors', () => {
    expect(decideShellLaunch({ bootstrapComplete: true, backendConfigured: true }, { duplicateInstance: true })).toMatchObject({
      shouldStartBackend: false,
      shouldFocusExistingInstance: true,
      reason: 'reuse existing launcher instance'
    });
  });
});
