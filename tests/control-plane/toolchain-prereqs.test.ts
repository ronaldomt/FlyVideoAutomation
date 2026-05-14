import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('control plane toolchain prerequisite preflight', () => {
  it('requires root-level Vite entrypoint inputs', async () => {
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', "import { REQUIRED_RELEASE_INPUTS } from './scripts/release-control-plane.mjs'; console.log(JSON.stringify(REQUIRED_RELEASE_INPUTS));"], { encoding: 'utf8' });
    const inputs = JSON.parse(output);
    expect(inputs).toContain('apps/control-plane-web/index.html');
    expect(inputs).not.toContain('apps/control-plane-web/src/index.html');
  });

  it('reports missing cargo with actionable Rust/Tauri guidance', () => {
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', "import { checkToolchain } from './scripts/release-control-plane.mjs'; console.log(JSON.stringify(checkToolchain('__definitely_missing_cargo_for_test__')));"], { encoding: 'utf8' });
    const result = JSON.parse(output);
    expect(result.ok).toBe(false);
    expect(result.message).toContain('Rust/Cargo is required to build the Tauri shell');
    expect(result.message).toContain('https://rustup.rs/');
  });
});
