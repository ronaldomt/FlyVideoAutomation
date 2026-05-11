import path from 'node:path';

export function localJobFolder(importRoot: string, jobId: string): string {
  return path.join(importRoot, jobId);
}

export function safeLocalFileName(relativePath: string, existingNames = new Set<string>()): string {
  const parsed = path.parse(relativePath.split(path.sep).join('/'));
  const folderSlug = path.dirname(relativePath).replace(/^\.$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const base = parsed.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const ext = parsed.ext.toLowerCase();
  let candidate = folderSlug ? `${folderSlug}_${base}${ext}` : `${base}${ext}`;
  let count = 2;
  while (existingNames.has(candidate)) {
    candidate = folderSlug ? `${folderSlug}_${base}_${count}${ext}` : `${base}_${count}${ext}`;
    count += 1;
  }
  existingNames.add(candidate);
  return candidate;
}
