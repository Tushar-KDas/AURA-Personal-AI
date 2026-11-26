import crypto from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import type { PairedDevice } from '../../shared/types/index.js';
import { atomicWriteText, readValidatedJson } from '../storage/atomic-json.js';
import type { AuraLogger } from '../storage/logger.js';

interface StoredDevice extends PairedDevice {
  tokenHash: string;
}

const DevicesStoreSchema = z.object({
  schemaVersion: z.number().int().min(1),
  devices: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      userAgent: z.string(),
      pairedAt: z.string(),
      lastSeenAt: z.string(),
      expiresAt: z.string(),
      revoked: z.boolean(),
      tokenHash: z.string(),
    }),
  ),
});

export function hashDeviceToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export class DevicesRepository {
  private readonly filePath: string;
  private devices: StoredDevice[] = [];

  constructor(
    devicesDir: string,
    private readonly logger?: AuraLogger,
  ) {
    this.filePath = path.join(devicesDir, 'devices.json');
  }

  async load(): Promise<PairedDevice[]> {
    const stored = await readValidatedJson(
      this.filePath,
      DevicesStoreSchema,
      { schemaVersion: 1, devices: [] },
      (err) => this.logger?.warn('remote', `Recovered devices store: ${String(err)}`),
    );
    this.devices = stored.devices;
    return this.listPublic();
  }

  listPublic(): PairedDevice[] {
    return this.devices.map(({ tokenHash: _hash, ...pub }) => pub);
  }

  async registerDevice(input: { name: string; userAgent: string; ttlHours?: number }): Promise<{
    device: PairedDevice;
    rawToken: string;
  }> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + (input.ttlHours ?? 12) * 3600 * 1000).toISOString();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const stored: StoredDevice = {
      id: `dev_${crypto.randomUUID()}`,
      name: input.name.slice(0, 60) || 'Mobile Companion',
      userAgent: input.userAgent.slice(0, 120) || 'Unknown Browser',
      pairedAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
      expiresAt,
      revoked: false,
      tokenHash: hashDeviceToken(rawToken),
    };
    this.devices.unshift(stored);
    await this.save();
    const { tokenHash: _hash, ...pub } = stored;
    return { device: pub, rawToken };
  }

  async verifyToken(rawToken: string): Promise<PairedDevice | null> {
    if (!rawToken || rawToken.length < 16) return null;
    const hash = hashDeviceToken(rawToken);
    const idx = this.devices.findIndex((d) => !d.revoked && d.tokenHash === hash);
    if (idx === -1) return null;
    const found = this.devices[idx];
    if (Date.parse(found.expiresAt) <= Date.now()) {
      return null;
    }
    this.devices[idx] = { ...found, lastSeenAt: new Date().toISOString() };
    await this.save();
    const { tokenHash: _hash, ...pub } = this.devices[idx];
    return pub;
  }

  async revokeDevice(id: string): Promise<boolean> {
    const idx = this.devices.findIndex((d) => d.id === id);
    if (idx === -1) return false;
    this.devices[idx] = { ...this.devices[idx], revoked: true };
    await this.save();
    return true;
  }

  private async save(): Promise<void> {
    await atomicWriteText(
      this.filePath,
      JSON.stringify({ schemaVersion: 1, devices: this.devices }, null, 2),
    );
  }
}
