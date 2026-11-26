import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { atomicWriteText, readValidatedJson } from './atomic-json.js';
import { maskSecretHint } from '../../shared/utilities/redact.js';
import type { ApiKeyStatus } from '../../shared/types/index.js';
import type { AuraLogger } from './logger.js';

export interface SafeStorageAdapter {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

const CredentialMetadataSchema = z.object({
  encryptedApiKeyBase64: z.string().min(1),
  maskedHint: z.string(),
  updatedAt: z.string(),
  lastTestedAt: z.string().nullable(),
  lastTestSuccess: z.boolean().nullable(),
  lastTestMessage: z.string().nullable(),
});

type CredentialMetadata = z.infer<typeof CredentialMetadataSchema>;

export class SecretStore {
  private readonly credPath: string;
  private cachedPlainKey: string | null = null;
  private metadata: CredentialMetadata | null = null;

  constructor(
    settingsDir: string,
    private readonly safeStorage: SafeStorageAdapter,
    private readonly logger?: AuraLogger,
  ) {
    this.credPath = path.join(settingsDir, 'credentials.enc.json');
  }

  isEncryptionAvailable(): boolean {
    try {
      return this.safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  async load(): Promise<void> {
    this.metadata = await readValidatedJson<CredentialMetadata | null>(
      this.credPath,
      CredentialMetadataSchema.nullable(),
      null,
      (err) => this.logger?.warn('secrets', `Failed to parse credential file: ${String(err)}`),
    );

    if (this.metadata && this.isEncryptionAvailable()) {
      try {
        const cipher = Buffer.from(this.metadata.encryptedApiKeyBase64, 'base64');
        this.cachedPlainKey = this.safeStorage.decryptString(cipher);
      } catch (err) {
        this.cachedPlainKey = null;
        this.logger?.error('secrets', `Unable to decrypt stored API key: ${String(err)}`);
      }
    }
  }

  async setApiKey(rawKey: string): Promise<{ ok: boolean; error?: string; status: ApiKeyStatus }> {
    const trimmed = rawKey.trim();
    if (trimmed.length < 16) {
      return {
        ok: false,
        error: 'The provided API key looks too short. Please paste your valid Google AI Studio key.',
        status: this.getStatus(),
      };
    }

    if (!this.isEncryptionAvailable()) {
      this.logger?.error('secrets', 'Refused to save API key because OS credential encryption is unavailable.');
      return {
        ok: false,
        error:
          'OS-protected encryption (Electron safeStorage) is unavailable on this session. Refusing plaintext credential fallback.',
        status: this.getStatus(),
      };
    }

    const encrypted = this.safeStorage.encryptString(trimmed);
    const nextMeta: CredentialMetadata = {
      encryptedApiKeyBase64: encrypted.toString('base64'),
      maskedHint: maskSecretHint(trimmed),
      updatedAt: new Date().toISOString(),
      lastTestedAt: null,
      lastTestSuccess: null,
      lastTestMessage: null,
    };

    await atomicWriteText(this.credPath, JSON.stringify(nextMeta, null, 2));
    this.metadata = nextMeta;
    this.cachedPlainKey = trimmed;
    this.logger?.info('secrets', `Stored encrypted Gemini API key (${nextMeta.maskedHint}).`);
    return { ok: true, status: this.getStatus() };
  }

  async recordTestResult(success: boolean, message: string): Promise<ApiKeyStatus> {
    if (!this.metadata) {
      return this.getStatus();
    }
    this.metadata = {
      ...this.metadata,
      lastTestedAt: new Date().toISOString(),
      lastTestSuccess: success,
      lastTestMessage: message,
    };
    await atomicWriteText(this.credPath, JSON.stringify(this.metadata, null, 2));
    return this.getStatus();
  }

  async clearApiKey(): Promise<ApiKeyStatus> {
    this.cachedPlainKey = null;
    this.metadata = null;
    await fs.unlink(this.credPath).catch(() => {});
    await fs.unlink(`${this.credPath}.bak`).catch(() => {});
    this.logger?.info('secrets', 'Cleared stored Gemini API key.');
    return this.getStatus();
  }

  getApiKeyInternal(): string | null {
    return this.cachedPlainKey;
  }

  getStatus(): ApiKeyStatus {
    return {
      configured: Boolean(this.cachedPlainKey),
      encryptionAvailable: this.isEncryptionAvailable(),
      lastTestedAt: this.metadata?.lastTestedAt ?? null,
      lastTestSuccess: this.metadata?.lastTestSuccess ?? null,
      lastTestMessage: this.metadata?.lastTestMessage ?? null,
      maskedHint: this.metadata?.maskedHint ?? null,
    };
  }
}
