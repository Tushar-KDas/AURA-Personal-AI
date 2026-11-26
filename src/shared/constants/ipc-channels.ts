export const IPC_CHANNELS = {
  // Settings & Secrets
  SETTINGS_GET: 'aura:settings:get',
  SETTINGS_UPDATE: 'aura:settings:update',
  SETTINGS_RESET_CONSENT: 'aura:settings:reset-consent',
  SECRETS_STATUS: 'aura:secrets:status',
  SECRETS_SET_API_KEY: 'aura:secrets:set-api-key',
  SECRETS_CLEAR_API_KEY: 'aura:secrets:clear-api-key',
  SECRETS_TEST_API_KEY: 'aura:secrets:test-api-key',

  // AI Registry & Text Chat
  AI_GET_MODELS: 'aura:ai:get-models',
  AI_SEND_CHAT: 'aura:ai:send-chat',
  AI_STOP_CHAT: 'aura:ai:stop-chat',

  // Live Voice & TTS
  LIVE_CREATE_EPHEMERAL_TOKEN: 'aura:live:create-ephemeral-token',
  LIVE_GET_SYSTEM_INSTRUCTION: 'aura:live:get-system-instruction',
  LIVE_STATE_REPORT: 'aura:live:state-report',
  LIVE_EXECUTE_TOOL: 'aura:live:execute-tool',
  TTS_SYNTHESIZE_GEMINI: 'aura:tts:synthesize-gemini',
  TTS_LIST_WINDOWS_VOICES: 'aura:tts:list-windows-voices',
  TTS_SPEAK_WINDOWS: 'aura:tts:speak-windows',
  TTS_STOP_WINDOWS: 'aura:tts:stop-windows',

  // Conversations
  CONVERSATIONS_LIST: 'aura:conversations:list',
  CONVERSATIONS_CREATE: 'aura:conversations:create',
  CONVERSATIONS_GET_MESSAGES: 'aura:conversations:get-messages',
  CONVERSATIONS_DELETE: 'aura:conversations:delete',
  CONVERSATIONS_EDIT_MESSAGE: 'aura:conversations:edit-message',
  CONVERSATIONS_DELETE_MESSAGE: 'aura:conversations:delete-message',
  CONVERSATIONS_EXPORT: 'aura:conversations:export',
  CONVERSATIONS_SEARCH: 'aura:conversations:search',

  // Memory
  MEMORY_LIST: 'aura:memory:list',
  MEMORY_CREATE: 'aura:memory:create',
  MEMORY_UPDATE: 'aura:memory:update',
  MEMORY_DELETE: 'aura:memory:delete',
  MEMORY_APPROVE: 'aura:memory:approve',
  MEMORY_CLEAR_ALL: 'aura:memory:clear-all',
  MEMORY_EXPORT: 'aura:memory:export',
  MEMORY_IMPORT: 'aura:memory:import',

  // Projects & Tasks
  PROJECTS_LIST: 'aura:projects:list',
  PROJECTS_CREATE: 'aura:projects:create',
  PROJECTS_UPDATE: 'aura:projects:update',
  PROJECTS_DELETE: 'aura:projects:delete',
  TASKS_LIST: 'aura:tasks:list',
  TASKS_CREATE: 'aura:tasks:create',
  TASKS_UPDATE: 'aura:tasks:update',
  TASKS_DELETE: 'aura:tasks:delete',

  // PC Tools & System
  TOOLS_LIST_POLICIES: 'aura:tools:list-policies',
  TOOLS_EXECUTE: 'aura:tools:execute',
  TOOLS_RESOLVE_APPROVAL: 'aura:tools:resolve-approval',
  APPS_DETECT: 'aura:apps:detect',
  APPS_BROWSE_EXECUTABLE: 'aura:apps:browse-executable',

  // Screen Vision
  VISION_LIST_SOURCES: 'aura:vision:list-sources',
  VISION_CAPTURE_SOURCE: 'aura:vision:capture-source',
  VISION_ANALYZE: 'aura:vision:analyze',

  // Daily Briefing
  BRIEFING_LIST: 'aura:briefing:list',
  BRIEFING_REFRESH: 'aura:briefing:refresh',
  BRIEFING_TOGGLE_SAVE: 'aura:briefing:toggle-save',
  BRIEFING_DISMISS: 'aura:briefing:dismiss',
  BRIEFING_OPEN_LINK: 'aura:briefing:open-link',

  // Mobile Remote
  REMOTE_STATUS: 'aura:remote:status',
  REMOTE_START: 'aura:remote:start',
  REMOTE_STOP: 'aura:remote:stop',
  REMOTE_REVOKE_DEVICE: 'aura:remote:revoke-device',
  REMOTE_REGENERATE_PAIRING: 'aura:remote:regenerate-pairing',

  // Windows, Mascot & Diagnostics
  WINDOW_CONTROL: 'aura:window:control',
  WINDOW_SHOW_DASHBOARD: 'aura:window:show-dashboard',
  MASCOT_SET_VISIBILITY: 'aura:mascot:set-visibility',
  MASCOT_OPEN_CONTEXT_MENU: 'aura:mascot:open-context-menu',
  MASCOT_START_DRAG: 'aura:mascot:start-drag',
  MASCOT_SET_POSITION: 'aura:mascot:set-position',
  DIAGNOSTICS_GET: 'aura:diagnostics:get',
  DATA_BACKUP_EXPORT: 'aura:data:backup-export',
  DATA_OPEN_USER_DATA_DIR: 'aura:data:open-user-data-dir',

  // Main -> Renderer push events
  EVENT_CHAT_STREAM: 'aura:event:chat-stream',
  EVENT_ASSISTANT_STATE: 'aura:event:assistant-state',
  EVENT_PUSH_TO_TALK: 'aura:event:push-to-talk',
  EVENT_NAVIGATE: 'aura:event:navigate',
  EVENT_APPROVAL_REQUEST: 'aura:event:approval-request',
  EVENT_REMOTE_STATUS: 'aura:event:remote-status',
  EVENT_MASCOT_INTERACTION: 'aura:event:mascot-interaction',
} as const;
