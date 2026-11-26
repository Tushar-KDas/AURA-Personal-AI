import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings } from '../../shared/types/index.js';
import { AppSettingsSchema } from '../../shared/schemas/index.js';
import { DEFAULT_SETTINGS } from '../../shared/constants/defaults.js';
import { atomicWriteText, readValidatedJson } from './atomic-json.js';
import type { AuraLogger } from './logger.js';

export interface StoragePaths {
  root: string;
  settingsDir: string;
  memoriesDir: string;
  conversationsDir: string;
  projectsDir: string;
  tasksDir: string;
  briefingsDir: string;
  devicesDir: string;
  diagnosticsDir: string;
}

export function createStoragePaths(userDataPath: string): StoragePaths {
  const root = path.join(userDataPath, 'aura-data');
  const paths: StoragePaths = {
    root,
    settingsDir: path.join(root, 'settings'),
    memoriesDir: path.join(root, 'memories'),
    conversationsDir: path.join(root, 'conversations'),
    projectsDir: path.join(root, 'projects'),
    tasksDir: path.join(root, 'tasks'),
    briefingsDir: path.join(root, 'briefings'),
    devicesDir: path.join(root, 'devices'),
    diagnosticsDir: path.join(root, 'diagnostics'),
  };
  for (const dir of Object.values(paths)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return paths;
}

export class SettingsRepository {
  private readonly filePath: string;
  private cache: AppSettings = structuredClone(DEFAULT_SETTINGS);

  constructor(
    settingsDir: string,
    private readonly logger?: AuraLogger,
  ) {
    this.filePath = path.join(settingsDir, 'settings.json');
  }

  async load(): Promise<AppSettings> {
    const loaded = await readValidatedJson(
      this.filePath,
      AppSettingsSchema,
      structuredClone(DEFAULT_SETTINGS),
      (err) => {
        this.logger?.warn('settings', `Invalid or missing settings recovered to defaults: ${String(err)}`);
      },
    );
    this.cache = this.migrate(loaded);
    return structuredClone(this.cache);
  }

  getSnapshot(): AppSettings {
    return structuredClone(this.cache);
  }

  async save(next: AppSettings): Promise<AppSettings> {
    const validated = AppSettingsSchema.parse(next);
    this.cache = validated;
    await atomicWriteText(this.filePath, JSON.stringify(validated, null, 2));
    return structuredClone(this.cache);
  }

  async update(patch: Partial<AppSettings>): Promise<AppSettings> {
    const merged: AppSettings = {
      ...this.cache,
      ...patch,
      general: { ...this.cache.general, ...(patch.general ?? {}) },
      appearance: {
        ...this.cache.appearance,
        ...(patch.appearance ?? {}),
        mascotPosition: {
          ...this.cache.appearance.mascotPosition,
          ...(patch.appearance?.mascotPosition ?? {}),
        },
      },
      ai: { ...this.cache.ai, ...(patch.ai ?? {}) },
      voice: { ...this.cache.voice, ...(patch.voice ?? {}) },
      personality: { ...this.cache.personality, ...(patch.personality ?? {}) },
      privacy: { ...this.cache.privacy, ...(patch.privacy ?? {}) },
      briefing: { ...this.cache.briefing, ...(patch.briefing ?? {}) },
      remote: { ...this.cache.remote, ...(patch.remote ?? {}) },
      customApps: patch.customApps ?? this.cache.customApps,
    };
    return this.save(merged);
  }

  private migrate(settings: AppSettings): AppSettings {
    // Future schema migrations can be applied here deterministically
    return {
      ...DEFAULT_SETTINGS,
      ...settings,
      schemaVersion: 1,
    };
  }
}
