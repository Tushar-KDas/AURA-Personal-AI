import { z } from 'zod';

export const LanguagePreferenceSchema = z.enum(['auto', 'bn', 'en', 'mixed']);
export const PersonaIdSchema = z.enum([
  'girlfriend',
  'best-friend',
  'productivity-mentor',
  'creative-partner',
  'coding-assistant',
  'professional-assistant',
]);

export const PersonalitySettingsSchema = z.object({
  personaId: PersonaIdSchema,
  affectionLevel: z.number().int().min(1).max(5),
  playfulness: z.number().int().min(1).max(5),
  humor: z.number().int().min(1).max(5),
  formality: z.number().int().min(1).max(5),
  responseLength: z.enum(['concise', 'balanced', 'detailed']),
  greetingStyle: z.enum(['warm', 'playful', 'gentle', 'focused']),
  preferredLanguage: LanguagePreferenceSchema,
});

export const RssFeedSourceSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  url: z.string().url().refine((u) => u.startsWith('https://') || u.startsWith('http://'), {
    message: 'Only HTTP/HTTPS feed URLs are allowed',
  }),
  category: z.string().min(1).max(60),
  enabled: z.boolean(),
});

export const CustomAppPathSchema = z.object({
  appId: z.string().min(1).max(60),
  displayName: z.string().min(1).max(80),
  executablePath: z.string().min(1).max(500),
  category: z.enum(['browser', 'editor', 'design', 'windows', 'custom']),
});

export const AppSettingsSchema = z.object({
  schemaVersion: z.number().int().min(1),
  general: z.object({
    launchOnStartup: z.boolean(),
    minimizeToTray: z.boolean(),
    uiLanguage: LanguagePreferenceSchema,
    notificationsEnabled: z.boolean(),
    onboardingCompleted: z.boolean(),
    userDisplayName: z.string().min(1).max(60),
  }),
  appearance: z.object({
    theme: z.enum(['dark-espresso', 'warm-dusk']),
    mascotEnabled: z.boolean(),
    mascotSize: z.enum(['compact', 'normal', 'large']),
    mascotPosition: z.object({
      x: z.number().int().optional(),
      y: z.number().int().optional(),
    }),
    animationsEnabled: z.boolean(),
    reducedMotion: z.boolean(),
  }),
  ai: z.object({
    freeOnlyMode: z.boolean(),
    activeTextModelId: z.string().min(1).max(100),
    activeLiveModelId: z.string().min(1).max(100),
    activeTtsModelId: z.string().min(1).max(100),
    offlineMode: z.boolean(),
    dailyBudgetSafetyCapRequests: z.number().int().min(10).max(1500),
  }),
  voice: z.object({
    selectedVoice: z.string().min(1).max(80),
    voiceLanguage: LanguagePreferenceSchema,
    outputVolume: z.number().min(0).max(1),
    speakingSpeed: z.number().min(0.6).max(1.5),
    pushToTalkShortcut: z.string().min(2).max(40),
    voiceMode: z.enum(['push-to-talk', 'live']),
    preferredMicId: z.string().min(1).max(200),
    autoBargeIn: z.boolean(),
  }),
  personality: PersonalitySettingsSchema,
  privacy: z.object({
    cloudUploadsConsent: z.boolean(),
    cloudConsentTimestamp: z.string().nullable(),
    microphoneConsent: z.boolean(),
    screenVisionEnabled: z.boolean(),
    memoryEnabled: z.boolean(),
    autoMemorySuggestions: z.boolean(),
    redactSensitiveLogs: z.boolean(),
  }),
  briefing: z.object({
    categories: z.array(z.string().min(1).max(60)),
    feeds: z.array(RssFeedSourceSchema),
  }),
  remote: z.object({
    enabled: z.boolean(),
    port: z.number().int().min(1024).max(65535),
    allowVoiceFromMobile: z.boolean(),
    allowSafeToolsFromMobile: z.boolean(),
  }),
  customApps: z.array(CustomAppPathSchema),
});

export const MemoryCategorySchema = z.enum([
  'user-profile',
  'language-preferences',
  'personality-preferences',
  'interests',
  'projects',
  'goals',
  'approved-personal',
  'tasks-reminders',
]);

export const MemoryInputSchema = z.object({
  category: MemoryCategorySchema,
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(2000),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  approved: z.boolean().default(true),
  source: z.enum(['user', 'ai-suggested']).default('user'),
});

export const ProjectInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1500).default(''),
  category: z.string().trim().min(1).max(60).default('General'),
  status: z.enum(['active', 'paused', 'completed', 'archived']).default('active'),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  notes: z.string().max(10000).default(''),
  memorySummary: z.string().max(2000).default(''),
});

export const TaskInputSchema = z.object({
  projectId: z.string().nullable().default(null),
  title: z.string().trim().min(1).max(240),
  completed: z.boolean().default(false),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  dueDate: z.string().nullable().default(null),
  notes: z.string().max(2000).default(''),
});

export const ChatSendSchema = z.object({
  conversationId: z.string().min(1).max(100),
  text: z.string().trim().min(1).max(16000),
  includeProjectContext: z.boolean().default(true),
  allowTools: z.boolean().default(true),
});

export const ToolNameSchema = z.enum([
  'open_app',
  'open_website',
  'clipboard_write',
  'clipboard_read',
  'media_control',
  'get_system_stats',
  'get_current_time',
  'get_battery_status',
  'save_memory',
  'search_memories',
  'get_project_context',
  'create_task',
]);

export const ScreenVisionAnalyzeSchema = z.object({
  imageBase64: z.string().min(20).max(15_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png']),
  question: z.string().trim().min(1).max(4000),
  userConfirmedSend: z.literal(true),
});
