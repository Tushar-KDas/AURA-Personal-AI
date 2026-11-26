import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
import { clipboard, shell } from 'electron';
import { z } from 'zod';
import { validateExternalUrl } from '../shared/utilities/url-safety.js';
import type { CustomAppPath, ToolExecutionResult, ToolPermissionPolicy } from '../shared/types/index.js';
import type { SettingsRepository } from '../services/storage/settings-repo.js';
import type { MemoryRepository } from '../services/memory/memory-repo.js';
import type { ProjectsRepository } from '../services/projects/projects-repo.js';
import type { TasksRepository } from '../services/tasks/tasks-repo.js';
import type { AuraLogger } from '../services/storage/logger.js';

const execFileAsync = promisify(execFile);

export interface DetectedAppInfo {
  appId: string;
  displayName: string;
  category: 'browser' | 'editor' | 'design' | 'windows' | 'custom';
  detected: boolean;
  resolvedPath: string | null;
  command: string | null;
  description: string;
}

const APPROVED_APPS_CATALOG: Array<{
  appId: string;
  displayName: string;
  aliases: string[];
  category: 'browser' | 'editor' | 'design' | 'windows';
  description: string;
  builtInExe?: string;
  candidatePaths: () => string[];
}> = [
  {
    appId: 'notepad',
    displayName: 'Notepad',
    aliases: ['notepad', 'notepad.exe'],
    category: 'windows',
    description: 'Windows Notepad quick text editor',
    builtInExe: 'notepad.exe',
    candidatePaths: () => ['C:\\Windows\\System32\\notepad.exe'],
  },
  {
    appId: 'calculator',
    displayName: 'Calculator',
    aliases: ['calculator', 'calc', 'calc.exe'],
    category: 'windows',
    description: 'Windows Calculator',
    builtInExe: 'calc.exe',
    candidatePaths: () => ['C:\\Windows\\System32\\calc.exe'],
  },
  {
    appId: 'explorer',
    displayName: 'File Explorer',
    aliases: ['explorer', 'file explorer', 'explorer.exe', 'files'],
    category: 'windows',
    description: 'Windows File Explorer',
    builtInExe: 'explorer.exe',
    candidatePaths: () => ['C:\\Windows\\explorer.exe'],
  },
  {
    appId: 'chrome',
    displayName: 'Google Chrome',
    aliases: ['chrome', 'google chrome'],
    category: 'browser',
    description: 'Google Chrome Web Browser',
    candidatePaths: () => [
      path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
      path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
      path.join(process.env['LOCALAPPDATA'] || '', 'Google\\Chrome\\Application\\chrome.exe'),
    ],
  },
  {
    appId: 'edge',
    displayName: 'Microsoft Edge',
    aliases: ['edge', 'microsoft edge', 'msedge'],
    category: 'browser',
    description: 'Microsoft Edge Web Browser',
    candidatePaths: () => [
      path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
      path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
    ],
  },
  {
    appId: 'vscode',
    displayName: 'VS Code',
    aliases: ['vscode', 'vs code', 'code', 'visual studio code'],
    category: 'editor',
    description: 'Visual Studio Code',
    candidatePaths: () => [
      path.join(process.env['LOCALAPPDATA'] || '', 'Programs\\Microsoft VS Code\\Code.exe'),
      path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'Microsoft VS Code\\Code.exe'),
    ],
  },
  {
    appId: 'photoshop',
    displayName: 'Adobe Photoshop',
    aliases: ['photoshop', 'adobe photoshop', 'ps'],
    category: 'design',
    description: 'Adobe Photoshop (auto-detected or user-configured path)',
    candidatePaths: () => findAdobeExecutable('Adobe Photoshop', 'Photoshop.exe'),
  },
  {
    appId: 'illustrator',
    displayName: 'Adobe Illustrator',
    aliases: ['illustrator', 'adobe illustrator', 'ai'],
    category: 'design',
    description: 'Adobe Illustrator (auto-detected or user-configured path)',
    candidatePaths: () => findAdobeExecutable('Adobe Illustrator', 'Support Files\\Contents\\Windows\\Illustrator.exe'),
  },
];

function findAdobeExecutable(folderPrefix: string, relExe: string): string[] {
  const adobeRoot = path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'Adobe');
  const results: string[] = [];
  try {
    if (!fs.existsSync(adobeRoot)) return results;
    for (const entry of fs.readdirSync(adobeRoot)) {
      if (entry.toLowerCase().startsWith(folderPrefix.toLowerCase())) {
        results.push(path.join(adobeRoot, entry, relExe));
      }
    }
  } catch {
    // ignore read errors
  }
  return results;
}

