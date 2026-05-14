#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { checkIntegrationContract } from './check-control-plane-integration.mjs';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

export const REQUIRED_RELEASE_INPUTS = [
  'apps/control-plane-shell/src-tauri/tauri.conf.json',
  'apps/control-plane-shell/src-tauri/build.rs',
  'apps/control-plane-web/index.html',
  'apps/control-plane-web/vite.config.ts',
  'apps/control-plane-web/src/main.tsx',
  'src/control-plane/api/server.ts',
  '.github/workflows/release-control-plane.yml',
  'docs/releases/control-plane-release-checklist.md',
  'scripts/package-control-plane.mjs'
];

function repoPath(relativePath) {
  return path.join(REPO_ROOT, relativePath);
}

export function checkReleaseInputs() {
  const missing = REQUIRED_RELEASE_INPUTS.filter((file) => !existsSync(repoPath(file)));
  const stale = existsSync(repoPath('apps/control-plane-web/src/index.html')) ? ['apps/control-plane-web/src/index.html should not exist; Vite expects root index.html'] : [];
  return { ok: missing.length === 0 && stale.length === 0, missing, stale };
}

export function checkToolchain(command = 'cargo') {
  const result = spawnSync(command, ['--version'], { encoding: 'utf8' });
  return {
    ok: result.status === 0,
    command,
    version: result.status === 0 ? result.stdout.trim() : undefined,
    message: result.status === 0 ? undefined : 'Rust/Cargo is required to build the Tauri shell. Install Rust from https://rustup.rs/ and rerun the control-plane preflight.'
  };
}

export function checkSigningEnvironment(env = process.env) {
  const updaterSigning = Boolean(env.TAURI_SIGNING_PRIVATE_KEY && env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD);
  const macosCodeSigning = Boolean(env.APPLE_CERTIFICATE && env.APPLE_CERTIFICATE_PASSWORD && env.APPLE_SIGNING_IDENTITY);
  const macosNotarization = Boolean(env.APPLE_ID && env.APPLE_PASSWORD && env.APPLE_TEAM_ID);
  return {
    mode: macosCodeSigning && macosNotarization ? 'signed-notarization-ready' : 'unsigned-dev',
    updaterSigning,
    macosCodeSigning,
    macosNotarization,
    missingMacosCodeSigning: ['APPLE_CERTIFICATE', 'APPLE_CERTIFICATE_PASSWORD', 'APPLE_SIGNING_IDENTITY'].filter((key) => !env[key]),
    missingMacosNotarization: ['APPLE_ID', 'APPLE_PASSWORD', 'APPLE_TEAM_ID'].filter((key) => !env[key])
  };
}

export async function buildReleaseReport() {
  const inputs = checkReleaseInputs();
  const cargo = checkToolchain();
  let tauri = { productName: 'unknown', version: 'unknown', bundle: { targets: [] } };
  const tauriConfigPath = repoPath('apps/control-plane-shell/src-tauri/tauri.conf.json');
  if (existsSync(tauriConfigPath)) {
    tauri = JSON.parse(await readFile(tauriConfigPath, 'utf8'));
  }
  const signing = checkSigningEnvironment();
  const integration = await checkIntegrationContract();
  return {
    ok: inputs.ok && cargo.ok && integration.ok,
    productName: tauri.productName,
    version: tauri.version,
    targets: tauri.bundle.targets,
    signing,
    validationOrder: ['web-entrypoint', 'web-build', 'backend-entrypoint', 'frontend-api-origin', 'tauri-frontend-dist-path', 'rust-cargo-prerequisite', 'tauri-shell-build', 'operator-package-export'],
    inputs,
    integration,
    toolchain: { cargo }
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await buildReleaseReport();
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) {
    if (!report.inputs.ok) {
      console.error(`Control-plane release inputs failed: ${[...report.inputs.missing, ...report.inputs.stale].join('; ')}`);
    }
    if (report.integration && !report.integration.ok) console.error(`Control-plane integration failed: ${report.integration.checks.filter((check) => !check.ok).map((check) => `${check.name}: ${check.detail}`).join('; ')}`);
    if (!report.toolchain.cargo.ok) console.error(report.toolchain.cargo.message);
    process.exit(1);
  }
}
