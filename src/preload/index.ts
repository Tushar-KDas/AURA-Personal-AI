import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC_CHANNELS } from '../shared/constants/ipc-channels.js';
import type {
  AppSettings,
  MemoryCategory,
  PageId,
  ProjectItem,
  ProjectTask,
  AssistantState,
} from '../shared/types/index.js';

function subscribe<T>(channel: string, handler: (payload: T) => void): () => void {
  const listener = (_event: IpcRendererEvent, payload: T) => handler(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const auraBridge = {
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
    update: (patch: Partial<AppSettings>): Promise<{ settings: AppSettings; shortcutResult?: { ok: boolean; error?: string } }> =>
      ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, patch),
    resetConsent: (): Promise<AppSettings> => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_RESET_CONSENT),
  },
  secrets: {
    status: () => ipcRenderer.invoke(IPC_CHANNELS.SECRETS_STATUS),
    setApiKey: (apiKey: string) => ipcRenderer.invoke(IPC_CHANNELS.SECRETS_SET_API_KEY, apiKey),
    clearApiKey: () => ipcRenderer.invoke(IPC_CHANNELS.SECRETS_CLEAR_API_KEY),
    testApiKey: () => ipcRenderer.invoke(IPC_CHANNELS.SECRETS_TEST_API_KEY),
  },
  ai: {
    getModels: () => ipcRenderer.invoke(IPC_CHANNELS.AI_GET_MODELS),
    sendChat: (payload: {
      conversationId: string;
      text: string;
      includeProjectContext?: boolean;
      allowTools?: boolean;
    }) => ipcRenderer.invoke(IPC_CHANNELS.AI_SEND_CHAT, payload),
    stopChat: (conversationId: string) => ipcRenderer.invoke(IPC_CHANNELS.AI_STOP_CHAT, conversationId),
  },
  live: {
    createEphemeralToken: () => ipcRenderer.invoke(IPC_CHANNELS.LIVE_CREATE_EPHEMERAL_TOKEN),
    getSystemInstruction: () => ipcRenderer.invoke(IPC_CHANNELS.LIVE_GET_SYSTEM_INSTRUCTION),
    reportState: (state: { status: AssistantState; micActive: boolean; audioPlaying: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.LIVE_STATE_REPORT, state),
    executeTool: (name: string, args: Record<string, unknown>) =>
      ipcRenderer.invoke(IPC_CHANNELS.LIVE_EXECUTE_TOOL, { name, args }),
    synthesizeTts: (payload: { text: string; voiceName: string; style?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.TTS_SYNTHESIZE_GEMINI, payload),
    listWindowsVoices: () => ipcRenderer.invoke(IPC_CHANNELS.TTS_LIST_WINDOWS_VOICES),
    speakWindows: (payload: { text: string; voiceName?: string; rate?: number }) =>
      ipcRenderer.invoke(IPC_CHANNELS.TTS_SPEAK_WINDOWS, payload),
    stopWindows: () => ipcRenderer.invoke(IPC_CHANNELS.TTS_STOP_WINDOWS),
  },
  conversations: {
    list: () => ipcRenderer.invoke(IPC_CHANNELS.CONVERSATIONS_LIST),
    create: (input?: { title?: string; personaId?: string; projectId?: string | null }) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONVERSATIONS_CREATE, input ?? {}),
    getMessages: (conversationId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONVERSATIONS_GET_MESSAGES, conversationId),
    delete: (conversationId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONVERSATIONS_DELETE, conversationId),
    editMessage: (messageId: string, content: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONVERSATIONS_EDIT_MESSAGE, { messageId, content }),
    deleteMessage: (messageId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONVERSATIONS_DELETE_MESSAGE, messageId),
    exportMarkdown: (conversationId: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.CONVERSATIONS_EXPORT, conversationId),
    search: (query: string) => ipcRenderer.invoke(IPC_CHANNELS.CONVERSATIONS_SEARCH, query),
  },
  memory: {
    list: (filter?: { category?: MemoryCategory; approvedOnly?: boolean; search?: string }) =>
      ipcRenderer.invoke(IPC_CHANNELS.MEMORY_LIST, filter ?? {}),
    create: (input: {
      category: MemoryCategory;
      title: string;
      content: string;
      tags?: string[];
      approved?: boolean;
    }) => ipcRenderer.invoke(IPC_CHANNELS.MEMORY_CREATE, input),
    update: (id: string, patch: Record<string, unknown>) =>
      ipcRenderer.invoke(IPC_CHANNELS.MEMORY_UPDATE, { id, patch }),
    delete: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.MEMORY_DELETE, id),
    approve: (id: string, approved: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.MEMORY_APPROVE, { id, approved }),
    clearAll: () => ipcRenderer.invoke(IPC_CHANNELS.MEMORY_CLEAR_ALL),
    exportJson: () => ipcRenderer.invoke(IPC_CHANNELS.MEMORY_EXPORT),
    importJson: () => ipcRenderer.invoke(IPC_CHANNELS.MEMORY_IMPORT),
  },
  projects: {
    list: (filter?: { search?: string; status?: ProjectItem['status'] | 'all' }) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_LIST, filter ?? {}),
    create: (input: Partial<ProjectItem>) => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_CREATE, input),
    update: (id: string, patch: Partial<ProjectItem>) =>
      ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_UPDATE, { id, patch }),
    delete: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.PROJECTS_DELETE, id),
  },
  tasks: {
    list: (filter?: { projectId?: string | null; completed?: boolean }) =>
      ipcRenderer.invoke(IPC_CHANNELS.TASKS_LIST, filter ?? {}),
    create: (input: Partial<ProjectTask>) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_CREATE, input),
    update: (id: string, patch: Partial<ProjectTask>) =>
      ipcRenderer.invoke(IPC_CHANNELS.TASKS_UPDATE, { id, patch }),
    delete: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.TASKS_DELETE, id),
  },
  tools: {
    listPolicies: () => ipcRenderer.invoke(IPC_CHANNELS.TOOLS_LIST_POLICIES),
    execute: (toolName: string, args: Record<string, unknown>, bypassApprovalForDirectUi = true) =>
      ipcRenderer.invoke(IPC_CHANNELS.TOOLS_EXECUTE, { toolName, args, bypassApprovalForDirectUi }),
    resolveApproval: (approvalId: string, approved: boolean) =>
      ipcRenderer.invoke(IPC_CHANNELS.TOOLS_RESOLVE_APPROVAL, { approvalId, approved }),
    detectApps: () => ipcRenderer.invoke(IPC_CHANNELS.APPS_DETECT),
    browseExecutable: (appId: string, displayName: string, category: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.APPS_BROWSE_EXECUTABLE, { appId, displayName, category }),
  },
  vision: {
    listSources: () => ipcRenderer.invoke(IPC_CHANNELS.VISION_LIST_SOURCES),
    captureSource: (sourceId?: string) => ipcRenderer.invoke(IPC_CHANNELS.VISION_CAPTURE_SOURCE, sourceId),
    analyze: (payload: {
      imageBase64: string;
      mimeType: 'image/jpeg' | 'image/png';
      question: string;
      userConfirmedSend: true;
    }) => ipcRenderer.invoke(IPC_CHANNELS.VISION_ANALYZE, payload),
  },
  briefing: {
    list: (includeDismissed = false) => ipcRenderer.invoke(IPC_CHANNELS.BRIEFING_LIST, includeDismissed),
    refresh: () => ipcRenderer.invoke(IPC_CHANNELS.BRIEFING_REFRESH),
    toggleSave: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.BRIEFING_TOGGLE_SAVE, id),
    dismiss: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.BRIEFING_DISMISS, id),
    openLink: (url: string) => ipcRenderer.invoke(IPC_CHANNELS.BRIEFING_OPEN_LINK, url),
  },
  remote: {
    status: () => ipcRenderer.invoke(IPC_CHANNELS.REMOTE_STATUS),
    start: () => ipcRenderer.invoke(IPC_CHANNELS.REMOTE_START),
    stop: () => ipcRenderer.invoke(IPC_CHANNELS.REMOTE_STOP),
    revokeDevice: (deviceId: string) => ipcRenderer.invoke(IPC_CHANNELS.REMOTE_REVOKE_DEVICE, deviceId),
    regeneratePairing: () => ipcRenderer.invoke(IPC_CHANNELS.REMOTE_REGENERATE_PAIRING),
  },
  window: {
    control: (action: 'minimize' | 'maximize' | 'close' | 'hide') =>
      ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CONTROL, action),
    showDashboard: (page?: PageId) => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SHOW_DASHBOARD, page),
  },
  mascot: {
    setVisibility: (visible: boolean) => ipcRenderer.invoke(IPC_CHANNELS.MASCOT_SET_VISIBILITY, visible),
    openContextMenu: () => ipcRenderer.invoke(IPC_CHANNELS.MASCOT_OPEN_CONTEXT_MENU),
    triggerAction: (action: 'activate' | 'open-dashboard') =>
      ipcRenderer.invoke(IPC_CHANNELS.MASCOT_START_DRAG, action),
    setPosition: (x: number, y: number): Promise<{ x: number; y: number } | null> =>
      ipcRenderer.invoke(IPC_CHANNELS.MASCOT_SET_POSITION, { x, y }),
  },
  diagnostics: {
    get: () => ipcRenderer.invoke(IPC_CHANNELS.DIAGNOSTICS_GET),
    exportBackup: () => ipcRenderer.invoke(IPC_CHANNELS.DATA_BACKUP_EXPORT),
    openUserDataDir: () => ipcRenderer.invoke(IPC_CHANNELS.DATA_OPEN_USER_DATA_DIR),
  },
  events: {
    onChatStream: (handler: (ev: { conversationId: string; type: 'delta' | 'tool' | 'done' | 'error'; data: unknown }) => void) =>
      subscribe(IPC_CHANNELS.EVENT_CHAT_STREAM, handler),
    onAssistantState: (handler: (state: { status: AssistantState; micActive: boolean; audioPlaying: boolean }) => void) =>
      subscribe(IPC_CHANNELS.EVENT_ASSISTANT_STATE, handler),
    onPushToTalk: (handler: (payload: { source: string }) => void) =>
      subscribe(IPC_CHANNELS.EVENT_PUSH_TO_TALK, handler),
    onNavigate: (handler: (page: PageId) => void) => subscribe(IPC_CHANNELS.EVENT_NAVIGATE, handler),
    onApprovalRequest: (
      handler: (req: { id: string; toolName: string; args: Record<string, unknown>; reason: string; createdAt: string }) => void,
    ) => subscribe(IPC_CHANNELS.EVENT_APPROVAL_REQUEST, handler),
    onRemoteStatus: (handler: (status: unknown) => void) => subscribe(IPC_CHANNELS.EVENT_REMOTE_STATUS, handler),
  },
};

export type AuraBridgeApi = typeof auraBridge;

contextBridge.exposeInMainWorld('aura', auraBridge);
