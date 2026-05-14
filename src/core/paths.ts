import path from 'node:path';

export const PHOTOS_FOLDER = 'FOTOS';
export const VIDEOS_FOLDER = 'VIDEOS';

export function localJobFolder(importRoot: string, jobId: string): string {
  return path.join(importRoot, jobId);
}

export function safeCustomerFolderName(customerName: string): string {
  const normalized = customerName.normalize('NFKC').replace(/[/:\\?%*"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  const readable = normalized || 'Cliente';
  return `TD_${readable}`;
}

export function localCustomerJobFolder(localParentPath: string, customerName: string): string {
  return path.join(localParentPath, safeCustomerFolderName(customerName));
}

export function localPhotosFolder(localJobPath: string): string {
  return path.join(localJobPath, PHOTOS_FOLDER);
}

export function localVideosFolder(localJobPath: string): string {
  return path.join(localJobPath, VIDEOS_FOLDER);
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