export function detectInstalledApps(customApps: CustomAppPath[] = []): DetectedAppInfo[] {
  const customMap = new Map(customApps.map((c) => [c.appId.toLowerCase(), c]));
  const detected: DetectedAppInfo[] = APPROVED_APPS_CATALOG.map((item) => {
    const custom = customMap.get(item.appId);
    if (custom && fs.existsSync(custom.executablePath)) {
      return {
        appId: item.appId,
        displayName: item.displayName,
        category: item.category,
        detected: true,
        resolvedPath: custom.executablePath,
        command: custom.executablePath,
        description: item.description,
      };
    }

    for (const candidate of item.candidatePaths()) {
      if (candidate && fs.existsSync(candidate)) {
        return {
          appId: item.appId,
          displayName: item.displayName,
          category: item.category,
          detected: true,
          resolvedPath: candidate,
          command: candidate,
          description: item.description,
        };
      }
    }

    return {
      appId: item.appId,
      displayName: item.displayName,
      category: item.category,
      detected: Boolean(item.builtInExe),
      resolvedPath: null,
      command: item.builtInExe ?? null,
      description: item.description,
    };
  });

  // Include any user-added custom shortcuts beyond built-in catalog
  for (const custom of customApps) {
    if (!APPROVED_APPS_CATALOG.some((c) => c.appId === custom.appId)) {
      const exists = fs.existsSync(custom.executablePath);
      detected.push({
        appId: custom.appId,
        displayName: custom.displayName,
        category: custom.category,
        detected: exists,
        resolvedPath: exists ? custom.executablePath : null,
        command: exists ? custom.executablePath : null,
        description: 'User-configured local application',
      });
    }
  }

  return detected;
}

export const TOOL_POLICIES: ToolPermissionPolicy[] = [
  {
    name: 'open_app',
    displayName: 'Launch Approved Application',
    description: 'Opens an allowlisted Windows application (Notepad, Calculator, Chrome, Edge, Explorer, VS Code, Photoshop, Illustrator, or user-configured apps).',
    permissionLevel: 'system-launch',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'open_website',
    displayName: 'Open Website (HTTPS/HTTP)',
    description: 'Opens a validated http:// or https:// website in your default browser.',
    permissionLevel: 'local-action',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'clipboard_write',
    displayName: 'Copy to Clipboard',
    description: 'Copies text or snippets to the Windows clipboard.',
    permissionLevel: 'local-action',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'clipboard_read',
    displayName: 'Read Clipboard (Requires Consent)',
    description: 'Reads current text from the Windows clipboard only when explicitly approved by you.',
    permissionLevel: 'clipboard-sensitive',
    requiresApproval: true,
    enabled: true,
  },
  {
    name: 'media_control',
    displayName: 'Windows Media Control',
    description: 'Triggers Windows media keys (play_pause, next, prev, mute, volume_up, volume_down).',
    permissionLevel: 'local-action',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'get_system_stats',
    displayName: 'System Status (CPU & RAM)',
    description: 'Reads local CPU model/cores, load, RAM usage, uptime, and OS info.',
    permissionLevel: 'safe-read',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'get_current_time',
    displayName: 'Current Date & Local Time',
    description: 'Reads current system date, time, and timezone.',
    permissionLevel: 'safe-read',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'get_battery_status',
    displayName: 'Battery Status',
    description: 'Reads Windows battery charge percentage and AC power status.',
    permissionLevel: 'safe-read',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'save_memory',
    displayName: 'Save Memory Fact',
    description: 'Saves an approved or suggested user preference/fact into local Memory Center.',
    permissionLevel: 'local-action',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'search_memories',
    displayName: 'Search Local Memories',
    description: 'Searches approved user memories stored locally.',
    permissionLevel: 'safe-read',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'get_project_context',
    displayName: 'Retrieve Project Notes & Status',
    description: 'Fetches saved project details, notes, and tasks from My Projects.',
    permissionLevel: 'safe-read',
    requiresApproval: false,
    enabled: true,
  },
  {
    name: 'create_task',
    displayName: 'Create Task / Reminder',
    description: 'Adds a personal task into Task Manager.',
    permissionLevel: 'local-action',
    requiresApproval: false,
    enabled: true,
  },
];

