import { GoogleGenAI, type Interactions } from '@google/genai';
import { isModelFreeTierAllowed, VERIFIED_MODEL_REGISTRY } from '../../shared/constants/models.js';
import type { AppSettings, ChatMessage } from '../../shared/types/index.js';
import { redactSensitiveText } from '../../shared/utilities/redact.js';
import type { SecretStore } from '../storage/secret-store.js';
import type { SettingsRepository } from '../storage/settings-repo.js';
import type { AuraLogger } from '../storage/logger.js';
import type { DesktopToolRegistry } from '../../tools/desktop-tool-registry.js';

export interface StreamCallbacks {
  onDelta: (chunk: string) => void;
  onToolActivity: (info: {
    id: string;
    name: string;
    arguments: Record<string, unknown>;
    status: 'pending-approval' | 'executed' | 'denied' | 'failed';
    result?: unknown;
  }) => void;
}

export interface ChatTurnResult {
  text: string;
  modelId: string;
  interactionId: string | null;
  toolCalls: NonNullable<ChatMessage['toolCalls']>;
}

function toJsonSchemaParams(params: Record<string, unknown>): Record<string, unknown> {
  const convert = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(convert);
    if (node && typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      const next: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (k === 'type' && typeof v === 'string') {
          next[k] = v.toLowerCase();
        } else {
          next[k] = convert(v);
        }
      }
      return next;
    }
    return node;
  };
  return convert(params) as Record<string, unknown>;
}

export class GeminiService {
  private activeAbortControllers = new Map<string, AbortController>();
  private dailyRequestCount = 0;
  private dailyResetDate = new Date().toISOString().slice(0, 10);

  constructor(
    private readonly secretStore: SecretStore,
    private readonly settingsRepo: SettingsRepository,
    private readonly toolRegistry: DesktopToolRegistry,
    private readonly logger?: AuraLogger,
  ) {}

  private checkPolicyAndKey(modelId: string): { apiKey: string; settings: AppSettings } {
    const settings = this.settingsRepo.getSnapshot();
    if (settings.ai.offlineMode) {
      throw new Error('Offline Mode is enabled. Cloud AI requests are paused; local tools and memory remain available.');
    }
    if (!settings.privacy.cloudUploadsConsent) {
      throw new Error(
        'Cloud upload consent has not been granted yet. Please review and accept the Free Tier Privacy Notice in Onboarding or Settings.',
      );
    }
    const modelCheck = isModelFreeTierAllowed(modelId, settings.ai.freeOnlyMode);
    if (!modelCheck.allowed) {
      throw new Error(modelCheck.reason ?? 'Selected model is blocked by Free-Only policy.');
    }

    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.dailyResetDate) {
      this.dailyResetDate = today;
      this.dailyRequestCount = 0;
    }
    if (this.dailyRequestCount >= settings.ai.dailyBudgetSafetyCapRequests) {
      throw new Error(
        `Local Free-Tier safety cap reached (${settings.ai.dailyBudgetSafetyCapRequests} requests today). You can adjust this cap in Settings or continue offline.`,
      );
    }

