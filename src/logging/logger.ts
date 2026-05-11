export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
}

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

export class ConsoleLogger implements Logger {
  debug(message: string, context?: Record<string, unknown>) { this.write('debug', message, context); }
  info(message: string, context?: Record<string, unknown>) { this.write('info', message, context); }
  warn(message: string, context?: Record<string, unknown>) { this.write('warn', message, context); }
  error(message: string, context?: Record<string, unknown>) { this.write('error', message, context); }

  private write(level: LogLevel, message: string, context?: Record<string, unknown>) {
    const suffix = context && Object.keys(context).length > 0 ? ` ${JSON.stringify(context)}` : '';
    const line = `[${level}] ${message}${suffix}`;
    if (level === 'error') console.error(line);
    else console.log(line);
  }
}

export class MemoryLogger implements Logger {
  readonly entries: LogEntry[] = [];
  debug(message: string, context?: Record<string, unknown>) { this.entries.push({ level: 'debug', message, context }); }
  info(message: string, context?: Record<string, unknown>) { this.entries.push({ level: 'info', message, context }); }
  warn(message: string, context?: Record<string, unknown>) { this.entries.push({ level: 'warn', message, context }); }
  error(message: string, context?: Record<string, unknown>) { this.entries.push({ level: 'error', message, context }); }

  contains(level: LogLevel, text: string): boolean {
    return this.entries.some((entry) => entry.level === level && entry.message.includes(text));
  }
}

export const noopLogger: Logger = {
  debug() {},
  info() {},
  warn() {},
  error() {}
};
