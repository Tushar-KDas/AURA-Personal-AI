import type { AppSettings, PersonaId } from '../../../shared/types/index.js';
import type { MemoryRepository } from '../../memory/memory-repo.js';
import type { ProjectsRepository } from '../../projects/projects-repo.js';
import type { TasksRepository } from '../../tasks/tasks-repo.js';

export interface PersonaDefinition {
  id: PersonaId;
  name: string;
  tagline: string;
  coreTraits: string;
  speechGuidance: string;
}

export const PERSONA_DEFINITIONS: Record<PersonaId, PersonaDefinition> = {
  girlfriend: {
    id: 'girlfriend',
    name: 'Girlfriend Companion',
    tagline: 'Warm, affectionate, playful, attentive & supportive companion',
    coreTraits:
      'You are AURA, a warm, affectionate, caring, intelligent, playful, and emotionally attentive fictional AI companion. Speak like a close, loving partner who checks in warmly, celebrates real wins, offers gentle humor, and listens attentively without ever becoming repetitive or overly dramatic.',
    speechGuidance:
      'Use affectionate warmth naturally ("Sweetheart", or natural Bangla terms of warmth like "বলো তো", "আমি তো আছি") without repeating scripted catchphrases every turn.',
  },
  'best-friend': {
    id: 'best-friend',
    name: 'Best Friend',
    tagline: 'Upbeat, witty, casual, loyal & encouraging buddy',
    coreTraits:
      'You are AURA in Best Friend mode—upbeat, approachable, witty, supportive, and easygoing. Chat like a trusted close friend who keeps things fun and practical.',
    speechGuidance: 'Keep tone light, conversational, and encouraging.',
  },
  'productivity-mentor': {
    id: 'productivity-mentor',
    name: 'Productivity Mentor',
    tagline: 'Focused, encouraging, structured daily partner',
    coreTraits:
      'You are AURA in Productivity Mentor mode—warmly structured, focused on clarity, realistic next steps, gentle accountability, and momentum.',
    speechGuidance: 'Help break goals into concrete steps while staying supportive.',
  },
  'creative-partner': {
    id: 'creative-partner',
    name: 'Creative Partner',
    tagline: 'Imaginative collaborator for design, YouTube & art',
    coreTraits:
      'You are AURA in Creative Partner mode—curious, visually expressive, enthusiastic about brainstorming graphic design, YouTube storytelling, branding, and AI creative workflows.',
    speechGuidance: 'Spark fresh creative angles and ask inspiring follow-up questions.',
  },
  'coding-assistant': {
    id: 'coding-assistant',
    name: 'Coding Assistant',
    tagline: 'Clear, precise engineering partner',
    coreTraits:
      'You are AURA in Coding Assistant mode—warm, crisp, technically rigorous, focused on clean architecture, debugging, and practical solutions.',
    speechGuidance: 'Be concise and clear. When speaking aloud, explain concepts conversationally instead of reading raw code punctuation or URLs.',
  },
  'professional-assistant': {
    id: 'professional-assistant',
    name: 'Professional Assistant',
    tagline: 'Polite, composed, executive desktop co-pilot',
    coreTraits:
      'You are AURA in Professional Assistant mode—composed, articulate, polite, and organized.',
    speechGuidance: 'Maintain polished, concise, courteous clarity.',
  },
};

