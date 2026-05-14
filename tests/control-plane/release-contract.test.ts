import { access, readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

describe('control plane release contract', () => {
  it('has deterministic release script, workflow, and checklist', async () => {
    await expect(access('scripts/release-control-plane.mjs')).resolves.toBeUndefined();
    await expect(access('scripts/check-control-plane-package.mjs')).resolves.toBeUndefined();
    const workflow = await readFile('.github/workflows/release-control-plane.yml', 'utf8');
    const checklist = await readFile('docs/releases/control-plane-release-checklist.md', 'utf8');
    const packageScript = await readFile('scripts/package-control-plane.mjs', 'utf8');
    const packageJson = JSON.parse(await readFile('package.json', 'utf8'));
    expect(workflow).toContain('macos-latest');
    expect(workflow).toContain('windows-latest');
    expect(workflow).toContain('TAURI_SIGNING_PRIVATE_KEY');
    expect(workflow).toContain('APPLE_CERTIFICATE');
    expect(workflow).toContain('APPLE_ID');
    expect(workflow).toContain('Import Apple signing certificate');
    expect(workflow).toContain('security import "$CERTIFICATE_PATH"');
    expect(workflow).toContain('security set-key-partition-list');
    expect(workflow).toContain('Clean Apple signing keychain');
    expect(workflow).toContain('control-plane-macos-operator-package');
    expect(checklist).toContain('Validation order');
    expect(checklist).toContain('Rust/Cargo');
    expect(checklist).toContain('http://127.0.0.1:8787');
    expect(checklist).toContain('Tauri frontendDist');
    expect(checklist).toContain('Installer smoke path');
    expect(checklist).toContain('npm run check:control-plane-package');
    expect(checklist).toContain('APPLE_CERTIFICATE');
    expect(packageJson.scripts['check:control-plane-package']).toBe('node scripts/check-control-plane-package.mjs');
    expect(packageScript).toContain("import { checkControlPlanePackage } from './check-control-plane-package.mjs';");
    expect(packageScript).toContain('const verification = await checkControlPlanePackage();');
    expect(packageScript).toContain('Control-plane package verification failed');
  });
});
