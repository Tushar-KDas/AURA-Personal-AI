export type PageId =
  | 'overview'
  | 'companion'
  | 'voice-studio'
  | 'voice-lab'
  | 'memory'
  | 'projects'
  | 'tasks'
  | 'pc-tools'
  | 'screen-vision'
  | 'briefing'
  | 'mobile-remote'
  | 'settings'
  | 'diagnostics'
  | 'onboarding';

export type AssistantState =
  | 'ready'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'interrupted'
  | 'reconnecting'
  | 'disconnected'
  | 'error'
  | 'offline';

export type PersonaId =
  | 'girlfriend'
  | 'best-friend'
  | 'productivity-mentor'
  | 'creative-partner'
  | 'coding-assistant'
  | 'professional-assistant';

export type LanguagePreference = 'auto' | 'bn' | 'en' | 'mixed';
export type ResponseLength = 'concise' | 'balanced' | 'detailed';
export type GreetingStyle = 'warm' | 'playful' | 'gentle' | 'focused';
export type VoiceMode = 'push-to-talk' | 'live';

export interface ModelRegistryEntry {
  provider: 'google-gemini' | 'local-windows' | 'offline';
  modelId: string;
  displayName: string;
  purpose: 'live-voice' | 'live-voice-thinking' | 'text-chat' | 'reasoning-chat' | 'tts' | 'stt';
  modalities: Array<'text' | 'audio' | 'image' | 'video' | 'pdf'>;
  freeTierEligible: boolean;
  lastVerifiedDate: string;
  supportedCapabilities: string[];
  fallbackModelId: string | null;
  docsUrl: string;
  status: 'available' | 'paid-blocked' | 'deprecated-legacy';
  notes: string;
}

export interface VoiceOption {
  name: string;
  characteristic: string;
  recommendedForAura: boolean;
  perceivedTone: string;
  supportsMultilingual: boolean;
  sampleBengali: string;
  sampleEnglish: string;
}

export interface PersonalitySettings {
  personaId: PersonaId;
  affectionLevel: number;
  playfulness: number;
  humor: number;
  formality: number;
  responseLength: ResponseLength;
  greetingStyle: GreetingStyle;
  preferredLanguage: LanguagePreference;
}

export interface RssFeedSource {
  id: string;
  name: string;
  url: string;
  category: string;
  enabled: boolean;
}

export interface CustomAppPath {
  appId: string;
  displayName: string;
  executablePath: string;
  category: 'browser' | 'editor' | 'design' | 'windows' | 'custom';
}

export interface AppSettings {
  schemaVersion: number;
  general: {
    launchOnStartup: boolean;
    minimizeToTray: boolean;
    uiLanguage: LanguagePreference;
    notificationsEnabled: boolean;
    onboardingCompleted: boolean;
    userDisplayName: string;
  };
  appearance: {
    theme: 'dark-espresso' | 'warm-dusk';
    mascotEnabled: boolean;
    mascotSize: 'compact' | 'normal' | 'large';
    mascotPosition: { x?: number; y?: number };
    animationsEnabled: boolean;
    reducedMotion: boolean;
  };
  ai: {
    freeOnlyMode: boolean;
    activeTextModelId: string;
    activeLiveModelId: string;
    activeTtsModelId: string;
    offlineMode: boolean;
    dailyBudgetSafetyCapRequests: number;
  };
  voice: {
    selectedVoice: string;
    voiceLanguage: LanguagePreference;
    outputVolume: number;
    speakingSpeed: number;
    pushToTalkShortcut: string;
    voiceMode: VoiceMode;
    preferredMicId: string;
    autoBargeIn: boolean;
  };
  personality: PersonalitySettings;
  privacy: {
    cloudUploadsConsent: boolean;
    cloudConsentTimestamp: string | null;
    microphoneConsent: boolean;
    screenVisionEnabled: boolean;
    memoryEnabled: boolean;
    autoMemorySuggestions: boolean;
    redactSensitiveLogs: boolean;
  };
  briefing: {
    categories: string[];
    feeds: RssFeedSource[];
  };
  remote: {
    enabled: boolean;
    port: number;
    allowVoiceFromMobile: boolean;
    allowSafeToolsFromMobile: boolean;
  };
  customApps: CustomAppPath[];
}

