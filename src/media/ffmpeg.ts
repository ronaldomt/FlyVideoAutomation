import { spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { constants } from 'node:fs';

export interface ProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

export type ProcessRunner = (command: string, args: string[]) => Promise<ProcessResult>;

export const defaultProcessRunner: ProcessRunner = (command, args) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
  child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  child.on('error', reject);
  child.on('close', (code) => resolve({ code, stdout, stderr }));
});

export async function isFfmpegAvailable(ffmpegPath: string, runner: ProcessRunner = defaultProcessRunner): Promise<boolean> {
  if (ffmpegPath.includes('/') || ffmpegPath.includes('\\')) {
    try { await access(ffmpegPath, constants.X_OK); return true; } catch { return false; }
  }
  try {
    const result = await runner(ffmpegPath, ['-version']);
    return result.code === 0;
  } catch {
    return false;
  }
}
