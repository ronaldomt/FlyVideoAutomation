#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const RELEASE_DIR = path.join(ROOT, 'dist/control-plane-release');
const ZIP_NAME = 'FLY-Video-Control-Plane-macOS.zip';
const APP_NAME = 'FLY Video Control Plane.app';
const INSTALLER_NAME = 'Install FLY Video Control Plane.command';

function releasePath(...parts) {
  return path.join(RELEASE_DIR, ...parts);
}

function checkFile(relativePath) {
  const absolute = releasePath(relativePath);
  return { name: `file:${relativePath}`, ok: existsSync(absolute), detail: relativePath };
}

function zipEntries(zipPath) {
  const result = spawnSync('/usr/bin/unzip', ['-Z1', zipPath], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || `unzip failed for ${zipPath}`);
  return new Set(result.stdout.split('\n').filter(Boolean));
}

function checkZipEntry(entries, entry) {
  return { name: `zip:${entry}`, ok: entries.has(entry), detail: entry };
}

export async function checkControlPlanePackage() {
  const zipPath = releasePath(ZIP_NAME);
  const manifestPath = releasePath('manifest.json');
  const checks = [
    checkFile(APP_NAME),
    checkFile(INSTALLER_NAME),
    checkFile(ZIP_NAME),
    checkFile('manifest.json'),
    checkFile('README.txt'),
    checkFile(`${APP_NAME}/Contents/MacOS/fly-video-control-plane`),
    checkFile(`${APP_NAME}/Contents/Resources/fly-video-backend/node/bin/node`),
    checkFile(`${APP_NAME}/Contents/Resources/fly-video-backend/dist/src/control-plane/runtime/control-plane-backend.js`),
    checkFile(`${APP_NAME}/Contents/Resources/fly-video-backend/node_modules`)
  ];

  let manifest = null;
  if (existsSync(manifestPath)) {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    checks.push(
      { name: 'manifest:installer', ok: manifest.installer === INSTALLER_NAME, detail: manifest.installer },
      { name: 'manifest:bundledBackend', ok: manifest.runtime?.startsBackendAutomatically === true, detail: JSON.stringify(manifest.runtime ?? {}) },
      { name: 'manifest:apiOrigin', ok: manifest.runtime?.apiOrigin === 'http://127.0.0.1:8787', detail: manifest.runtime?.apiOrigin },
      { name: 'manifest:signingMode', ok: Boolean(manifest.signing?.mode || typeof manifest.signing === 'string'), detail: JSON.stringify(manifest.signing ?? null) }
    );
  }

  if (existsSync(zipPath)) {
    const entries = zipEntries(zipPath);
    checks.push(
      checkZipEntry(entries, `${APP_NAME}/Contents/MacOS/fly-video-control-plane`),
      checkZipEntry(entries, `${APP_NAME}/Contents/Resources/fly-video-backend/node/bin/node`),
      checkZipEntry(entries, `${APP_NAME}/Contents/Resources/fly-video-backend/dist/src/control-plane/runtime/control-plane-backend.js`),
      checkZipEntry(entries, `${INSTALLER_NAME}`),
      checkZipEntry(entries, 'manifest.json'),
      checkZipEntry(entries, 'README.txt')
    );
  }

  return { ok: checks.every((check) => check.ok), releaseDir: path.relative(ROOT, RELEASE_DIR), zip: path.relative(ROOT, zipPath), checks, manifest };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const report = await checkControlPlanePackage();
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) {
      console.error(`Package verification failed: ${report.checks.filter((check) => !check.ok).map((check) => check.name).join('; ')}`);
      process.exit(1);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
