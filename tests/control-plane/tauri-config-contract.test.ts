import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { CONTROL_PLANE_ORIGIN } from '../../src/control-plane/runtime/control-plane-contract.js';

describe('Tauri config integration contract', () => {
  it('resolves frontendDist and runtime resources to real repo artifacts', async () => {
    const config = JSON.parse(await readFile('apps/control-plane-shell/src-tauri/tauri.conf.json', 'utf8'));
    const resolved = path.normalize(path.resolve('apps/control-plane-shell/src-tauri', config.build.frontendDist));
    expect(config.build.frontendDist).toBe('../../control-plane-web/dist');
    expect(resolved).toBe(path.normalize(path.resolve('apps/control-plane-web/dist')));
    expect(config.bundle.resources).toEqual([]);
  });

  it('shell metadata and frontend contract use the canonical backend origin', async () => {
    const lib = await readFile('apps/control-plane-shell/src-tauri/src/lib.rs', 'utf8');
    expect(CONTROL_PLANE_ORIGIN).toBe('http://127.0.0.1:8787');
    expect(lib).toContain('http://127.0.0.1:8787');
  });

  it('shell starts a bundled localhost backend instead of requiring CLI startup', async () => {
    const lib = await readFile('apps/control-plane-shell/src-tauri/src/lib.rs', 'utf8');
    expect(lib).toContain('fly-video-backend');
    expect(lib).toContain('control-plane-backend.js');
    expect(lib).toContain('Command::new');
    expect(lib).toContain('.arg("--config")');
    expect(lib).toContain('app_config_dir');
    expect(lib).toContain('resource_dir_from_current_exe');
    expect(lib).toContain('127.0.0.1:8787');
  });

  it('packaged shell creates a visible operator window for the bundled UI', async () => {
    const config = JSON.parse(await readFile('apps/control-plane-shell/src-tauri/tauri.conf.json', 'utf8'));
    expect(config.app.windows).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'main', title: 'FLY Video Control Plane', url: 'index.html' })
    ]));
  });

  it('operator package embeds backend runtime and node so normal operation does not require terminal commands', async () => {
    const script = await readFile('scripts/package-control-plane.mjs', 'utf8');
    expect(script).toContain('Contents');
    expect(script).toContain('Resources');
    expect(script).toContain('fly-video-backend');
    expect(script).toContain('node_modules');
    expect(script).toContain('process.execPath');
    expect(script).toContain('startsBackendAutomatically');
  });

  it('operator package includes a double-click installer command for non-CLI installation', async () => {
    const script = await readFile('scripts/package-control-plane.mjs', 'utf8');
    expect(script).toContain('Install FLY Video Control Plane.command');
    expect(script).toContain('SOURCE_APP="$SCRIPT_DIR/$APP_NAME"');
    expect(script).toContain('INSTALL_DIR="\\${FLY_VIDEO_INSTALL_DIR:-/Applications}"');
    expect(script).toContain('mkdir -p "$INSTALL_DIR"');
    expect(script).toContain('INSTALL_DIR="$HOME/Applications"');
    expect(script).toContain('ditto "$SOURCE_APP" "$TARGET_APP"');
    expect(script).toContain('open "$TARGET_APP"');
    expect(script).toContain('FLY_VIDEO_SKIP_OPEN');
  });
});
