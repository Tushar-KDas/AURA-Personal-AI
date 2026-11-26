import crypto from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import type { MemoryCategory, MemoryItem } from '../../shared/types/index.js';
import { MemoryCategorySchema, MemoryInputSchema } from '../../shared/schemas/index.js';
import { containsSensitiveSecretContent } from '../../shared/utilities/redact.js';
import { atomicWriteText, readValidatedJson } from '../storage/atomic-json.js';
import type { AuraLogger } from '../storage/logger.js';

const MemoryStoreSchema = z.object({
  schemaVersion: z.number().int().min(1),
  items: z.array(
    z.object({
      id: z.string(),
      category: MemoryCategorySchema,
      title: z.string(),
      content: z.string(),
      tags: z.array(z.string()),
      approved: z.boolean(),
      source: z.enum(['user', 'ai-suggested']),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
});

export class MemoryRepository {
  private readonly filePath: string;
  private items: MemoryItem[] = [];

  constructor(
    memoriesDir: string,
    private readonly logger?: AuraLogger,
  ) {
    this.filePath = path.join(memoriesDir, 'memories.json');
  }

  async load(): Promise<MemoryItem[]> {
    const data = await readValidatedJson(
      this.filePath,
      MemoryStoreSchema,
      { schemaVersion: 1, items: [] },
      (err) => this.logger?.warn('memory', `Recovered memory store from invalid JSON: ${String(err)}`),
    );
    this.items = data.items;
    return this.list();
  }

  list(filter?: { category?: MemoryCategory; approvedOnly?: boolean; search?: string }): MemoryItem[] {
    let res = [...this.items];
    if (filter?.category) {
      res = res.filter((m) => m.category === filter.category);
    }
    if (filter?.approvedOnly) {
      res = res.filter((m) => m.approved);
    }
    if (filter?.search?.trim()) {
      const q = filter.search.trim().toLowerCase();
      res = res.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.content.toLowerCase().includes(q) ||
          m.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    return res.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async create(rawInput: unknown): Promise<{ ok: boolean; item?: MemoryItem; error?: string }> {
    const parsed = MemoryInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid memory input.' };
    }

    const combined = `${parsed.data.title} ${parsed.data.content}`;
    if (containsSensitiveSecretContent(combined)) {
      return {
        ok: false,
        error: 'Blocked saving potential password, API key, payment card, or secret credential to Memory.',
      };
    }

    const now = new Date().toISOString();
    const item: MemoryItem = {
      id: `mem_${crypto.randomUUID()}`,
      category: parsed.data.category,
      title: parsed.data.title,
      content: parsed.data.content,
      tags: parsed.data.tags,
      approved: parsed.data.approved,
      source: parsed.data.source,
      createdAt: now,
      updatedAt: now,
    };
    this.items.unshift(item);
    await this.save();
    return { ok: true, item };
  }

  async update(
    id: string,
    patch: Partial<Pick<MemoryItem, 'category' | 'title' | 'content' | 'tags' | 'approved'>>,
  ): Promise<{ ok: boolean; item?: MemoryItem; error?: string }> {
    const idx = this.items.findIndex((m) => m.id === id);
    if (idx === -1) return { ok: false, error: 'Memory item not found.' };

    const nextTitle = patch.title ?? this.items[idx].title;
    const nextContent = patch.content ?? this.items[idx].content;
    if (containsSensitiveSecretContent(`${nextTitle} ${nextContent}`)) {
      return { ok: false, error: 'Blocked saving sensitive credential material in Memory.' };
    }

    const updated: MemoryItem = {
      ...this.items[idx],
      ...patch,
      title: nextTitle,
      content: nextContent,
      updatedAt: new Date().toISOString(),
    };
    this.items[idx] = updated;
    await this.save();
    return { ok: true, item: updated };
  }

  async approve(id: string, approved: boolean): Promise<MemoryItem | null> {
    const res = await this.update(id, { approved });
    return res.item ?? null;
  }

  async delete(id: string): Promise<boolean> {
    const before = this.items.length;
    this.items = this.items.filter((m) => m.id !== id);
    if (this.items.length === before) return false;
    await this.save();
    return true;
  }

  async clearAll(): Promise<void> {
    this.items = [];
    await this.save();
  }

  exportJson(): string {
    return JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), items: this.items }, null, 2);
  }

  async importJson(rawJson: string): Promise<{ imported: number; skippedSensitive: number }> {
    const parsedJson = JSON.parse(rawJson);
    const validated = MemoryStoreSchema.parse(parsedJson);
    const existingIds = new Set(this.items.map((i) => i.id));
    let imported = 0;
    let skippedSensitive = 0;

    for (const item of validated.items) {
      if (containsSensitiveSecretContent(`${item.title} ${item.content}`)) {
        skippedSensitive++;
        continue;
      }
      if (!existingIds.has(item.id)) {
        this.items.push(item);
        existingIds.add(item.id);
        imported++;
      }
    }
    await this.save();
    return { imported, skippedSensitive };
  }

  buildPromptContext(maxItems = 25): string {
    const approved = this.list({ approvedOnly: true }).slice(0, maxItems);
    if (approved.length === 0) {
      return 'No approved long-term user memories saved yet.';
    }
    return approved.map((m) => `- [${m.category}] ${m.title}: ${m.content}`).join('\n');
  }

  private async save(): Promise<void> {
    await atomicWriteText(
      this.filePath,
      JSON.stringify({ schemaVersion: 1, items: this.items }, null, 2),
    );
  }
}
