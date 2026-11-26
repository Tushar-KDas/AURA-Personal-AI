import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { app, net, safeStorage, session } from 'electron';
import { createStoragePaths, SettingsRepository } from '../services/storage/settings-repo.js';
import { AuraLogger } from '../services/storage/logger.js';
import { SecretStore } from '../services/storage/secret-store.js';
import { SqliteStore } from '../services/storage/sqlite-store.js';
import { MemoryRepository } from '../services/memory/memory-repo.js';
import { ProjectsRepository } from '../services/projects/projects-repo.js';
import { TasksRepository } from '../services/tasks/tasks-repo.js';
import { ConversationsRepository } from '../services/memory/conversations-repo.js';
import { BriefingService } from '../services/briefing/briefing-service.js';
import { DevicesRepository } from '../services/remote/devices-repo.js';
import { MobileRemoteServer } from '../services/remote/remote-server.js';
import { DesktopToolRegistry } from '../tools/desktop-tool-registry.js';
import { GeminiService } from '../services/ai/gemini-service.js';
import { WindowsTtsService } from '../services/voice/windows-tts.js';
import { ScreenVisionService } from '../services/vision/screen-vision.js';
import { buildSystemInstruction } from '../services/personality/system-prompts/personality-engine.js';
import { configureSessionSecurity, type SecurityContext } from './security/guards.js';
import { WindowManager } from './windows/window-manager.js';
import { TrayManager } from './tray/tray-manager.js';
import { ShortcutManager } from './shortcuts/shortcut-manager.js';
import { registerIpcHandlers } from './ipc/register-handlers.js';
import { IPC_CHANNELS } from '../shared/constants/ipc-channels.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '../..');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let windowManager: WindowManager | null = null;
let shortcutManager: ShortcutManager | null = null;
let trayManager: TrayManager | null = null;
let sqliteStore: SqliteStore | null = null;
let remoteServer: MobileRemoteServer | null = null;

app.on('second-instance', () => {
  windowManager?.showDashboard();
});

