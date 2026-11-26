import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createStoragePaths, SettingsRepository } from '../../src/services/storage/settings-repo.js';
import { SecretStore, type SafeStorageAdapter } from '../../src/services/storage/secret-store.js';
import { SqliteStore } from '../../src/services/storage/sqlite-store.js';
import { ConversationsRepository } from '../../src/services/memory/conversations-repo.js';
import { MemoryRepository } from '../../src/services/memory/memory-repo.js';
import { ProjectsRepository } from '../../src/services/projects/projects-repo.js';
import { TasksRepository } from '../../src/services/tasks/tasks-repo.js';

let tempDir = '';

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aura-test-'));
});

afterEach(async () => {
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

describe('Local Storage Repositories & Persistence', () => {
  it('saves, reloads, and recovers corrupted settings cleanly', async () => {
    const paths = createStoragePaths(tempDir);
    const repo1 = new SettingsRepository(paths.settingsDir);
    await repo1.load();
    await repo1.update({
      general: { ...repo1.getSnapshot().general, userDisplayName: 'Shuharthu', onboardingCompleted: true },
    });

    const repo2 = new SettingsRepository(paths.settingsDir);
    const loaded = await repo2.load();
    expect(loaded.general.userDisplayName).toBe('Shuharthu');
    expect(loaded.ai.freeOnlyMode).toBe(true);
    expect(loaded.privacy.screenVisionEnabled).toBe(false);
    expect(loaded.remote.enabled).toBe(false);

    // Corrupt primary settings file and verify graceful recovery
    await fs.writeFile(path.join(paths.settingsDir, 'settings.json'), '{broken-json', 'utf8');
    const repo3 = new SettingsRepository(paths.settingsDir);
    const recovered = await repo3.load();
    expect(recovered.schemaVersion).toBe(1);
  });

  it('enforces OS encryption availability in SecretStore without plaintext fallback', async () => {
    const paths = createStoragePaths(tempDir);
    const unavailableAdapter: SafeStorageAdapter = {
      isEncryptionAvailable: () => false,
      encryptString: () => Buffer.alloc(0),
      decryptString: () => '',
    };
    const blockedStore = new SecretStore(paths.settingsDir, unavailableAdapter);
    const blockedRes = await blockedStore.setApiKey('AIzaSyDummyValidLengthKey123456');
    expect(blockedRes.ok).toBe(false);
    expect(blockedRes.error).toMatch(/Refusing plaintext/i);

    const xorAdapter: SafeStorageAdapter = {
      isEncryptionAvailable: () => true,
      encryptString: (plain) => Buffer.from(plain.split('').reverse().join(''), 'utf8'),
      decryptString: (buf) => buf.toString('utf8').split('').reverse().join(''),
    };
    const workingStore = new SecretStore(paths.settingsDir, xorAdapter);
    const okRes = await workingStore.setApiKey('AIzaSyDummyValidLengthKey123456');
    expect(okRes.ok).toBe(true);
    expect(okRes.status.configured).toBe(true);
    expect(okRes.status.maskedHint).toBe('AIza••••3456');

    const reloadedStore = new SecretStore(paths.settingsDir, xorAdapter);
    await reloadedStore.load();
    expect(reloadedStore.getApiKeyInternal()).toBe('AIzaSyDummyValidLengthKey123456');
  });

  it('persists memories, blocks secrets, and retrieves project notes after reload', async () => {
    const paths = createStoragePaths(tempDir);
    const memRepo = new MemoryRepository(paths.memoriesDir);
    await memRepo.load();

    const blocked = await memRepo.create({
      category: 'approved-personal',
      title: 'Key',
      content: 'API key: AIzaSySecretValue1234567890ABCDEF',
      approved: true,
    });
    expect(blocked.ok).toBe(false);

    const saved = await memRepo.create({
      category: 'interests',
      title: 'Adobe Illustrator',
      content: 'Prefers vector illustration and ToonJhinuk YouTube art.',
      approved: true,
    });
    expect(saved.ok).toBe(true);

    const projRepo = new ProjectsRepository(paths.projectsDir);
    await projRepo.load();
    await projRepo.create({
      name: 'AURA Desktop Agent',
      category: 'AI',
      description: 'Bilingual personal AI companion',
      memorySummary: 'Finished Phase 6 persistence tests.',
      notes: 'Next up: verify Screen Vision and installer.',
    });

    const taskRepo = new TasksRepository(paths.tasksDir);
    await taskRepo.load();
    await taskRepo.create({ title: 'Finish ToonJhinuk thumbnail', priority: 'high' });

    // Simulate app restart
    const memReloaded = new MemoryRepository(paths.memoriesDir);
    await memReloaded.load();
    expect(memReloaded.list({ search: 'Illustrator' })).toHaveLength(1);

    const projReloaded = new ProjectsRepository(paths.projectsDir);
    await projReloaded.load();
    const matches = projReloaded.findRelevantProjects('আমার AURA project-এর কাজ কোথায় শেষ হয়েছিল?');
    expect(matches).toHaveLength(1);
    expect(matches[0].memorySummary).toContain('Phase 6');

    const taskReloaded = new TasksRepository(paths.tasksDir);
    await taskReloaded.load();
    expect(taskReloaded.list()).toHaveLength(1);
  });

  it('persists SQLite WASM conversations, messages, edits, and search across restarts', async () => {
    const paths = createStoragePaths(tempDir);
    const sql1 = new SqliteStore(paths.conversationsDir);
    await sql1.init();
    const convs1 = new ConversationsRepository(sql1);
    const thread = await convs1.createConversation({ title: 'Bilingual Test', personaId: 'girlfriend' });
    const msg1 = await convs1.addMessage({
      conversationId: thread.id,
      role: 'user',
      content: 'AURA, তুমি আছো?',
    });
    await convs1.addMessage({
      conversationId: thread.id,
      role: 'assistant',
      content: 'হ্যাঁ, আমি আছি! বলো, কী খবর?',
      modelId: 'gemini-3.5-flash-lite',
    });
    await convs1.editMessage(msg1.id, 'AURA, তুমি কেমন আছো?');
    sql1.close();

    const sql2 = new SqliteStore(paths.conversationsDir);
    await sql2.init();
    const convs2 = new ConversationsRepository(sql2);
    expect(convs2.listConversations()).toHaveLength(1);
    const loadedMsgs = convs2.getMessages(thread.id);
    expect(loadedMsgs).toHaveLength(2);
    expect(loadedMsgs[0].content).toBe('AURA, তুমি কেমন আছো?');
    expect(convs2.searchMessages('খবর')).toHaveLength(1);
    sql2.close();
  });
});
