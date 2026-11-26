import fs from 'node:fs/promises';
import os from 'node:os';
import { app, dialog, ipcMain, Menu, shell, type IpcMainInvokeEvent } from 'electron';
import { IPC_CHANNELS } from '../../shared/constants/ipc-channels.js';
import { ChatSendSchema, ScreenVisionAnalyzeSchema } from '../../shared/schemas/index.js';
import type { AppSettings, AssistantState, DiagnosticsSnapshot, MemoryCategory, PageId, ProjectItem, ProjectTask } from '../../shared/types/index.js';
import { validateExternalUrl } from '../../shared/utilities/url-safety.js';
import { assertTrustedIpcSender, type SecurityContext } from '../security/guards.js';
import type { WindowManager } from '../windows/window-manager.js';
import type { TrayManager } from '../tray/tray-manager.js';
import type { ShortcutManager } from '../shortcuts/shortcut-manager.js';
import type { SettingsRepository, StoragePaths } from '../../services/storage/settings-repo.js';
import type { SecretStore } from '../../services/storage/secret-store.js';
import type { AuraLogger } from '../../services/storage/logger.js';
import type { MemoryRepository } from '../../services/memory/memory-repo.js';
import type { ProjectsRepository } from '../../services/projects/projects-repo.js';
import type { TasksRepository } from '../../services/tasks/tasks-repo.js';
import type { ConversationsRepository } from '../../services/memory/conversations-repo.js';
import type { DesktopToolRegistry } from '../../tools/desktop-tool-registry.js';
import { detectInstalledApps } from '../../tools/desktop-tool-registry.js';
import type { GeminiService } from '../../services/ai/gemini-service.js';
import type { WindowsTtsService } from '../../services/voice/windows-tts.js';
import type { ScreenVisionService } from '../../services/vision/screen-vision.js';
import type { BriefingService } from '../../services/briefing/briefing-service.js';
import type { MobileRemoteServer } from '../../services/remote/remote-server.js';
import { buildSystemInstruction } from '../../services/personality/system-prompts/personality-engine.js';

export interface AppDependencies {
  securityCtx: SecurityContext;
  storagePaths: StoragePaths;
  logger: AuraLogger;
  settingsRepo: SettingsRepository;
  secretStore: SecretStore;
  memoryRepo: MemoryRepository;
  projectsRepo: ProjectsRepository;
  tasksRepo: TasksRepository;
  conversationsRepo: ConversationsRepository;
  toolRegistry: DesktopToolRegistry;
  geminiService: GeminiService;
  windowsTts: WindowsTtsService;
  visionService: ScreenVisionService;
  briefingService: BriefingService;
  remoteServer: MobileRemoteServer;
  windowManager: WindowManager;
  trayManager: TrayManager;
  shortcutManager: ShortcutManager;
}

