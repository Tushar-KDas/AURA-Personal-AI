import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { atomicWriteBytes } from './atomic-json.js';
import type { AuraLogger } from './logger.js';

const require = createRequire(import.meta.url);

function resolveSqlWasmPath(): string {
  const candidates: string[] = [];
  try {
    const resolved = require.resolve('sql.js/dist/sql-wasm.wasm');
    candidates.push(resolved);
    candidates.push(resolved.replace('app.asar', 'app.asar.unpacked'));
  } catch {
    // ignore
  }
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resourcesPath) {
    candidates.push(
      path.join(resourcesPath, 'app.asar.unpacked', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
      path.join(resourcesPath, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    );
  }
  candidates.push(path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'));

  for (const candidate of candidates) {
    if (fsSync.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`Could not locate sql-wasm.wasm. Checked: ${candidates.join(', ')}`);
}

export class SqliteStore {
  private sqlJs: SqlJsStatic | null = null;
  private db: Database | null = null;
  private readonly dbPath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(
    conversationsDir: string,
    private readonly logger?: AuraLogger,
  ) {
    this.dbPath = path.join(conversationsDir, 'history.sqlite');
  }

  async init(): Promise<void> {
    if (this.db) return;
    const wasmPath = resolveSqlWasmPath();
    const wasmBinary = await fs.readFile(wasmPath);
    this.sqlJs = await initSqlJs({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) });

    try {
      const existing = await fs.readFile(this.dbPath);
      this.db = new this.sqlJs.Database(new Uint8Array(existing));
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        this.logger?.warn('sqlite', `Corrupted or unreadable SQLite DB, creating fresh database: ${String(err)}`);
      }
      this.db = new this.sqlJs.Database();
    }

    this.db.run(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        persona_id TEXT NOT NULL,
        project_id TEXT,
        previous_interaction_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        language TEXT,
        tool_calls_json TEXT,
        model_id TEXT,
        created_at TEXT NOT NULL,
        edited_at TEXT,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);
    `);

    await this.persist();
  }

  getDatabase(): Database {
    if (!this.db) {
      throw new Error('SqliteStore has not been initialized.');
    }
    return this.db;
  }

  async persist(): Promise<void> {
    if (!this.db) return;
    const bytes = this.db.export();
    this.writeQueue = this.writeQueue.then(() => atomicWriteBytes(this.dbPath, bytes));
    await this.writeQueue;
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}
