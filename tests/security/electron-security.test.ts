import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// Mock electron runtime module so desktop-tool-registry and security guards can be audited directly under Vitest
vi.mock('electron', () => ({
  clipboard: {
    writeText: vi.fn(),
    readText: vi.fn(() => 'mocked clipboard'),
  },
  shell: {
    openExternal: vi.fn(async () => {}),
  },
}));

import { assertTrustedIpcSender, isTrustedRendererUrl } from '../../src/main/security/guards.js';
import { createStoragePaths, SettingsRepository } from '../../src/services/storage/settings-repo.js';
import { MemoryRepository } from '../../src/services/memory/memory-repo.js';
import { ProjectsRepository } from '../../src/services/projects/projects-repo.js';
import { TasksRepository } from '../../src/services/tasks/tasks-repo.js';
import { DesktopToolRegistry } from '../../src/tools/desktop-tool-registry.js';

describe('Electron Security Guards', () => {
  it('accepts only trusted dist file:// or configured devServer origin', () => {
    const prodCtx = { devServerUrl: null, distDir: 'D:\\AURA-Personal-AI\\dist' };
    expect(isTrustedRendererUrl('file:///D:/AURA-Personal-AI/dist/index.html', prodCtx)).toBe(true);
    expect(isTrustedRendererUrl('file:///D:/AURA-Personal-AI/dist/mascot.html', prodCtx)).toBe(true);
    expect(isTrustedRendererUrl('file:///C:/Windows/System32/cmd.exe', prodCtx)).toBe(false);
    expect(isTrustedRendererUrl('https://evil.example.com/phish.html', prodCtx)).toBe(false);

    const devCtx = { devServerUrl: 'http://localhost:5173', distDir: 'D:\\AURA-Personal-AI\\dist' };
    expect(isTrustedRendererUrl('http://localhost:5173/index.html', devCtx)).toBe(true);
    expect(isTrustedRendererUrl('http://localhost:8080/index.html', devCtx)).toBe(false);
  });

  it('rejects untrusted IPC sender frames', () => {
    const prodCtx = { devServerUrl: null, distDir: 'D:\\AURA-Personal-AI\\dist' };
    const fakeEvent = {
      senderFrame: { url: 'https://untrusted.example.com' },
      sender: { getURL: () => 'https://untrusted.example.com' },
    } as never;
    expect(() => assertTrustedIpcSender(fakeEvent, prodCtx)).toThrow(/Blocked untrusted IPC sender/i);
  });

  it('verifies preload and window security flags exist in source', async () => {
    const windowMgrSrc = await fs.readFile(path.resolve('src/main/windows/window-manager.ts'), 'utf8');
    expect(windowMgrSrc).toContain('contextIsolation: true');
    expect(windowMgrSrc).toContain('nodeIntegration: false');
    expect(windowMgrSrc).toContain('sandbox: true');
    expect(windowMgrSrc).toContain('webSecurity: true');

    const preloadSrc = await fs.readFile(path.resolve('src/preload/index.ts'), 'utf8');
    expect(preloadSrc).not.toContain('ipcRenderer.send(');
    expect(preloadSrc).not.toMatch(/exposeInMainWorld\([^)]*ipcRenderer/);
  });
});

describe('Tool Allowlist & Approval Enforcement', () => {
  it('blocks unlisted tools, arbitrary executables, unsafe URLs, and unapproved clipboard reads', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'aura-sec-'));
    try {
      const paths = createStoragePaths(tmp);
      const settingsRepo = new SettingsRepository(paths.settingsDir);
      await settingsRepo.load();
      const memoryRepo = new MemoryRepository(paths.memoriesDir);
      await memoryRepo.load();
      const projectsRepo = new ProjectsRepository(paths.projectsDir);
      await projectsRepo.load();
      const tasksRepo = new TasksRepository(paths.tasksDir);
      await tasksRepo.load();

      const registry = new DesktopToolRegistry(settingsRepo, memoryRepo, projectsRepo, tasksRepo);

      const shellAttempt = await registry.execute('run_powershell', { cmd: 'whoami' });
      expect(shellAttempt.success).toBe(false);
      expect(shellAttempt.error).toMatch(/not in AURA's allowlisted/i);

      const unknownApp = await registry.execute('open_app', { applicationName: 'cmd.exe' });
      expect(unknownApp.success).toBe(false);
      expect(unknownApp.error).toMatch(/not in the approved/i);

      const unsafeSite = await registry.execute('open_website', { url: 'javascript:alert(1)' });
      expect(unsafeSite.success).toBe(false);
      expect(unsafeSite.error).toMatch(/Unsafe URL scheme/i);

      const unapprovedClipboard = await registry.execute('clipboard_read', {});
      expect(unapprovedClipboard.success).toBe(false);
      expect(unapprovedClipboard.requiresApproval).toBe(true);

      const sysStats = await registry.execute('get_system_stats', {});
      expect(sysStats.success).toBe(true);
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });
});
