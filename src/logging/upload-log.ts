import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type UploadLogStatus = 'not uploaded' | 'uploaded' | 'failed';

export interface UploadLogEntry {
  jobId: string;
  uploadDate: string;
  customerName: string;
  driveFolderLink: string;
  status: UploadLogStatus;
  message?: string;
}

const HEADERS = ['jobId', 'uploadDate', 'customerName', 'driveFolderLink', 'status', 'message'];

export class UploadLog {
  constructor(readonly localPath: string) {}

  async upsert(entry: UploadLogEntry): Promise<void> {
    const entries = await this.readEntries();
    const next = [...entries.filter((item) => item.jobId !== entry.jobId), entry];
    await mkdir(path.dirname(this.localPath), { recursive: true });
    await writeFile(this.localPath, serializeUploadLog(next), 'utf8');
  }

  async readEntries(): Promise<UploadLogEntry[]> {
    try {
      return parseUploadLog(await readFile(this.localPath, 'utf8'));
    } catch (error: any) {
      if (error?.code === 'ENOENT') return [];
      throw error;
    }
  }
}

export function serializeUploadLog(entries: UploadLogEntry[]): string {
  return `${HEADERS.join(',')}\n${entries.map((entry) => HEADERS.map((key) => csvEscape(String((entry as any)[key] ?? ''))).join(',')).join('\n')}${entries.length ? '\n' : ''}`;
}

export function parseUploadLog(csv: string): UploadLogEntry[] {
  const lines = splitCsvRecords(csv.trim());
  if (lines.length <= 1 || !lines[0]) return [];
  return lines.slice(1).map(parseCsvLine).map((values) => ({
    jobId: values[0] ?? '',
    uploadDate: values[1] ?? '',
    customerName: values[2] ?? '',
    driveFolderLink: values[3] ?? '',
    status: (values[4] as UploadLogStatus) ?? 'not uploaded',
    message: values[5] ?? ''
  }));
}

function splitCsvRecords(csv: string): string[] {
  const records: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < csv.length; index += 1) {
    const char = csv[index];
    if (quoted && char === '"' && csv[index + 1] === '"') {
      current += char + csv[index + 1];
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
      current += char;
    } else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && csv[index + 1] === '\n') index += 1;
      records.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) records.push(current);
  return records;
}

function csvEscape(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted && char === '"' && line[index + 1] === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      values.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  values.push(current);
  return values;
}