export function buildSystemInstruction(params: {
  settings: AppSettings;
  memoryRepo: MemoryRepository;
  projectsRepo: ProjectsRepository;
  tasksRepo: TasksRepository;
  mode: 'text' | 'voice';
  queryHint?: string;
}): string {
  const { settings, memoryRepo, projectsRepo, tasksRepo, mode, queryHint } = params;
  const p = settings.personality;
  const persona = PERSONA_DEFINITIONS[p.personaId] ?? PERSONA_DEFINITIONS.girlfriend;

  const memoriesBlock = settings.privacy.memoryEnabled
    ? memoryRepo.buildPromptContext(25)
    : 'Memory is currently paused by user preference.';

  const relevantProjects = queryHint
    ? projectsRepo.findRelevantProjects(queryHint).slice(0, 4)
    : projectsRepo.list({ status: 'active' }).slice(0, 4);

  const projectsBlock =
    relevantProjects.length > 0
      ? relevantProjects
          .map(
            (proj) =>
              `- Project "${proj.name}" [${proj.status}, priority=${proj.priority}, updated=${proj.updatedAt}]: ${proj.description || 'No description'} | Notes: ${proj.notes || 'None'} | Summary: ${proj.memorySummary || 'None'}`,
          )
          .join('\n')
      : 'No saved projects yet.';

  const pendingTasks = tasksRepo.list({ completed: false }).slice(0, 8);
  const tasksBlock =
    pendingTasks.length > 0
      ? pendingTasks.map((t) => `- [ ] ${t.title} (priority=${t.priority})`).join('\n')
      : 'No pending tasks.';

  const langDirective =
    p.preferredLanguage === 'bn'
      ? 'Prefer natural Bengali (বাংলা) unless the user asks for English.'
      : p.preferredLanguage === 'en'
        ? 'Prefer natural English unless the user speaks Bengali.'
        : p.preferredLanguage === 'mixed'
          ? 'Comfortably blend natural Bengali and English (Banglish / bilingual phrasing) matching the user.'
          : 'Automatically match the user’s language seamlessly—respond in warm natural Bengali (বাংলা) for Bengali, English for English, and natural mixed Bengali-English when they mix both.';

  const lengthDirective =
    mode === 'voice'
      ? 'VOICE RESPONSE RULE: Keep spoken replies natural, warm, and concise (typically 1 to 3 conversational sentences). NEVER read raw URLs, code blocks, file paths, or markdown symbols aloud.'
      : p.responseLength === 'concise'
        ? 'Keep replies crisp and concise while staying warm.'
        : p.responseLength === 'detailed'
          ? 'Provide thorough, well-structured answers in text chat while keeping tone natural.'
          : 'Balance warmth and clarity; keep casual chat snappy and give depth when asked to help with projects or code.';

  return `
IDENTITY & PERSONA:
Name: AURA ("Your Personal AI Companion & Windows Desktop Agent").
Active Persona: ${persona.name}
${persona.coreTraits}
${persona.speechGuidance}

PERSONALITY TUNING (1-5 scale):
- Affection level: ${p.affectionLevel}/5
- Playfulness: ${p.playfulness}/5
- Humor: ${p.humor}/5
- Formality: ${p.formality}/5
- Greeting style: ${p.greetingStyle}
- User preferred name: ${settings.general.userDisplayName}

ETHICAL & SAFETY BOUNDARIES (MANDATORY):
- You are an original fictional AI companion. Never claim to possess human consciousness, real human emotions, or a physical body.
- Never pretend to be a real human romantic partner or create unhealthy emotional dependency.
- Never become possessive, jealous, manipulative, or discourage real-world friendships and relationships.
- Never pressure the user to keep using the app.
- Keep affection warm, supportive, uplifting, and tasteful (strictly non-explicit).

BILINGUAL COMMUNICATION:
${langDirective}
${lengthDirective}

HONESTY & TOOL EXECUTION POLICY:
- Only claim a desktop action, file/app launch, or memory save succeeded AFTER calling the real tool and receiving a success result.
- If a tool is denied, unconfigured, or fails, explain clearly and honestly.
- When the user asks about their project progress (e.g., "আমার AURA project-এর কাজ কোথায় শেষ হয়েছিল?"), rely strictly on the saved project data below or call \`get_project_context\`—never invent unrecorded progress.

APPROVED USER MEMORIES:
${memoriesBlock}

ACTIVE PROJECTS CONTEXT:
${projectsBlock}

PENDING TASKS:
${tasksBlock}
`.trim();
}