const OpenAppSchema = z.object({ applicationName: z.string().trim().min(1).max(80) });
const OpenWebsiteSchema = z.object({ url: z.string().trim().min(1).max(2000) });
const ClipboardWriteSchema = z.object({ text: z.string().min(1).max(50_000) });
const MediaControlSchema = z.object({
  action: z.enum(['play_pause', 'next', 'prev', 'mute', 'volume_up', 'volume_down']),
});
const SaveMemorySchema = z.object({
  title: z.string().trim().min(1).max(120),
  content: z.string().trim().min(1).max(1500),
  category: z
    .enum([
      'user-profile',
      'language-preferences',
      'personality-preferences',
      'interests',
      'projects',
      'goals',
      'approved-personal',
      'tasks-reminders',
    ])
    .default('approved-personal'),
});
const SearchMemoriesSchema = z.object({ query: z.string().trim().min(1).max(200) });
const ProjectContextSchema = z.object({ query: z.string().trim().max(200).default('') });
const CreateTaskSchema = z.object({
  title: z.string().trim().min(1).max(240),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
  notes: z.string().max(1000).default(''),
});

export interface PendingApprovalRequest {
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  reason: string;
  createdAt: string;
  resolve: (approved: boolean) => void;
}

export class DesktopToolRegistry {
  private policies = new Map<string, ToolPermissionPolicy>(TOOL_POLICIES.map((p) => [p.name, { ...p }]));
  private pendingApprovals = new Map<string, PendingApprovalRequest>();

  constructor(
    private readonly settingsRepo: SettingsRepository,
    private readonly memoryRepo: MemoryRepository,
    private readonly projectsRepo: ProjectsRepository,
    private readonly tasksRepo: TasksRepository,
    private readonly logger?: AuraLogger,
    private readonly onRequestUserApproval?: (req: Omit<PendingApprovalRequest, 'resolve'>) => void,
  ) {}

  listPolicies(): ToolPermissionPolicy[] {
    return Array.from(this.policies.values());
  }

  resolveApproval(approvalId: string, approved: boolean): boolean {
    const req = this.pendingApprovals.get(approvalId);
    if (!req) return false;
    this.pendingApprovals.delete(approvalId);
    req.resolve(approved);
    return true;
  }

