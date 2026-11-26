import type { AppSettings, RssFeedSource } from '../types/index.js';

export const DEFAULT_RSS_FEEDS: RssFeedSource[] = [
  {
    id: 'feed-huggingface-blog',
    name: 'Hugging Face Blog',
    url: 'https://huggingface.co/blog/feed.xml',
    category: 'AI & Tech',
    enabled: true,
  },
  {
    id: 'feed-google-ai-blog',
    name: 'Google AI Blog',
    url: 'https://blog.google/technology/ai/rss/',
    category: 'AI & Tech',
    enabled: true,
  },
  {
    id: 'feed-smashing-mag',
    name: 'Smashing Magazine',
    url: 'https://www.smashingmagazine.com/feed/',
    category: 'Design & Creative',
    enabled: true,
  },
  {
    id: 'feed-hn-frontpage',
    name: 'Hacker News (Tech & Dev)',
    url: 'https://hnrss.org/frontpage?count=10',
    category: 'Productivity & Dev',
    enabled: true,
  },
  {
    id: 'feed-youtube-creators',
    name: 'YouTube Official Blog',
    url: 'https://blog.youtube/rss/',
    category: 'YouTube & Creator',
    enabled: false,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  schemaVersion: 1,
  general: {
    launchOnStartup: false,
    minimizeToTray: true,
    uiLanguage: 'auto',
    notificationsEnabled: true,
    onboardingCompleted: false,
    userDisplayName: 'Sweetheart',
  },
  appearance: {
    theme: 'dark-espresso',
    mascotEnabled: true,
    mascotSize: 'normal',
    mascotPosition: {},
    animationsEnabled: true,
    reducedMotion: false,
  },
  ai: {
    freeOnlyMode: true,
    activeTextModelId: 'gemini-3.5-flash-lite',
    activeLiveModelId: 'gemini-3.8-live',
    activeTtsModelId: 'gemini-3.8-flash-lite-tts',
    offlineMode: false,
    dailyBudgetSafetyCapRequests: 250,
  },
  voice: {
    selectedVoice: 'Aoede',
    voiceLanguage: 'auto',
    outputVolume: 0.9,
    speakingSpeed: 1.0,
    pushToTalkShortcut: 'Alt+Space',
    voiceMode: 'push-to-talk',
    preferredMicId: 'default',
    autoBargeIn: true,
  },
  personality: {
    personaId: 'girlfriend',
    affectionLevel: 4,
    playfulness: 4,
    humor: 3,
    formality: 1,
    responseLength: 'balanced',
    greetingStyle: 'warm',
    preferredLanguage: 'auto',
  },
  privacy: {
    cloudUploadsConsent: false,
    cloudConsentTimestamp: null,
    microphoneConsent: false,
    screenVisionEnabled: false, // Disabled by default per privacy spec
    memoryEnabled: true,
    autoMemorySuggestions: true,
    redactSensitiveLogs: true,
  },
  briefing: {
    categories: ['AI & Tech', 'Design & Creative', 'Productivity & Dev'],
    feeds: DEFAULT_RSS_FEEDS,
  },
  remote: {
    enabled: false, // Disabled by default per security spec
    port: 38450,
    allowVoiceFromMobile: true,
    allowSafeToolsFromMobile: false,
  },
  customApps: [],
};

export const SUGGESTED_INITIAL_INTERESTS: Array<{ title: string; content: string; tags: string[] }> = [
  {
    title: 'Graphic Design',
    content: 'Interested in Graphic Design workflows and visual composition.',
    tags: ['design', 'creative'],
  },
  {
    title: 'AI Creative Design',
    content: 'Explores AI Creative Design tools and visual ideation.',
    tags: ['ai', 'design'],
  },
  {
    title: 'Adobe Photoshop & Illustrator',
    content: 'Works with Adobe Photoshop and Adobe Illustrator for design projects.',
    tags: ['adobe', 'photoshop', 'illustrator'],
  },
  {
    title: 'Adobe Stock',
    content: 'Interested in Adobe Stock creative assets and contributions.',
    tags: ['adobe-stock', 'design'],
  },
  {
    title: 'Antigravity Projects',
    content: 'Builds software and AI projects using Google Antigravity.',
    tags: ['antigravity', 'development'],
  },
  {
    title: 'ToonJhinuk YouTube',
    content: 'Creates or manages ToonJhinuk YouTube creative content.',
    tags: ['youtube', 'toonjhinuk', 'content'],
  },
  {
    title: 'n8n Automation',
    content: 'Interested in workflow automation using n8n.',
    tags: ['automation', 'n8n'],
  },
  {
    title: 'Personal Website Projects',
    content: 'Maintains and builds personal website and portfolio projects.',
    tags: ['web', 'portfolio'],
  },
];
