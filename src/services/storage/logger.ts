import fs from 'node:fs/promises';
import path from 'node:path';
import { redactSensitiveText } from '../../shared/utilities/redact.js';

export interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  scope: string;
  message: string;
}

export class AuraLogger {
  private readonly logFile: string;
  private readonly ring: LogEntry[] = [];
  private readonly maxRing = 200;

  constructor(diagnosticsDir: string) {
    this.logFile = path.join(diagnosticsDir, 'aura.log');
  }

  log(level: 'info' | 'warn' | 'error', scope: string, rawMessage: string): void {
    const message = redactSensitiveText(rawMessage);
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      scope,
      message,
    };
    this.ring.push(entry);
    if (this.ring.length > this.maxRing) {
      this.ring.shift();
    }

    const line = `[${entry.timestamp}] [${level.toUpperCase()}] [${scope}] ${message}\n`;
    void fs
      .mkdir(path.dirname(this.logFile), { recursive: true })
      .then(() => fs.appendFile(this.logFile, line, 'utf8'))
      .catch(() => {});
  }

  info(scope: string, message: string): void {
    this.log('info', scope, message);
  }

  warn(scope: string, message: string): void {
    this.log('warn', scope, message);
  }

  error(scope: string, message: string): void {
    this.log('error', scope, message);
  }

  getRecent(limit = 80): LogEntry[] {
    return this.ring.slice(-limit).reverse();
  }
}
