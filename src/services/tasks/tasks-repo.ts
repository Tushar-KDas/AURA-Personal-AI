import crypto from 'node:crypto';
import path from 'node:path';
import { z } from 'zod';
import type { ProjectTask } from '../../shared/types/index.js';
import { TaskInputSchema } from '../../shared/schemas/index.js';
import { atomicWriteText, readValidatedJson } from '../storage/atomic-json.js';
import type { AuraLogger } from '../storage/logger.js';

const TaskStoreSchema = z.object({
  schemaVersion: z.number().int().min(1),
  items: z.array(
    z.object({
      id: z.string(),
      projectId: z.string().nullable(),
      title: z.string(),
      completed: z.boolean(),
      priority: z.enum(['low', 'medium', 'high']),
      dueDate: z.string().nullable(),
      notes: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
});

export class TasksRepository {
  private readonly filePath: string;
  private items: ProjectTask[] = [];

  constructor(
    tasksDir: string,
    private readonly logger?: AuraLogger,
  ) {
    this.filePath = path.join(tasksDir, 'tasks.json');
  }

  async load(): Promise<ProjectTask[]> {
    const data = await readValidatedJson(
      this.filePath,
      TaskStoreSchema,
      { schemaVersion: 1, items: [] },
      (err) => this.logger?.warn('tasks', `Recovered tasks JSON: ${String(err)}`),
    );
    this.items = data.items;
    return this.list();
  }

  list(filter?: { projectId?: string | null; completed?: boolean }): ProjectTask[] {
    let list = [...this.items];
    if (filter?.projectId !== undefined) {
      list = list.filter((t) => t.projectId === filter.projectId);
    }
    if (filter?.completed !== undefined) {
      list = list.filter((t) => t.completed === filter.completed);
    }
    return list.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }

  async create(rawInput: unknown): Promise<{ ok: boolean; task?: ProjectTask; error?: string }> {
    const parsed = TaskInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid task payload.' };
    }
    const now = new Date().toISOString();
    const task: ProjectTask = {
      id: `task_${crypto.randomUUID()}`,
      projectId: parsed.data.projectId,
      title: parsed.data.title,
      completed: parsed.data.completed,
      priority: parsed.data.priority,
      dueDate: parsed.data.dueDate,
      notes: parsed.data.notes,
      createdAt: now,
      updatedAt: now,
    };
    this.items.unshift(task);
    await this.save();
    return { ok: true, task };
  }

  async update(
    id: string,
    patch: Partial<Omit<ProjectTask, 'id' | 'createdAt'>>,
  ): Promise<ProjectTask | null> {
    const idx = this.items.findIndex((t) => t.id === id);
    if (idx === -1) return null;
    const updated: ProjectTask = {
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
    this.items = this.items.filter((t) => t.id !== id);
    if (this.items.length === before) return false;
    await this.save();
    return true;
  }

  private async save(): Promise<void> {
    await atomicWriteText(
      this.filePath,
      JSON.stringify({ schemaVersion: 1, items: this.items }, null, 2),
    );
  }
}