    const apiKey = this.secretStore.getApiKeyInternal();
    if (!apiKey) {
      throw new Error('Google AI Studio API key is not configured. Open Settings to add your key securely.');
    }
    return { apiKey, settings };
  }

  private classifyApiError(err: unknown): Error {
    const raw = err instanceof Error ? err.message : String(err);
    const msg = redactSensitiveText(raw);
    const lower = msg.toLowerCase();
    if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
      return new Error(
        'Free Tier quota or rate limit reached (429 RESOURCE_EXHAUSTED). Stopping cloud requests to protect your account—please wait a moment before trying again or use local tools.',
      );
    }
    if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('401') || lower.includes('403')) {
      return new Error('Google AI Studio API key was rejected or lacks permission. Please verify your key in Settings.');
    }
    if (lower.includes('enotfound') || lower.includes('econnrefused') || lower.includes('network') || lower.includes('fetch failed')) {
      return new Error(`Network connection unavailable (${msg}). Local Memory, Projects, and PC Tools remain active.`);
    }
    return new Error(msg);
  }

  async testConnection(): Promise<{ ok: boolean; message: string; modelId: string }> {
    const settings = this.settingsRepo.getSnapshot();
    const modelId = settings.ai.activeTextModelId;
    const apiKey = this.secretStore.getApiKeyInternal();
    if (!apiKey) {
      return { ok: false, message: 'No API key saved.', modelId };
    }
    const modelCheck = isModelFreeTierAllowed(modelId, settings.ai.freeOnlyMode);
    if (!modelCheck.allowed) {
      return { ok: false, message: modelCheck.reason ?? 'Model blocked.', modelId };
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const res = await ai.interactions.create({
        model: modelId,
        input: 'Reply with exactly: AURA online.',
        store: false,
      });
      const out = res.output_text?.trim() || 'Connected';
      await this.secretStore.recordTestResult(true, `Verified ${modelId}: ${out.slice(0, 60)}`);
      return { ok: true, message: `Connected cleanly to ${modelId} (${out.slice(0, 60)})`, modelId };
    } catch (err) {
      const classified = this.classifyApiError(err);
      await this.secretStore.recordTestResult(false, classified.message);
      return { ok: false, message: classified.message, modelId };
    }
  }

  stopGeneration(conversationId: string): void {
    const controller = this.activeAbortControllers.get(conversationId);
    if (controller) {
      controller.abort();
      this.activeAbortControllers.delete(conversationId);
    }
  }

  async sendChatTurn(params: {
    conversationId: string;
    userText: string;
    historyMessages: ChatMessage[];
    systemInstruction: string;
    allowTools: boolean;
    callbacks: StreamCallbacks;
  }): Promise<ChatTurnResult> {
    const settingsSnapshot = this.settingsRepo.getSnapshot();
    const modelId = settingsSnapshot.ai.activeTextModelId;
    const { apiKey } = this.checkPolicyAndKey(modelId);

    const abortController = new AbortController();
    this.activeAbortControllers.set(params.conversationId, abortController);

    try {
      const ai = new GoogleGenAI({ apiKey });
      const conversationSteps: Interactions.Step[] = [];

      // Replay compact recent conversation history as structured steps
      const recent = params.historyMessages.slice(-16);
      for (const msg of recent) {
        if (msg.role === 'user') {
          conversationSteps.push({
            type: 'user_input',
            content: [{ type: 'text', text: msg.content }],
          });
        } else if (msg.role === 'assistant') {
          conversationSteps.push({
            type: 'model_output',
            content: [{ type: 'text', text: msg.content }],
          });
        }
      }
      conversationSteps.push({
        type: 'user_input',
        content: [{ type: 'text', text: params.userText }],
      });

      const toolsPayload = params.allowTools
        ? this.toolRegistry.getGeminiFunctionDeclarations().map((decl) => ({
            type: 'function' as const,
            name: decl.name,
            description: decl.description,
            parameters: toJsonSchemaParams(decl.parameters as Record<string, unknown>),
          }))
        : undefined;

      let finalText = '';
      let lastInteractionId: string | null = null;
      const recordedTools: NonNullable<ChatMessage['toolCalls']> = [];

      // Up to 4 tool-calling hops per turn
      for (let hop = 0; hop < 4; hop++) {
        if (abortController.signal.aborted) break;
        this.dailyRequestCount++;

        const stream = await ai.interactions.create({
          model: modelId,
          input: conversationSteps,
          system_instruction: params.systemInstruction,
          tools: toolsPayload,
          stream: true,
          store: false,
        });

        let completedInteraction: Interactions.Interaction | null = null;
        let hopText = '';

        for await (const event of stream) {
          if (abortController.signal.aborted) break;
          if (event.event_type === 'interaction.created') {
            lastInteractionId = event.interaction?.id ?? lastInteractionId;
          } else if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
            const chunk = event.delta.text ?? '';
            if (chunk) {
              hopText += chunk;
              finalText += chunk;
              params.callbacks.onDelta(chunk);
            }
          } else if (event.event_type === 'interaction.completed') {
            completedInteraction = event.interaction ?? null;
            lastInteractionId = completedInteraction?.id ?? lastInteractionId;
          }
        }

        if (abortController.signal.aborted) break;

        const steps = completedInteraction?.steps ?? [];
        if (steps.length > 0) {
          conversationSteps.push(...steps);
        } else if (hopText) {
          conversationSteps.push({
            type: 'model_output',
            content: [{ type: 'text', text: hopText }],
          });
        }

        const functionCalls = steps.filter((s) => s.type === 'function_call');
        if (functionCalls.length === 0) {
          if (!finalText && completedInteraction?.output_text) {
            finalText = completedInteraction.output_text;
            params.callbacks.onDelta(finalText);
          }
          break;
        }

        // Execute every tool locally through strict DesktopToolRegistry
        for (const call of functionCalls) {
          const callId = call.id ?? `call_${Date.now()}`;
          const name = call.name ?? 'unknown';
          const args = (call.arguments && typeof call.arguments === 'object'
            ? call.arguments
            : {}) as Record<string, unknown>;

          params.callbacks.onToolActivity({
            id: callId,
            name,
            arguments: args,
            status: 'pending-approval',
          });

          const execResult = await this.toolRegistry.execute(name, args);
          const status = execResult.success
            ? 'executed'
            : execResult.error?.includes('declined')
              ? 'denied'
              : 'failed';

          const toolEntry = {
            id: callId,
            name,
            arguments: args,
            result: execResult,
            status: status as 'executed' | 'denied' | 'failed',
          };
          recordedTools.push(toolEntry);
          params.callbacks.onToolActivity(toolEntry);

          conversationSteps.push({
            type: 'function_result',
            name,
            call_id: callId,
            result: JSON.stringify(execResult),
          });
        }
      }

      return {
        text: finalText.trim() || 'Done.',
        modelId,
        interactionId: lastInteractionId,
        toolCalls: recordedTools,
      };
    } catch (err) {
      if (abortController.signal.aborted) {
        return {
          text: '(Generation stopped by user.)',
          modelId,
          interactionId: null,
          toolCalls: [],
        };
      }
      const classified = this.classifyApiError(err);
      this.logger?.error('ai', `Chat turn failed: ${classified.message}`);
      throw classified;
    } finally {
      this.activeAbortControllers.delete(params.conversationId);
    }
  }

  async analyzeScreenshot(params: {
    imageBase64: string;
    mimeType: 'image/jpeg' | 'image/png';
    question: string;
    systemInstruction: string;
  }): Promise<{ answer: string; modelId: string }> {
    const settingsSnapshot = this.settingsRepo.getSnapshot();
    if (!settingsSnapshot.privacy.screenVisionEnabled) {
      throw new Error('Screen Vision is disabled in Privacy Settings.');
    }
    const modelId = settingsSnapshot.ai.activeTextModelId;
    const { apiKey } = this.checkPolicyAndKey(modelId);

    try {
      this.dailyRequestCount++;
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.interactions.create({
        model: modelId,
        system_instruction: `${params.systemInstruction}\n\nSCREEN VISION RULE: Give clear, accurate, step-by-step visual guidance based ONLY on what is visibly shown in the screenshot. Never claim you clicked or modified anything on screen.`,
        input: [
          { type: 'text', text: params.question },
          { type: 'image', data: params.imageBase64, mime_type: params.mimeType },
        ],
        store: false,
      });
      return {
        answer: response.output_text?.trim() || 'I inspected the screen, but received an empty response.',
        modelId,
      };
    } catch (err) {
      const classified = this.classifyApiError(err);
      this.logger?.error('vision', `Screenshot analysis failed: ${classified.message}`);
      throw classified;
    }
  }

  async createLiveEphemeralToken(): Promise<{
    tokenName: string;
    expireTime: string;
    newSessionExpireTime: string;
    modelId: string;
    ephemeralSupported: boolean;
  }> {
    const settingsSnapshot = this.settingsRepo.getSnapshot();
    if (!settingsSnapshot.privacy.microphoneConsent) {
      throw new Error('Microphone consent has not been granted. Enable microphone permission in Voice Studio or Settings.');
    }
    const modelId = settingsSnapshot.ai.activeLiveModelId;
    const { apiKey } = this.checkPolicyAndKey(modelId);

    try {
      this.dailyRequestCount++;
      const client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
      const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

      const token = await client.authTokens.create({
        config: {
          uses: 3, // Allows initial connect + seamless session resumption within 30 min window
          expireTime,
          newSessionExpireTime,
        },
      });

      if (!token.name) {
        throw new Error('Auth token endpoint returned an empty token.');
      }

      this.logger?.info('live', `Provisioned short-lived ephemeral Live token (expires ${expireTime}).`);
      return {
        tokenName: token.name,
        expireTime,
        newSessionExpireTime,
        modelId,
        ephemeralSupported: true,
      };
    } catch (err) {
      const classified = this.classifyApiError(err);
      this.logger?.error('live', `Ephemeral token creation failed: ${classified.message}`);
      throw classified;
    }
  }

  async synthesizeCloudTts(params: {
    text: string;
    voiceName: string;
    style?: string;
  }): Promise<{ audioBase64: string; mimeType: string; modelId: string }> {
    const settingsSnapshot = this.settingsRepo.getSnapshot();
    const modelId = settingsSnapshot.ai.activeTtsModelId || 'gemini-3.8-flash-lite-tts';
    const { apiKey } = this.checkPolicyAndKey(modelId);

    try {
      this.dailyRequestCount++;
      const client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
      const interaction = await client.interactions.create({
        model: modelId,
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: params.text,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: params.style ?? 'warm, soft, affectionate, natural conversational delivery',
                  },
                ],
              },
            ],
          },
        ],
        response_format: {
          type: 'audio',
          mime_type: 'audio/wav',
          sample_rate: 24000,
        },
        generation_config: {
          speech_config: [{ voice: params.voiceName || settingsSnapshot.voice.selectedVoice }],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error('TTS model returned no audio bytes.');
      }
      return {
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        modelId,
      };
    } catch (err) {
      const classified = this.classifyApiError(err);
      this.logger?.error('tts', `Cloud TTS failed: ${classified.message}`);
      throw classified;
    }
  }

  getVerifiedModels() {
    return VERIFIED_MODEL_REGISTRY;
  }
}
