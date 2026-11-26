import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BriefingService } from '../../src/services/briefing/briefing-service.js';
import { DevicesRepository } from '../../src/services/remote/devices-repo.js';
import { MobileRemoteServer } from '../../src/services/remote/remote-server.js';
import { createStoragePaths, SettingsRepository } from '../../src/services/storage/settings-repo.js';
import { MemoryRepository } from '../../src/services/memory/memory-repo.js';
import { ProjectsRepository } from '../../src/services/projects/projects-repo.js';
import { TasksRepository } from '../../src/services/tasks/tasks-repo.js';
import { buildSystemInstruction } from '../../src/services/personality/system-prompts/personality-engine.js';

let tempDir = '';

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'aura-int-'));
});

afterEach(async () => {
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

describe('Daily Briefing RSS Service', () => {
  it('parses RSS 2.0 XML and surfaces real errors when feeds fail', async () => {
    const paths = createStoragePaths(tempDir);
    const sampleRss = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0">
        <channel>
          <title>Sample Tech RSS</title>
          <item>
            <title>Gemini 3.8 Live Launches</title>
            <link>https://ai.google.dev/gemini-api/docs/live</link>
            <description><![CDATA[<p>Real-time low latency voice API.</p>]]></description>
            <pubDate>Thu, 26 Nov 2026 06:00:00 GMT</pubDate>
          </item>
        </channel>
      </rss>`;

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('good.example')) {
        return new Response(sampleRss, { status: 200 });
      }
      return new Response('Not Found', { status: 404 });
    };

    const briefing = new BriefingService(paths.briefingsDir, undefined, mockFetch);
    await briefing.load();
    const res = await briefing.refreshFromFeeds(
      [
        { id: '1', name: 'Good Feed', url: 'https://good.example/rss.xml', category: 'AI & Tech', enabled: true },
        { id: '2', name: 'Broken Feed', url: 'https://bad.example/rss.xml', category: 'AI & Tech', enabled: true },
      ],
      ['AI & Tech'],
    );

    expect(res.cards).toHaveLength(1);
    expect(res.cards[0].title).toBe('Gemini 3.8 Live Launches');
    expect(res.cards[0].url).toBe('https://ai.google.dev/gemini-api/docs/live');
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0].feed).toBe('Broken Feed');
  });
});

describe('Mobile Remote Authenticated Server', () => {
  it('enforces pairing code auth, rejects unauthorized WebSockets, relays chat, and revokes devices', async () => {
    const paths = createStoragePaths(tempDir);
    const devicesRepo = new DevicesRepository(paths.devicesDir);
    await devicesRepo.load();

    const syncedTasks = [{ id: 'task_1', title: 'Test Task', completed: false }];
    const remote = new MobileRemoteServer(
      devicesRepo,
      async (text) => `Echo from AURA: ${text}`,
      undefined,
      {
        getInfo: () => ({ appName: 'AURA Test Host', allowSafeToolsFromMobile: false }),
        getSyncSnapshot: () => ({ memories: [], projects: [], tasks: syncedTasks, briefings: [], conversations: [] }),
        createTask: async (input) => {
          const item = { id: 'task_2', title: input.title, completed: false };
          syncedTasks.push(item);
          return { ok: true, task: item };
        },
        toggleTask: async (id, completed) => {
          const found = syncedTasks.find((t) => t.id === id);
          if (!found) return null;
          found.completed = completed;
          return found;
        },
        createMemory: async (input) => ({ ok: true, item: { id: 'mem_1', ...input } }),
        executeSafeAction: async () => {
          throw new Error('Safe desktop actions from Mobile are disabled');
        },
      },
    );
    const status = await remote.start(0);
    const baseUrl = `http://127.0.0.1:${status.port}`;

    try {
      // 0. Reject unauthenticated /api/sync
      const unauthSync = await fetch(`${baseUrl}/api/sync`);
      expect(unauthSync.status).toBe(401);
      // 1. Reject invalid pairing code
      const badPair = await fetch(`${baseUrl}/api/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairingCode: 'WRONG999', deviceName: 'Rogue' }),
      });
      expect(badPair.status).toBe(403);

      // 2. Reject unauthenticated WebSocket
      await expect(
        new Promise<void>((resolve, reject) => {
          const ws = new WebSocket(`ws://127.0.0.1:${status.port}/ws?token=invalid`);
          ws.once('open', () => reject(new Error('Should not open')));
          ws.once('error', () => resolve());
          ws.once('close', () => resolve());
        }),
      ).resolves.toBeUndefined();

      // 3. Pair with real pairing code
      const goodPair = await fetch(`${baseUrl}/api/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairingCode: status.pairingCode, deviceName: 'Pixel Phone' }),
      });
      expect(goodPair.status).toBe(200);
      const { token, device } = (await goodPair.json()) as { token: string; device: { id: string } };
      expect(token.length).toBeGreaterThan(20);

      // 4. Connect authenticated WebSocket and send chat
      const ws = new WebSocket(`ws://127.0.0.1:${status.port}/ws?token=${encodeURIComponent(token)}`);
      await new Promise<void>((resolve, reject) => {
        ws.once('open', () => resolve());
        ws.once('error', reject);
      });

      const replyPromise = new Promise<string>((resolve) => {
        ws.once('message', (data) => {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'reply') resolve(msg.text);
        });
      });
      ws.send(JSON.stringify({ type: 'chat', text: 'হ্যালো অরা!' }));
      expect(await replyPromise).toBe('Echo from AURA: হ্যালো অরা!');

      // 4b. Test Bearer-authenticated sync & task creation + action block
      const syncRes = await fetch(`${baseUrl}/api/sync`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(syncRes.status).toBe(200);
      const syncJson = (await syncRes.json()) as { tasks: Array<{ title: string }> };
      expect(syncJson.tasks).toHaveLength(1);

      const addTaskRes = await fetch(`${baseUrl}/api/sync/tasks`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Synced From Phone' }),
      });
      expect(addTaskRes.status).toBe(200);

      const blockedAction = await fetch(`${baseUrl}/api/remote/action`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'get_system_stats', args: {} }),
      });
      expect(blockedAction.status).toBe(403);

      // 5. Revoke device and verify socket closes
      const closedPromise = new Promise<number>((resolve) => {
        ws.once('close', (code) => resolve(code));
      });
      await remote.revokeAndDisconnect(device.id);
      expect(await closedPromise).toBe(4003);
    } finally {
      await remote.stop();
    }
  });
});

describe('Girlfriend Companion Personality Prompt Engine', () => {
  it('injects bilingual instructions, approved memories, projects, and ethical boundaries', async () => {
    const paths = createStoragePaths(tempDir);
    const settingsRepo = new SettingsRepository(paths.settingsDir);
    const settings = await settingsRepo.load();
    const memoryRepo = new MemoryRepository(paths.memoriesDir);
    await memoryRepo.load();
    await memoryRepo.create({
      category: 'interests',
      title: 'Adobe Photoshop',
      content: 'Designs thumbnails for ToonJhinuk YouTube.',
      approved: true,
    });
    const projectsRepo = new ProjectsRepository(paths.projectsDir);
    await projectsRepo.load();
    const tasksRepo = new TasksRepository(paths.tasksDir);
    await tasksRepo.load();

    const prompt = buildSystemInstruction({
      settings,
      memoryRepo,
      projectsRepo,
      tasksRepo,
      mode: 'voice',
    });

    expect(prompt).toContain('Girlfriend Companion');
    expect(prompt).toContain('Bengali');
    expect(prompt).toContain('Adobe Photoshop');
    expect(prompt).toContain('Never claim to possess human consciousness');
    expect(prompt).toContain('NEVER read raw URLs');
  });
});
