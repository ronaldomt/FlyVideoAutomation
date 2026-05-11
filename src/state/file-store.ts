import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

export class FileStore<T> {
  constructor(private readonly filePath: string, private readonly initialValue: () => T) {}

  async read(): Promise<T> {
    try {
      return JSON.parse(await readFile(this.filePath, 'utf8')) as T;
    } catch (error: any) {
      if (error?.code === 'ENOENT') return this.initialValue();
      throw error;
    }
  }

  async write(value: T): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    await writeFile(tempPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    await rename(tempPath, this.filePath);
  }

  get path(): string {
    return this.filePath;
  }
}