app.whenReady().then(async () => {
  const userDataPath = app.getPath('userData');
  const storagePaths = createStoragePaths(userDataPath);
  const logger = new AuraLogger(storagePaths.diagnosticsDir);
  logger.info('app', `Starting AURA Personal AI v${app.getVersion()} (userData=${storagePaths.root})`);

  const settingsRepo = new SettingsRepository(storagePaths.settingsDir, logger);
  const settings = await settingsRepo.load();

  const secretStore = new SecretStore(storagePaths.settingsDir, safeStorage, logger);
  await secretStore.load();

  sqliteStore = new SqliteStore(storagePaths.conversationsDir, logger);
  await sqliteStore.init();

  const conversationsRepo = new ConversationsRepository(sqliteStore);
  if (conversationsRepo.listConversations().length === 0) {
    await conversationsRepo.createConversation({
      title: 'Welcome Chat with AURA',
      personaId: settings.personality.personaId,
    });
  }

  const memoryRepo = new MemoryRepository(storagePaths.memoriesDir, logger);
  await memoryRepo.load();

  const projectsRepo = new ProjectsRepository(storagePaths.projectsDir, logger);
  await projectsRepo.load();

  const tasksRepo = new TasksRepository(storagePaths.tasksDir, logger);
  await tasksRepo.load();

  const briefingService = new BriefingService(
    storagePaths.briefingsDir,
    logger,
    net.fetch.bind(net) as unknown as typeof fetch,
  );
  await briefingService.load();

  const devicesRepo = new DevicesRepository(storagePaths.devicesDir, logger);
  await devicesRepo.load();

  const devServerUrl = process.env.AURA_DEV_SERVER_URL || null;
  const distDir = path.join(appRoot, 'dist');
  const preloadPath = path.join(appRoot, 'dist-electron/preload/index.cjs');
  const iconPath = path.join(appRoot, 'assets/icons/aura.ico');
  const trayIconPath = path.join(appRoot, 'assets/icons/tray.png');

  const securityCtx: SecurityContext = { devServerUrl, distDir };

  configureSessionSecurity(session.defaultSession, securityCtx, settingsRepo, logger);

  // Use Chromium net.fetch for Main-process HTTPS calls (Gemini SDK) so Windows system root CAs work without NODE_OPTIONS
  globalThis.fetch = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
    net.fetch(input instanceof URL ? input.toString() : (input as string), init as Parameters<typeof net.fetch>[1])) as unknown as typeof fetch;

  windowManager = new WindowManager(preloadPath, iconPath, securityCtx, settingsRepo, logger);

  const toolRegistry = new DesktopToolRegistry(
    settingsRepo,
    memoryRepo,
    projectsRepo,
    tasksRepo,
    logger,
    (approvalReq) => {
      windowManager?.showDashboard();
      windowManager?.broadcast(IPC_CHANNELS.EVENT_APPROVAL_REQUEST, approvalReq);
    },
  );

  const geminiService = new GeminiService(secretStore, settingsRepo, toolRegistry, logger);
  const windowsTts = new WindowsTtsService();
  const visionService = new ScreenVisionService(settingsRepo, logger);

  remoteServer = new MobileRemoteServer(
    devicesRepo,
    async (remoteText) => {
      const currentSettings = settingsRepo.getSnapshot();
      const sys = buildSystemInstruction({
        settings: currentSettings,
        memoryRepo,
        projectsRepo,
        tasksRepo,
        mode: 'text',
        queryHint: remoteText,
      });
      const convId =
        conversationsRepo.listConversations()[0]?.id ??
        (await conversationsRepo.createConversation({ title: 'Mobile Remote Session' })).id;
      const history = conversationsRepo.getMessages(convId);
      await conversationsRepo.addMessage({ conversationId: convId, role: 'user', content: `[Mobile Remote] ${remoteText}` });
      const res = await geminiService.sendChatTurn({
        conversationId: convId,
        userText: remoteText,
        historyMessages: history,
        systemInstruction: sys,
        allowTools: currentSettings.remote.allowSafeToolsFromMobile,
        callbacks: { onDelta: () => {}, onToolActivity: () => {} },
      });
      await conversationsRepo.addMessage({
        conversationId: convId,
        role: 'assistant',
        content: res.text,
        modelId: res.modelId,
      });
      return res.text;
    },
    logger,
    {
      getInfo: () => {
        const s = settingsRepo.getSnapshot();
        return {
          appName: 'AURA Personal AI',
          appVersion: app.getVersion(),
          hostname: os.hostname(),
          companionName: 'AURA',
          userDisplayName: s.general.userDisplayName,
          personaId: s.personality.personaId,
          freeOnlyMode: s.ai.freeOnlyMode,
          allowSafeToolsFromMobile: s.remote.allowSafeToolsFromMobile,
        };
      },
      getSyncSnapshot: () => ({
        memories: memoryRepo.list({ approvedOnly: true }),
        projects: projectsRepo.list(),
        tasks: tasksRepo.list(),
        briefings: briefingService.list(false).slice(0, 15),
        conversations: conversationsRepo.listConversations().slice(0, 12),
      }),
      createTask: (input) =>
        tasksRepo.create({
          projectId: input.projectId ?? null,
          title: input.title,
          completed: false,
          priority: input.priority ?? 'medium',
          dueDate: null,
          notes: input.notes ?? 'Added from AURA Mobile',
        }),
      toggleTask: (id, completed) => tasksRepo.update(id, { completed }),
      createMemory: (input) =>
        memoryRepo.create({
          category: (input.category as 'approved-personal') || 'approved-personal',
          title: input.title,
          content: input.content,
          tags: input.tags ?? ['mobile-sync'],
          approved: true,
          source: 'user',
        }),
      executeSafeAction: async (action, args) => {
        const s = settingsRepo.getSnapshot();
        if (!s.remote.allowSafeToolsFromMobile) {
          throw new Error('Safe desktop actions from Mobile are disabled in Desktop Settings -> Mobile Remote.');
        }
        return toolRegistry.execute(action, args, { bypassApprovalForDirectUi: true });
      },
    },
  );

  trayManager = new TrayManager(trayIconPath, windowManager, settingsRepo);
  trayManager.init();

  shortcutManager = new ShortcutManager(() => {
    windowManager?.showDashboard('voice-studio');
    windowManager?.broadcast(IPC_CHANNELS.EVENT_PUSH_TO_TALK, { source: 'global-shortcut' });
  }, logger);
  shortcutManager.register(settings.voice.pushToTalkShortcut);

  registerIpcHandlers({
    securityCtx,
    storagePaths,
    logger,
    settingsRepo,
    secretStore,
    memoryRepo,
    projectsRepo,
    tasksRepo,
    conversationsRepo,
    toolRegistry,
    geminiService,
    windowsTts,
    visionService,
    briefingService,
    remoteServer,
    windowManager,
    trayManager,
    shortcutManager,
  });

  await windowManager.createMainWindow();
  await windowManager.createMascotWindow();
});

app.on('before-quit', async () => {
  if (windowManager) windowManager.isQuitting = true;
  shortcutManager?.unregisterAll();
  trayManager?.destroy();
  await remoteServer?.stop().catch(() => {});
  sqliteStore?.close();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && windowManager?.isQuitting) {
    app.quit();
  }
});