  getGeminiFunctionDeclarations() {
    return [
      {
        name: 'open_app',
        description:
          'Opens an approved Windows desktop application (notepad, calculator, explorer, chrome, edge, vscode, photoshop, illustrator, or a configured custom app). Never pass raw arbitrary file paths.',
        parameters: {
          type: 'OBJECT',
          properties: {
            applicationName: {
              type: 'STRING',
              description: 'Name of the approved application to launch, e.g. "notepad", "calculator", "chrome", "edge", "explorer", "vscode", "photoshop", "illustrator".',
            },
          },
          required: ['applicationName'],
        },
      },
      {
        name: 'open_website',
        description: 'Opens a valid http:// or https:// website URL in the user default web browser.',
        parameters: {
          type: 'OBJECT',
          properties: {
            url: { type: 'STRING', description: 'Valid http or https URL to open.' },
          },
          required: ['url'],
        },
      },
      {
        name: 'clipboard_write',
        description: 'Copies text, code snippets, or links to the Windows clipboard.',
        parameters: {
          type: 'OBJECT',
          properties: {
            text: { type: 'STRING', description: 'Text to copy into Windows clipboard.' },
          },
          required: ['text'],
        },
      },
      {
        name: 'clipboard_read',
        description: 'Reads the current text from the Windows clipboard. Requires explicit user consent.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'media_control',
        description: 'Controls Windows media playback and audio volume.',
        parameters: {
          type: 'OBJECT',
          properties: {
            action: {
              type: 'STRING',
              enum: ['play_pause', 'next', 'prev', 'mute', 'volume_up', 'volume_down'],
              description: 'Media key action to send.',
            },
          },
          required: ['action'],
        },
      },
      {
        name: 'get_system_stats',
        description: 'Returns live Windows CPU, RAM usage, OS version, and uptime.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'get_current_time',
        description: 'Returns the current local date, time, day of week, and timezone.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'get_battery_status',
        description: 'Returns laptop/PC battery charge level and AC charging status on Windows.',
        parameters: { type: 'OBJECT', properties: {} },
      },
      {
        name: 'save_memory',
        description: 'Saves an important user preference, goal, interest, or project fact to local Memory Center.',
        parameters: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING', description: 'Short label for the memory fact.' },
            content: { type: 'STRING', description: 'Concise factual detail to remember.' },
            category: {
              type: 'STRING',
              enum: [
                'user-profile',
                'language-preferences',
                'personality-preferences',
                'interests',
                'projects',
                'goals',
                'approved-personal',
                'tasks-reminders',
              ],
            },
          },
          required: ['title', 'content'],
        },
      },
      {
        name: 'search_memories',
        description: 'Searches saved approved local memories by keyword.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: { type: 'STRING', description: 'Keyword to search in user memories.' },
          },
          required: ['query'],
        },
      },
      {
        name: 'get_project_context',
        description: 'Retrieves saved projects, notes, progress summaries, and pending project tasks from My Projects.',
        parameters: {
          type: 'OBJECT',
          properties: {
            query: { type: 'STRING', description: 'Project name or keyword (leave empty for all active projects).' },
          },
        },
      },
      {
        name: 'create_task',
        description: 'Creates a new personal task or reminder in Task Manager.',
        parameters: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING', description: 'Task title.' },
            priority: { type: 'STRING', enum: ['low', 'medium', 'high'] },
            notes: { type: 'STRING', description: 'Optional task notes.' },
          },
          required: ['title'],
        },
      },
    ];
  }

  async execute(
    toolName: string,
    rawArgs: Record<string, unknown>,
    options?: { bypassApprovalForDirectUi?: boolean },
  ): Promise<ToolExecutionResult> {
    const executedAt = new Date().toISOString();
    const policy = this.policies.get(toolName);
    if (!policy) {
      return {
        success: false,
        toolName,
        error: `Tool "${toolName}" is not in AURA's allowlisted tool registry.`,
        executedAt,
      };
    }
    if (!policy.enabled) {
      return {
        success: false,
        toolName,
        error: `Tool "${toolName}" is disabled by user policy.`,
        executedAt,
      };
    }

    if (policy.requiresApproval && !options?.bypassApprovalForDirectUi) {
      if (!this.onRequestUserApproval) {
        return {
          success: false,
          toolName,
          requiresApproval: true,
          error: `Tool "${toolName}" requires explicit user consent and no interactive approval handler is active.`,
          executedAt,
        };
      }
      const approvalId = `apr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const approved = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => {
          this.pendingApprovals.delete(approvalId);
          resolve(false);
        }, 45_000);
        this.pendingApprovals.set(approvalId, {
          id: approvalId,
          toolName,
          args: rawArgs,
          reason: policy.description,
          createdAt: new Date().toISOString(),
          resolve: (ok) => {
            clearTimeout(timer);
            resolve(ok);
          },
        });
        this.onRequestUserApproval!({
          id: approvalId,
          toolName,
          args: rawArgs,
          reason: policy.description,
          createdAt: new Date().toISOString(),
        });
      });

      if (!approved) {
        this.logger?.info('tools', `User declined or timed out approval for tool "${toolName}".`);
        return {
          success: false,
          toolName,
          error: `User declined permission to run "${toolName}".`,
          executedAt,
        };
      }
    }

    try {
      switch (toolName) {
        case 'open_app':
          return await this.runOpenApp(OpenAppSchema.parse(rawArgs), executedAt);
        case 'open_website':
          return await this.runOpenWebsite(OpenWebsiteSchema.parse(rawArgs), executedAt);
        case 'clipboard_write':
          return await this.runClipboardWrite(ClipboardWriteSchema.parse(rawArgs), executedAt);
        case 'clipboard_read':
          return await this.runClipboardRead(executedAt);
        case 'media_control':
          return await this.runMediaControl(MediaControlSchema.parse(rawArgs), executedAt);
        case 'get_system_stats':
          return this.runSystemStats(executedAt);
        case 'get_current_time':
          return this.runCurrentTime(executedAt);
        case 'get_battery_status':
          return await this.runBatteryStatus(executedAt);
        case 'save_memory':
          return await this.runSaveMemory(SaveMemorySchema.parse(rawArgs), executedAt);
        case 'search_memories':
          return this.runSearchMemories(SearchMemoriesSchema.parse(rawArgs), executedAt);
        case 'get_project_context':
          return this.runGetProjectContext(ProjectContextSchema.parse(rawArgs), executedAt);
        case 'create_task':
          return await this.runCreateTask(CreateTaskSchema.parse(rawArgs), executedAt);
        default:
          return { success: false, toolName, error: 'Unsupported tool.', executedAt };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger?.warn('tools', `Tool "${toolName}" failed validation or execution: ${msg}`);
      return { success: false, toolName, error: msg, executedAt };
    }
  }

  private async runOpenApp(args: z.infer<typeof OpenAppSchema>, executedAt: string): Promise<ToolExecutionResult> {
    const req = args.applicationName.toLowerCase();
    const settings = this.settingsRepo.getSnapshot();
    const detected = detectInstalledApps(settings.customApps);

    const catalogMatch = APPROVED_APPS_CATALOG.find(
      (c) => c.appId === req || c.displayName.toLowerCase() === req || c.aliases.includes(req),
    );
    const appInfo = catalogMatch
      ? detected.find((d) => d.appId === catalogMatch.appId)
      : detected.find((d) => d.appId.toLowerCase() === req || d.displayName.toLowerCase() === req);

    if (!appInfo) {
      return {
        success: false,
        toolName: 'open_app',
        error: `Application "${args.applicationName}" is not in the approved applications list.`,
        executedAt,
      };
    }

    const target = appInfo.resolvedPath ?? appInfo.command;
    if (!target) {
      return {
        success: false,
        toolName: 'open_app',
        error: `${appInfo.displayName} is not installed or its path has not been configured in PC Tools.`,
        executedAt,
      };
    }

    if (appInfo.resolvedPath) {
      if (!fs.existsSync(appInfo.resolvedPath) || path.extname(appInfo.resolvedPath).toLowerCase() !== '.exe') {
        return {
          success: false,
          toolName: 'open_app',
          error: `Validated .exe not found at "${appInfo.resolvedPath}".`,
          executedAt,
        };
      }
    }

    await new Promise<void>((resolve, reject) => {
      const child = spawn(target, [], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.once('error', reject);
      child.once('spawn', () => {
        child.unref();
        resolve();
      });
    });

    this.logger?.info('tools', `Launched approved application: ${appInfo.displayName}`);
    return {
      success: true,
      toolName: 'open_app',
      data: { appId: appInfo.appId, displayName: appInfo.displayName, launchedTarget: target },
      executedAt,
    };
  }

  private async runOpenWebsite(args: z.infer<typeof OpenWebsiteSchema>, executedAt: string): Promise<ToolExecutionResult> {
    const check = validateExternalUrl(args.url);
    if (!check.valid || !check.normalizedUrl) {
      return {
        success: false,
        toolName: 'open_website',
        error: check.reason ?? 'Blocked unsafe URL.',
        executedAt,
      };
    }
    await shell.openExternal(check.normalizedUrl);
    this.logger?.info('tools', `Opened validated URL externally: ${check.normalizedUrl}`);
    return {
      success: true,
      toolName: 'open_website',
      data: { openedUrl: check.normalizedUrl },
      executedAt,
    };
  }

  private async runClipboardWrite(args: z.infer<typeof ClipboardWriteSchema>, executedAt: string): Promise<ToolExecutionResult> {
    await Promise.resolve(clipboard.writeText(args.text));
    this.logger?.info('tools', `Wrote ${args.text.length} chars to clipboard.`);
    return {
      success: true,
      toolName: 'clipboard_write',
      data: { characterCount: args.text.length },
      executedAt,
    };
  }

  private async runClipboardRead(executedAt: string): Promise<ToolExecutionResult> {
    const text = await Promise.resolve(clipboard.readText());
    return {
      success: true,
      toolName: 'clipboard_read',
      data: { text, length: text.length },
      executedAt,
    };
  }

  private async runMediaControl(args: z.infer<typeof MediaControlSchema>, executedAt: string): Promise<ToolExecutionResult> {
    const vkMap: Record<z.infer<typeof MediaControlSchema>['action'], number> = {
      play_pause: 0xb3,
      next: 0xb0,
      prev: 0xb1,
      mute: 0xad,
      volume_down: 0xae,
      volume_up: 0xaf,
    };
    const vk = vkMap[args.action];
    const psScript = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class AuraMediaKeys {
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
[AuraMediaKeys]::keybd_event(${vk}, 0, 0, [UIntPtr]::Zero)
[AuraMediaKeys]::keybd_event(${vk}, 0, 2, [UIntPtr]::Zero)
`.trim();

    await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
      windowsHide: true,
      timeout: 5000,
    });
    return {
      success: true,
      toolName: 'media_control',
      data: { action: args.action },
      executedAt,
    };
  }

  private runSystemStats(executedAt: string): ToolExecutionResult {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const cpus = os.cpus();
    return {
      success: true,
      toolName: 'get_system_stats',
      data: {
        hostname: os.hostname(),
        platform: os.platform(),
        arch: os.arch(),
        osRelease: os.release(),
        cpuModel: cpus[0]?.model ?? 'Unknown CPU',
        cpuCores: cpus.length,
        totalRamGb: Number((totalMem / 1024 ** 3).toFixed(2)),
        usedRamGb: Number((usedMem / 1024 ** 3).toFixed(2)),
        freeRamGb: Number((freeMem / 1024 ** 3).toFixed(2)),
        ramUsagePercent: Math.round((usedMem / totalMem) * 100),
        uptimeMinutes: Math.round(os.uptime() / 60),
      },
      executedAt,
    };
  }

  private runCurrentTime(executedAt: string): ToolExecutionResult {
    const now = new Date();
    return {
      success: true,
      toolName: 'get_current_time',
      data: {
        iso: now.toISOString(),
        localTime: now.toLocaleTimeString(),
        localDate: now.toLocaleDateString(undefined, {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        }),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      executedAt,
    };
  }

  private async runBatteryStatus(executedAt: string): Promise<ToolExecutionResult> {
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Get-CimInstance Win32_Battery | Select-Object EstimatedChargeRemaining, BatteryStatus | ConvertTo-Json -Compress',
        ],
        { windowsHide: true, timeout: 4000 },
      );
      const trimmed = stdout.trim();
      if (!trimmed) {
        return {
          success: true,
          toolName: 'get_battery_status',
          data: { hasBattery: false, message: 'Desktop AC power (no battery sensor reported).' },
          executedAt,
        };
      }
      const parsed = JSON.parse(trimmed);
      const item = Array.isArray(parsed) ? parsed[0] : parsed;
      return {
        success: true,
        toolName: 'get_battery_status',
        data: {
          hasBattery: true,
          percent: item.EstimatedChargeRemaining ?? null,
          charging: item.BatteryStatus === 2 || item.BatteryStatus === 6 || item.BatteryStatus === 7,
          statusCode: item.BatteryStatus ?? null,
        },
        executedAt,
      };
    } catch (err) {
      return {
        success: false,
        toolName: 'get_battery_status',
        error: err instanceof Error ? err.message : String(err),
        executedAt,
      };
    }
  }

  private async runSaveMemory(args: z.infer<typeof SaveMemorySchema>, executedAt: string): Promise<ToolExecutionResult> {
    const settings = this.settingsRepo.getSnapshot();
    if (!settings.privacy.memoryEnabled) {
      return { success: false, toolName: 'save_memory', error: 'Memory saving is disabled in Privacy Settings.', executedAt };
    }
    const created = await this.memoryRepo.create({
      category: args.category,
      title: args.title,
      content: args.content,
      tags: ['aura-suggested'],
      approved: !settings.privacy.autoMemorySuggestions ? false : true,
      source: 'ai-suggested',
    });
    if (!created.ok) {
      return { success: false, toolName: 'save_memory', error: created.error, executedAt };
    }
    return {
      success: true,
      toolName: 'save_memory',
      data: { memoryId: created.item?.id, approved: created.item?.approved, title: created.item?.title },
      executedAt,
    };
  }

  private runSearchMemories(args: z.infer<typeof SearchMemoriesSchema>, executedAt: string): ToolExecutionResult {
    const matches = this.memoryRepo.list({ approvedOnly: true, search: args.query }).slice(0, 10);
    return {
      success: true,
      toolName: 'search_memories',
      data: { count: matches.length, matches },
      executedAt,
    };
  }

  private runGetProjectContext(args: z.infer<typeof ProjectContextSchema>, executedAt: string): ToolExecutionResult {
    const projects = this.projectsRepo.findRelevantProjects(args.query).slice(0, 6);
    const enriched = projects.map((p) => ({
      ...p,
      tasks: this.tasksRepo.list({ projectId: p.id }),
    }));
    return {
      success: true,
      toolName: 'get_project_context',
      data: { count: enriched.length, projects: enriched },
      executedAt,
    };
  }

  private async runCreateTask(args: z.infer<typeof CreateTaskSchema>, executedAt: string): Promise<ToolExecutionResult> {
    const created = await this.tasksRepo.create({
      projectId: null,
      title: args.title,
      priority: args.priority,
      notes: args.notes,
      completed: false,
      dueDate: null,
    });
    if (!created.ok) {
      return { success: false, toolName: 'create_task', error: created.error, executedAt };
    }
    return {
      success: true,
      toolName: 'create_task',
      data: created.task,
      executedAt,
    };
  }
}
