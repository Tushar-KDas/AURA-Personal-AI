import crypto from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import type { ProjectItem } from '../../shared/types/index.js';
import { ProjectInputSchema } from '../../shared/schemas/index.js';
import { atomicWriteText, readValidatedJson } from '../storage/atomic-json.js';
import type { AuraLogger } from '../storage/logger.js';

const ProjectStoreSchema = z.object({
  schemaVersion: z.number().int().min(1),
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string(),
      category: z.string(),
      status: z.enum(['active', 'paused', 'completed', 'archived']),
      priority: z.enum(['low', 'medium', 'high']),
      notes: z.string(),
      memorySummary: z.string(),
      linkedConversationIds: z.array(z.string()),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
});

export class ProjectsRepository {
  private readonly filePath: string;
  private items: ProjectItem[] = [];

  constructor(
    projectsDir: string,
    private readonly logger?: AuraLogger,
  ) {
    this.filePath = path.join(projectsDir, 'projects.json');
  }

  async load(): Promise<ProjectItem[]> {
    const data = await readValidatedJson(
      this.filePath,
      ProjectStoreSchema,
      { schemaVersion: 1, items: [] },
      (err) => this.logger?.warn('projects', `Recovered projects JSON: ${String(err)}`),
    );
    this.items = data.items;
    return this.list();
  }

  list(filter?: { search?: string; status?: ProjectItem['status'] | 'all' }): ProjectItem[] {
    let list = [...this.items];
    if (filter?.status && filter.status !== 'all') {
      list = list.filter((p) => p.status === filter.status);
    }
    if (filter?.search?.trim()) {
      const q = filter.search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q) ||
          p.memorySummary.toLowerCase().includes(q),
      );
    }
    return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async create(rawInput: unknown): Promise<{ ok: boolean; project?: ProjectItem; error?: string }> {
    const parsed = ProjectInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid project payload.' };
    }
    const now = new Date().toISOString();
    const project: ProjectItem = {
      id: `proj_${crypto.randomUUID()}`,
      name: parsed.data.name,
      description: parsed.data.description,
      category: parsed.data.category,
      status: parsed.data.status,
      priority: parsed.data.priority,
      notes: parsed.data.notes,
      memorySummary: parsed.data.memorySummary,
      linkedConversationIds: [],
      createdAt: now,
      updatedAt: now,
    };
    this.items.unshift(project);
    await this.save();
    return { ok: true, project };
  }

  async update(
    id: string,
    patch: Partial<Omit<ProjectItem, 'id' | 'createdAt'>>,
  ): Promise<ProjectItem | null> {
    const idx = this.items.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    const updated: ProjectItem = {
      ...this.items[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.items[idx] = updated;
    await this.save();
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const before = this.items.length;
    this.items = this.items.filter((p) => p.id !== id);
    if (this.items.length === before) return false;
    await this.save();
    return true;
  }

  findRelevantProjects(query: string): ProjectItem[] {
    const q = query.trim().toLowerCase();
    if (!q) return this.list().filter((p) => p.status !== 'archived').slice(0, 5);
    const terms = q.split(/\s+/).filter((t) => t.length >= 2);
    return this.items
      .filter((p) => {
        const hay = `${p.name} ${p.description} ${p.category} ${p.notes} ${p.memorySummary}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private async save(): Promise<void> {
    await atomicWriteText(
      this.filePath,
      JSON.stringify({ schemaVersion: 1, items: this.items }, null, 2),
    );
  }
}