export function registerIpcHandlers(deps: AppDependencies): void {
  const handle = <Args extends unknown[], Result>(
    channel: string,
    fn: (event: IpcMainInvokeEvent, ...args: Args) => Promise<Result> | Result,
  ) => {
    ipcMain.handle(channel, async (event, ...args) => {
      assertTrustedIpcSender(event, deps.securityCtx);
      return await fn(event, ...(args as Args));
    });
  };

  let currentAssistantState: { status: AssistantState; micActive: boolean; audioPlaying: boolean } = {
    status: 'ready',
    micActive: false,
    audioPlaying: false,
  };

  const setAssistantState = (next: { status: AssistantState; micActive: boolean; audioPlaying: boolean }) => {
    // Enforce truthfulness: never report listening/speaking unless mic/playback are actually active
    const normalized: { status: AssistantState; micActive: boolean; audioPlaying: boolean } = {
      status:
        next.status === 'listening' && !next.micActive
          ? 'ready'
          : next.status === 'speaking' && !next.audioPlaying
            ? 'ready'
            : next.status,
      micActive: next.micActive,
      audioPlaying: next.audioPlaying,
    };
    currentAssistantState = normalized;
    deps.windowManager.broadcast(IPC_CHANNELS.EVENT_ASSISTANT_STATE, normalized);
  };

  // Settings & Secrets
  handle(IPC_CHANNELS.SETTINGS_GET, () => deps.settingsRepo.getSnapshot());

  handle(IPC_CHANNELS.SETTINGS_UPDATE, async (_ev, patch: Partial<AppSettings>) => {
    const prev = deps.settingsRepo.getSnapshot();
    const updated = await deps.settingsRepo.update(patch);

    let shortcutResult: { ok: boolean; error?: string } | undefined;
    if (patch.voice?.pushToTalkShortcut && patch.voice.pushToTalkShortcut !== prev.voice.pushToTalkShortcut) {
      shortcutResult = deps.shortcutManager.register(updated.voice.pushToTalkShortcut);
      if (!shortcutResult.ok) {
        // Restore previous valid shortcut if conflicted
        deps.shortcutManager.register(prev.voice.pushToTalkShortcut);
        await deps.settingsRepo.update({ voice: { ...updated.voice, pushToTalkShortcut: prev.voice.pushToTalkShortcut } });
      }
    }

    if (patch.general?.launchOnStartup !== undefined && app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: updated.general.launchOnStartup });
    }

    if (patch.appearance?.mascotEnabled !== undefined) {
      deps.windowManager.setMascotVisible(updated.appearance.mascotEnabled);
    }

    deps.trayManager.rebuildMenu();
    return { settings: deps.settingsRepo.getSnapshot(), shortcutResult };
  });

  handle(IPC_CHANNELS.SETTINGS_RESET_CONSENT, async () => {
    return deps.settingsRepo.update({
      privacy: {
        ...deps.settingsRepo.getSnapshot().privacy,
        cloudUploadsConsent: false,
        cloudConsentTimestamp: null,
        microphoneConsent: false,
        screenVisionEnabled: false,
      },
    });
  });

  handle(IPC_CHANNELS.SECRETS_STATUS, () => deps.secretStore.getStatus());
  handle(IPC_CHANNELS.SECRETS_SET_API_KEY, (_ev, apiKey: string) => deps.secretStore.setApiKey(apiKey));
  handle(IPC_CHANNELS.SECRETS_CLEAR_API_KEY, () => deps.secretStore.clearApiKey());
  handle(IPC_CHANNELS.SECRETS_TEST_API_KEY, () => deps.geminiService.testConnection());

  // AI Models & Chat
  handle(IPC_CHANNELS.AI_GET_MODELS, () => deps.geminiService.getVerifiedModels());

  handle(IPC_CHANNELS.AI_STOP_CHAT, (_ev, conversationId: string) => {
    deps.geminiService.stopGeneration(conversationId);
    setAssistantState({ status: 'ready', micActive: false, audioPlaying: false });
  });

  handle(IPC_CHANNELS.AI_SEND_CHAT, async (_ev, rawPayload: unknown) => {
    const payload = ChatSendSchema.parse(rawPayload);
    const settings = deps.settingsRepo.getSnapshot();
    const conv = deps.conversationsRepo.getConversation(payload.conversationId);
    if (!conv) {
      throw new Error('Conversation not found.');
    }

    const history = deps.conversationsRepo.getMessages(payload.conversationId);
    await deps.conversationsRepo.addMessage({
      conversationId: payload.conversationId,
      role: 'user',
      content: payload.text,
    });

    if (conv.title === 'New Companion Chat') {
      await deps.conversationsRepo.updateConversationMeta(conv.id, {
        title: payload.text.slice(0, 48),
      });
    }

    const systemInstruction = buildSystemInstruction({
      settings,
      memoryRepo: deps.memoryRepo,
      projectsRepo: deps.projectsRepo,
      tasksRepo: deps.tasksRepo,
      mode: 'text',
      queryHint: payload.includeProjectContext ? payload.text : undefined,
    });

    setAssistantState({ status: 'thinking', micActive: false, audioPlaying: false });

    try {
      const result = await deps.geminiService.sendChatTurn({
        conversationId: payload.conversationId,
        userText: payload.text,
        historyMessages: history,
        systemInstruction,
        allowTools: payload.allowTools,
        callbacks: {
          onDelta: (chunk) => {
            deps.windowManager.broadcast(IPC_CHANNELS.EVENT_CHAT_STREAM, {
              conversationId: payload.conversationId,
              type: 'delta',
              data: chunk,
            });
          },
          onToolActivity: (info) => {
            deps.windowManager.broadcast(IPC_CHANNELS.EVENT_CHAT_STREAM, {
              conversationId: payload.conversationId,
              type: 'tool',
              data: info,
            });
          },
        },
      });

      const savedMsg = await deps.conversationsRepo.addMessage({
        conversationId: payload.conversationId,
        role: 'assistant',
        content: result.text,
        toolCalls: result.toolCalls.length > 0 ? result.toolCalls : undefined,
        modelId: result.modelId,
      });

      deps.windowManager.broadcast(IPC_CHANNELS.EVENT_CHAT_STREAM, {
        conversationId: payload.conversationId,
        type: 'done',
        data: savedMsg,
      });
      setAssistantState({ status: 'ready', micActive: false, audioPlaying: false });
      return savedMsg;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      deps.windowManager.broadcast(IPC_CHANNELS.EVENT_CHAT_STREAM, {
        conversationId: payload.conversationId,
        type: 'error',
        data: message,
      });
      setAssistantState({ status: 'error', micActive: false, audioPlaying: false });
      throw new Error(message);
    }
  });

  // Live API & TTS
  handle(IPC_CHANNELS.LIVE_CREATE_EPHEMERAL_TOKEN, () => deps.geminiService.createLiveEphemeralToken());

  handle(IPC_CHANNELS.LIVE_GET_SYSTEM_INSTRUCTION, () => {
    const settings = deps.settingsRepo.getSnapshot();
    return {
      systemInstruction: buildSystemInstruction({
        settings,
        memoryRepo: deps.memoryRepo,
        projectsRepo: deps.projectsRepo,
        tasksRepo: deps.tasksRepo,
        mode: 'voice',
      }),
      toolDeclarations: deps.toolRegistry.getGeminiFunctionDeclarations(),
      voiceName: settings.voice.selectedVoice,
      modelId: settings.ai.activeLiveModelId,
    };
  });

  handle(
    IPC_CHANNELS.LIVE_STATE_REPORT,
    (_ev, state: { status: AssistantState; micActive: boolean; audioPlaying: boolean }) => {
      setAssistantState(state);
      return currentAssistantState;
    },
  );

  handle(IPC_CHANNELS.LIVE_EXECUTE_TOOL, (_ev, payload: { name: string; args: Record<string, unknown> }) =>
    deps.toolRegistry.execute(payload.name, payload.args ?? {}),
  );

  handle(IPC_CHANNELS.TTS_SYNTHESIZE_GEMINI, (_ev, payload: { text: string; voiceName: string; style?: string }) =>
    deps.geminiService.synthesizeCloudTts(payload),
  );

  handle(IPC_CHANNELS.TTS_LIST_WINDOWS_VOICES, () => deps.windowsTts.listInstalledVoices());
  handle(IPC_CHANNELS.TTS_SPEAK_WINDOWS, (_ev, payload: { text: string; voiceName?: string; rate?: number }) =>
    deps.windowsTts.speak(payload.text, payload.voiceName, payload.rate),
  );
  handle(IPC_CHANNELS.TTS_STOP_WINDOWS, () => {
    deps.windowsTts.stop();
  });

  // Conversations
  handle(IPC_CHANNELS.CONVERSATIONS_LIST, () => deps.conversationsRepo.listConversations());
  handle(IPC_CHANNELS.CONVERSATIONS_CREATE, (_ev, input) => deps.conversationsRepo.createConversation(input ?? {}));
  handle(IPC_CHANNELS.CONVERSATIONS_GET_MESSAGES, (_ev, id: string) => deps.conversationsRepo.getMessages(id));
  handle(IPC_CHANNELS.CONVERSATIONS_DELETE, (_ev, id: string) => deps.conversationsRepo.deleteConversation(id));
  handle(IPC_CHANNELS.CONVERSATIONS_EDIT_MESSAGE, (_ev, p: { messageId: string; content: string }) =>
    deps.conversationsRepo.editMessage(p.messageId, p.content),
  );
  handle(IPC_CHANNELS.CONVERSATIONS_DELETE_MESSAGE, (_ev, id: string) => deps.conversationsRepo.deleteMessage(id));
  handle(IPC_CHANNELS.CONVERSATIONS_SEARCH, (_ev, query: string) => deps.conversationsRepo.searchMessages(query));
  handle(IPC_CHANNELS.CONVERSATIONS_EXPORT, async (_ev, id: string) => {
    const md = deps.conversationsRepo.exportConversationMarkdown(id);
    const win = deps.windowManager.getMainWindow();
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Conversation',
      defaultPath: `aura-chat-${id.slice(0, 12)}.md`,
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    });
    if (res.canceled || !res.filePath) return { exported: false };
    await fs.writeFile(res.filePath, md, 'utf8');
    return { exported: true, filePath: res.filePath };
  });

  // Memory
  handle(
    IPC_CHANNELS.MEMORY_LIST,
    (_ev, filter?: { category?: MemoryCategory; approvedOnly?: boolean; search?: string }) =>
      deps.memoryRepo.list(filter),
  );
  handle(IPC_CHANNELS.MEMORY_CREATE, (_ev, input: unknown) => deps.memoryRepo.create(input));
  handle(IPC_CHANNELS.MEMORY_UPDATE, (_ev, p: { id: string; patch: Record<string, unknown> }) =>
    deps.memoryRepo.update(p.id, p.patch),
  );
  handle(IPC_CHANNELS.MEMORY_DELETE, (_ev, id: string) => deps.memoryRepo.delete(id));
  handle(IPC_CHANNELS.MEMORY_APPROVE, (_ev, p: { id: string; approved: boolean }) =>
    deps.memoryRepo.approve(p.id, p.approved),
  );
  handle(IPC_CHANNELS.MEMORY_CLEAR_ALL, () => deps.memoryRepo.clearAll());
  handle(IPC_CHANNELS.MEMORY_EXPORT, async () => {
    const json = deps.memoryRepo.exportJson();
    const win = deps.windowManager.getMainWindow();
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export AURA Memories',
      defaultPath: 'aura-memories-backup.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { exported: false };
    await fs.writeFile(res.filePath, json, 'utf8');
    return { exported: true, filePath: res.filePath };
  });
  handle(IPC_CHANNELS.MEMORY_IMPORT, async () => {
    const win = deps.windowManager.getMainWindow();
    const res = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Import AURA Memories',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return { imported: 0, skippedSensitive: 0, canceled: true };
    const raw = await fs.readFile(res.filePaths[0], 'utf8');
    return deps.memoryRepo.importJson(raw);
  });

  // Projects & Tasks
  handle(
    IPC_CHANNELS.PROJECTS_LIST,
    (_ev, filter?: { search?: string; status?: ProjectItem['status'] | 'all' }) => deps.projectsRepo.list(filter),
  );
  handle(IPC_CHANNELS.PROJECTS_CREATE, (_ev, input: unknown) => deps.projectsRepo.create(input));
  handle(IPC_CHANNELS.PROJECTS_UPDATE, (_ev, p: { id: string; patch: Partial<ProjectItem> }) =>
    deps.projectsRepo.update(p.id, p.patch),
  );
  handle(IPC_CHANNELS.PROJECTS_DELETE, (_ev, id: string) => deps.projectsRepo.delete(id));

  handle(IPC_CHANNELS.TASKS_LIST, (_ev, filter?: { projectId?: string | null; completed?: boolean }) =>
    deps.tasksRepo.list(filter),
  );
  handle(IPC_CHANNELS.TASKS_CREATE, (_ev, input: unknown) => deps.tasksRepo.create(input));
  handle(IPC_CHANNELS.TASKS_UPDATE, (_ev, p: { id: string; patch: Partial<ProjectTask> }) =>
    deps.tasksRepo.update(p.id, p.patch),
  );
  handle(IPC_CHANNELS.TASKS_DELETE, (_ev, id: string) => deps.tasksRepo.delete(id));

  // PC Tools & Apps
  handle(IPC_CHANNELS.TOOLS_LIST_POLICIES, () => deps.toolRegistry.listPolicies());
  handle(
    IPC_CHANNELS.TOOLS_EXECUTE,
    (_ev, p: { toolName: string; args: Record<string, unknown>; bypassApprovalForDirectUi?: boolean }) =>
      deps.toolRegistry.execute(p.toolName, p.args ?? {}, {
        bypassApprovalForDirectUi: p.bypassApprovalForDirectUi ?? false,
      }),
  );
  handle(IPC_CHANNELS.TOOLS_RESOLVE_APPROVAL, (_ev, p: { approvalId: string; approved: boolean }) =>
    deps.toolRegistry.resolveApproval(p.approvalId, p.approved),
  );
  handle(IPC_CHANNELS.APPS_DETECT, () => detectInstalledApps(deps.settingsRepo.getSnapshot().customApps));
  handle(
    IPC_CHANNELS.APPS_BROWSE_EXECUTABLE,
    async (_ev, p: { appId: string; displayName: string; category: 'browser' | 'editor' | 'design' | 'windows' | 'custom' }) => {
      const win = deps.windowManager.getMainWindow();
      const res = await dialog.showOpenDialog(win ?? undefined!, {
        title: `Select Executable for ${p.displayName}`,
        properties: ['openFile'],
        filters: [{ name: 'Windows Executable', extensions: ['exe'] }],
      });
      if (res.canceled || res.filePaths.length === 0) return { canceled: true };
      const chosenPath = res.filePaths[0];
      const current = deps.settingsRepo.getSnapshot();
      const others = current.customApps.filter((c) => c.appId !== p.appId);
      const next = [...others, { appId: p.appId, displayName: p.displayName, executablePath: chosenPath, category: p.category }];
      await deps.settingsRepo.update({ customApps: next });
      return { canceled: false, path: chosenPath, apps: detectInstalledApps(next) };
    },
  );

  // Screen Vision
  handle(IPC_CHANNELS.VISION_LIST_SOURCES, () => deps.visionService.listScreens());
  handle(IPC_CHANNELS.VISION_CAPTURE_SOURCE, (_ev, sourceId?: string) => deps.visionService.captureScreenPreview(sourceId));
  handle(IPC_CHANNELS.VISION_ANALYZE, (_ev, rawPayload: unknown) => {
    const parsed = ScreenVisionAnalyzeSchema.parse(rawPayload);
    const settings = deps.settingsRepo.getSnapshot();
    const systemInstruction = buildSystemInstruction({
      settings,
      memoryRepo: deps.memoryRepo,
      projectsRepo: deps.projectsRepo,
      tasksRepo: deps.tasksRepo,
      mode: 'text',
      queryHint: parsed.question,
    });
    return deps.geminiService.analyzeScreenshot({
      imageBase64: parsed.imageBase64,
      mimeType: parsed.mimeType,
      question: parsed.question,
      systemInstruction,
    });
  });

  // Daily Briefing
  handle(IPC_CHANNELS.BRIEFING_LIST, (_ev, includeDismissed?: boolean) => ({
    cards: deps.briefingService.list(Boolean(includeDismissed)),
  }));
  handle(IPC_CHANNELS.BRIEFING_REFRESH, () => {
    const settings = deps.settingsRepo.getSnapshot();
    return deps.briefingService.refreshFromFeeds(settings.briefing.feeds, settings.briefing.categories);
  });
  handle(IPC_CHANNELS.BRIEFING_TOGGLE_SAVE, (_ev, id: string) => deps.briefingService.toggleSave(id));
  handle(IPC_CHANNELS.BRIEFING_DISMISS, (_ev, id: string) => deps.briefingService.dismiss(id));
  handle(IPC_CHANNELS.BRIEFING_OPEN_LINK, async (_ev, rawUrl: string) => {
    const check = validateExternalUrl(rawUrl);
    if (!check.valid || !check.normalizedUrl) throw new Error(check.reason ?? 'Blocked unsafe link');
    await shell.openExternal(check.normalizedUrl);
    return true;
  });

  // Mobile Remote
  handle(IPC_CHANNELS.REMOTE_STATUS, () => deps.remoteServer.getStatus());
  handle(IPC_CHANNELS.REMOTE_START, async () => {
    const settings = deps.settingsRepo.getSnapshot();
    await deps.settingsRepo.update({ remote: { ...settings.remote, enabled: true } });
    const status = await deps.remoteServer.start(settings.remote.port);
    deps.windowManager.broadcast(IPC_CHANNELS.EVENT_REMOTE_STATUS, status);
    return status;
  });
  handle(IPC_CHANNELS.REMOTE_STOP, async () => {
    const settings = deps.settingsRepo.getSnapshot();
    await deps.settingsRepo.update({ remote: { ...settings.remote, enabled: false } });
    const status = await deps.remoteServer.stop();
    deps.windowManager.broadcast(IPC_CHANNELS.EVENT_REMOTE_STATUS, status);
    return status;
  });
  handle(IPC_CHANNELS.REMOTE_REVOKE_DEVICE, async (_ev, deviceId: string) => {
    await deps.remoteServer.revokeAndDisconnect(deviceId);
    const status = deps.remoteServer.getStatus();
    deps.windowManager.broadcast(IPC_CHANNELS.EVENT_REMOTE_STATUS, status);
    return status;
  });
  handle(IPC_CHANNELS.REMOTE_REGENERATE_PAIRING, async () => {
    await deps.remoteServer.regeneratePairing();
    const status = deps.remoteServer.getStatus();
    deps.windowManager.broadcast(IPC_CHANNELS.EVENT_REMOTE_STATUS, status);
    return status;
  });

  // Windows & Mascot
  handle(IPC_CHANNELS.WINDOW_CONTROL, (_ev, action: 'minimize' | 'maximize' | 'close' | 'hide') => {
    const win = deps.windowManager.getMainWindow();
    if (!win) return;
    if (action === 'minimize') win.minimize();
    else if (action === 'maximize') {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    } else if (action === 'hide') win.hide();
    else if (action === 'close') win.close();
  });

  handle(IPC_CHANNELS.WINDOW_SHOW_DASHBOARD, (_ev, page?: PageId) => {
    deps.windowManager.showDashboard(page);
  });

  handle(IPC_CHANNELS.MASCOT_SET_VISIBILITY, async (_ev, visible: boolean) => {
    await deps.settingsRepo.update({
      appearance: { ...deps.settingsRepo.getSnapshot().appearance, mascotEnabled: visible },
    });
    deps.windowManager.setMascotVisible(visible);
    deps.trayManager.rebuildMenu();
  });

  handle(IPC_CHANNELS.MASCOT_START_DRAG, (_ev, action: 'activate' | 'open-dashboard') => {
    if (action === 'open-dashboard') {
      deps.windowManager.showDashboard('overview');
    } else {
      deps.windowManager.showDashboard('voice-studio');
      deps.windowManager.broadcast(IPC_CHANNELS.EVENT_PUSH_TO_TALK, { source: 'mascot-click' });
    }
  });

  handle(IPC_CHANNELS.MASCOT_SET_POSITION, (_ev, raw: unknown) => {
    const data = raw as { x?: unknown; y?: unknown } | null;
    if (!data || typeof data.x !== 'number' || typeof data.y !== 'number' || !Number.isFinite(data.x) || !Number.isFinite(data.y)) {
      throw new Error('Invalid mascot coordinates.');
    }
    return deps.windowManager.setMascotPosition(data.x, data.y);
  });

  handle(IPC_CHANNELS.MASCOT_OPEN_CONTEXT_MENU, () => {
    const mascot = deps.windowManager.getMascotWindow();
    const menu = Menu.buildFromTemplate([
      {
        label: 'Talk to AURA',
        click: () => {
          deps.windowManager.showDashboard('voice-studio');
          deps.windowManager.broadcast(IPC_CHANNELS.EVENT_PUSH_TO_TALK, { source: 'mascot-menu' });
        },
      },
      { label: 'Open Dashboard', click: () => deps.windowManager.showDashboard('overview') },
      { label: 'Start Voice', click: () => deps.windowManager.showDashboard('voice-studio') },
      { label: 'Memory', click: () => deps.windowManager.showDashboard('memory') },
      { label: 'Settings', click: () => deps.windowManager.showDashboard('settings') },
      { type: 'separator' },
      {
        label: 'Hide Mascot',
        click: async () => {
          await deps.settingsRepo.update({
            appearance: { ...deps.settingsRepo.getSnapshot().appearance, mascotEnabled: false },
          });
          deps.windowManager.setMascotVisible(false);
          deps.trayManager.rebuildMenu();
        },
      },
      {
        label: 'Quit AURA',
        click: () => {
          deps.windowManager.isQuitting = true;
          app.quit();
        },
      },
    ]);
    menu.popup({ window: mascot ?? undefined });
  });

  // Diagnostics & Backup
  handle(IPC_CHANNELS.DIAGNOSTICS_GET, async (): Promise<DiagnosticsSnapshot> => {
    const settings = deps.settingsRepo.getSnapshot();
    const voices = await deps.windowsTts.listInstalledVoices();
    return {
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
      platform: os.platform(),
      arch: os.arch(),
      osRelease: os.release(),
      totalRamBytes: os.totalmem(),
      freeRamBytes: os.freemem(),
      userDataPath: deps.storagePaths.root,
      encryptionAvailable: deps.secretStore.isEncryptionAvailable(),
      apiKeyConfigured: deps.secretStore.getStatus().configured,
      freeOnlyMode: settings.ai.freeOnlyMode,
      offlineMode: settings.ai.offlineMode,
      activeTextModel: settings.ai.activeTextModelId,
      activeLiveModel: settings.ai.activeLiveModelId,
      installedWindowsVoices: voices,
      recentLogs: deps.logger.getRecent(60),
      storageStats: {
        memoriesCount: deps.memoryRepo.list().length,
        projectsCount: deps.projectsRepo.list().length,
        tasksCount: deps.tasksRepo.list().length,
        conversationsCount: deps.conversationsRepo.listConversations().length,
        briefingsCount: deps.briefingService.list(true).length,
      },
    };
  });

  handle(IPC_CHANNELS.DATA_BACKUP_EXPORT, async () => {
    const win = deps.windowManager.getMainWindow();
    const res = await dialog.showSaveDialog(win ?? undefined!, {
      title: 'Export Full AURA Backup',
      defaultPath: `aura-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { exported: false };

    const backup = {
      exportedAt: new Date().toISOString(),
      note: 'API keys are intentionally excluded from backups for OS-level credential security.',
      settings: deps.settingsRepo.getSnapshot(),
      memories: deps.memoryRepo.list(),
      projects: deps.projectsRepo.list(),
      tasks: deps.tasksRepo.list(),
      conversations: deps.conversationsRepo.listConversations().map((c) => ({
        ...c,
        messages: deps.conversationsRepo.getMessages(c.id),
      })),
    };
    await fs.writeFile(res.filePath, JSON.stringify(backup, null, 2), 'utf8');
    return { exported: true, filePath: res.filePath };
  });

  handle(IPC_CHANNELS.DATA_OPEN_USER_DATA_DIR, async () => {
    await shell.openPath(deps.storagePaths.root);
    return deps.storagePaths.root;
  });
}
