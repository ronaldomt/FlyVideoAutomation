#!/usr/bin/env node
import { chmod, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReleaseReport, REPO_ROOT } from './release-control-plane.mjs';
import { checkControlPlanePackage } from './check-control-plane-package.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const APP_BUNDLE_REL = 'apps/control-plane-shell/src-tauri/target/release/bundle/macos/FLY Video Control Plane.app';
const OUT_DIR_REL = 'dist/control-plane-release';
const BACKEND_RESOURCE_DIR = 'fly-video-backend';

function repoPath(relativePath) {
  return path.join(ROOT, relativePath);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd: ROOT, ...options });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed`);
}

export async function packageControlPlane({ skipBuild = false } = {}) {
  const report = await buildReleaseReport();
  if (!report.ok) throw new Error('Control-plane release preflight failed; run node scripts/release-control-plane.mjs for details.');
  if (!skipBuild) run('npm', ['--prefix', 'apps/control-plane-shell', 'run', 'build']);

  const appBundle = repoPath(APP_BUNDLE_REL);
  if (!existsSync(appBundle)) throw new Error(`Built app bundle not found: ${APP_BUNDLE_REL}`);

  const outDir = repoPath(OUT_DIR_REL);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });

  const appDest = path.join(outDir, 'FLY Video Control Plane.app');
  await cp(appBundle, appDest, { recursive: true });
  await copyBackendRuntime(path.join(appDest, 'Contents', 'Resources', BACKEND_RESOURCE_DIR));

  const tauriConfig = JSON.parse(await readFile(repoPath('apps/control-plane-shell/src-tauri/tauri.conf.json'), 'utf8'));
  const manifest = {
    productName: tauriConfig.productName,
    version: tauriConfig.version,
    createdAt: new Date().toISOString(),
    appBundle: 'FLY Video Control Plane.app',
    installer: 'Install FLY Video Control Plane.command',
    zip: 'FLY-Video-Control-Plane-macOS.zip',
    signing: report.signing,
    install: [
      'Unzip FLY-Video-Control-Plane-macOS.zip.',
      'Double-click Install FLY Video Control Plane.command.',
      'The installer copies the app to /Applications when possible, otherwise ~/Applications, then opens it.',
      'Complete Settings and Google auth in the UI before daily operation.'
    ],
    runtime: {
      backendResourceDir: `Contents/Resources/${BACKEND_RESOURCE_DIR}`,
      bundledNode: true,
      startsBackendAutomatically: true,
      apiOrigin: 'http://127.0.0.1:8787'
    }
  };
  await writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await writeFile(path.join(outDir, 'README.txt'), operatorReadme(manifest), 'utf8');
  await writeInstallerCommand(path.join(outDir, manifest.installer));

  const zipPath = path.join(outDir, manifest.zip);
  run('zip', ['-qry', zipPath, path.basename(appDest), manifest.installer, 'README.txt', 'manifest.json'], { cwd: outDir });
  const verification = await checkControlPlanePackage();
  if (!verification.ok) throw new Error(`Control-plane package verification failed: ${verification.checks.filter((check) => !check.ok).map((check) => check.name).join('; ')}`);

  return { ok: true, outDir: path.relative(REPO_ROOT, outDir), zip: path.relative(REPO_ROOT, zipPath), manifest, verification };
}

async function copyBackendRuntime(destDir) {
  const required = [
    ['node_modules', 'node_modules'],
    ['package.json', 'package.json'],
    ['package-lock.json', 'package-lock.json']
  ];
  const missing = ['dist', ...required.map(([source]) => source)].filter((source) => !existsSync(repoPath(source)));
  if (missing.length > 0) throw new Error(`Cannot package control-plane backend runtime; missing ${missing.join(', ')}. Run npm install and npm run build first.`);

  await rm(destDir, { recursive: true, force: true });
  await mkdir(destDir, { recursive: true });
  await copyBuildDist(path.join(destDir, 'dist'));
  for (const [source, target] of required) {
    await cp(repoPath(source), path.join(destDir, target), { recursive: true });
  }

  const nodeDest = path.join(destDir, 'node', 'bin');
  await mkdir(nodeDest, { recursive: true });
  await cp(process.execPath, path.join(nodeDest, 'node'));
  await chmod(path.join(nodeDest, 'node'), 0o755);
}

async function copyBuildDist(destDist) {
  await mkdir(destDist, { recursive: true });
  const sourceDist = repoPath('dist');
  const entries = await readdir(sourceDist, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'control-plane-release') continue;
    await cp(path.join(sourceDist, entry.name), path.join(destDist, entry.name), { recursive: true });
  }
}

async function writeInstallerCommand(targetPath) {
  const script = `#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_NAME="FLY Video Control Plane.app"
SOURCE_APP="$SCRIPT_DIR/$APP_NAME"

if [[ ! -d "$SOURCE_APP" ]]; then
  osascript -e 'display dialog "FLY Video Control Plane.app was not found next to this installer." buttons {"OK"} default button "OK" with icon stop'
  exit 1
fi

INSTALL_DIR="\${FLY_VIDEO_INSTALL_DIR:-/Applications}"
if [[ -n "\${FLY_VIDEO_INSTALL_DIR:-}" ]]; then
  mkdir -p "$INSTALL_DIR"
fi
if [[ ! -w "$INSTALL_DIR" ]]; then
  INSTALL_DIR="$HOME/Applications"
  mkdir -p "$INSTALL_DIR"
fi

TARGET_APP="$INSTALL_DIR/$APP_NAME"
ditto "$SOURCE_APP" "$TARGET_APP"
xattr -dr com.apple.quarantine "$TARGET_APP" 2>/dev/null || true
if [[ "\${FLY_VIDEO_SKIP_OPEN:-0}" != "1" ]]; then
  open "$TARGET_APP"
fi

if [[ "\${FLY_VIDEO_SKIP_NOTIFICATION:-0}" != "1" ]]; then
  osascript -e 'display notification "FLY Video Control Plane is installed and opening." with title "FLY Video Control Plane"'
fi
`;
  await writeFile(targetPath, script, 'utf8');
  await chmod(targetPath, 0o755);
}

function operatorReadme(manifest) {
  return `FLY Video Control Plane ${manifest.version}

Install
1. Unzip ${manifest.zip}
2. Double-click "${manifest.installer}"
3. The installer copies "FLY Video Control Plane.app" to /Applications when possible, otherwise ~/Applications, then opens it
4. The app starts its bundled localhost backend automatically at ${manifest.runtime.apiOrigin}
5. In the UI, open Settings and configure local import root, Drive root, Google auth, Calendar, and media detection
6. Use Media Detection in the UI for daily operation; no CLI command should be required for normal ingest

Safety notes
- The backend binds to 127.0.0.1 only.
- Source deletion only runs after explicit operator approval and local verification.
- Use expendable media for the first physical SD/GoPro smoke test.

Signing
- Signing mode for this package: ${typeof manifest.signing === 'string' ? manifest.signing : manifest.signing.mode}
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const result = await packageControlPlane({ skipBuild: process.argv.includes('--skip-build') });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