export type MemoryCategory =
  | 'user-profile'
  | 'language-preferences'
  | 'personality-preferences'
  | 'interests'
  | 'projects'
  | 'goals'
  | 'approved-personal'
  | 'tasks-reminders';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  tags: string[];
  approved: boolean;
  source: 'user' | 'ai-suggested';
  createdAt: string;
  updatedAt: string;
}

export interface ProjectTask {
  id: string;
  projectId: string | null;
  title: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  dueDate: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  category: string;
  status: 'active' | 'paused' | 'completed' | 'archived';
  priority: 'low' | 'medium' | 'high';
  notes: string;
  memorySummary: string;
  linkedConversationIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  language?: 'bn' | 'en' | 'mixed';
  toolCalls?: Array<{
    id: string;
    name: string;
    arguments: Record<string, unknown>;
    result?: unknown;
    status: 'pending-approval' | 'executed' | 'denied' | 'failed';
  }>;
  modelId?: string;
  createdAt: string;
  editedAt?: string;
}

export interface ConversationThread {
  id: string;
  title: string;
  personaId: PersonaId;
  projectId: string | null;
  previousInteractionId: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface BriefingCard {
  id: string;
  title: string;
  summary: string;
  source: string;
  category: string;
  publishedAt: string;
  url: string;
  saved: boolean;
  dismissed: boolean;
  fetchedAt: string;
}

export interface ScreenSourceInfo {
  id: string;
  name: string;
  displayId: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
}

export interface ToolPermissionPolicy {
  name: string;
  displayName: string;
  description: string;
  permissionLevel: 'safe-read' | 'local-action' | 'clipboard-sensitive' | 'system-launch';
  requiresApproval: boolean;
  enabled: boolean;
}

export interface ToolExecutionResult {
  success: boolean;
  toolName: string;
  data?: unknown;
  error?: string;
  requiresApproval?: boolean;
  approvalRequestId?: string;
  executedAt: string;
}

export interface PairedDevice {
  id: string;
  name: string;
  userAgent: string;
  pairedAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revoked: boolean;
}

export interface RemoteServerStatus {
  running: boolean;
  port: number | null;
  localUrls: string[];
  pairingCode: string | null;
  pairingQrDataUrl: string | null;
  pairingExpiresAt: string | null;
  connectedClients: number;
  devices: PairedDevice[];
  error?: string;
}

export interface ApiKeyStatus {
  configured: boolean;
  encryptionAvailable: boolean;
  lastTestedAt: string | null;
  lastTestSuccess: boolean | null;
  lastTestMessage: string | null;
  maskedHint: string | null;
}

export interface DiagnosticsSnapshot {
  appVersion: string;
  electronVersion: string;
  nodeVersion: string;
  platform: string;
  arch: string;
  osRelease: string;
  totalRamBytes: number;
  freeRamBytes: number;
  userDataPath: string;
  encryptionAvailable: boolean;
  apiKeyConfigured: boolean;
  freeOnlyMode: boolean;
  offlineMode: boolean;
  activeTextModel: string;
  activeLiveModel: string;
  installedWindowsVoices: Array<{ name: string; culture: string; gender: string }>;
  recentLogs: Array<{ timestamp: string; level: 'info' | 'warn' | 'error'; scope: string; message: string }>;
  storageStats: {
    memoriesCount: number;
    projectsCount: number;
    tasksCount: number;
    conversationsCount: number;
    briefingsCount: number;
  };
}

export interface LiveSessionState {
  status: AssistantState;
  mode: VoiceMode;
  modelId: string;
  voiceName: string;
  startedAt: string | null;
  resumptionHandle: string | null;
  micActive: boolean;
  audioPlaying: boolean;
  inputTranscript: string;
  outputTranscript: string;
  lastError: string | null;
  ephemeralTokenExpiresAt: string | null;
}
