import { GoogleGenAI, Modality, type LiveConnectConfig, type LiveServerMessage } from '@google/genai';
import type { AssistantState, LiveSessionState, VoiceMode } from '../../shared/types/index.js';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToInt16(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export type LiveEngineListener = (
  snapshot: LiveSessionState,
  levels: { inputLevel: number; outputLevel: number },
) => void;

export class GeminiLiveVoiceEngine {
  private session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
  private captureContext: AudioContext | null = null;
  private playbackContext: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private micStream: MediaStream | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextPlaybackTime = 0;
  private reconnectAttempts = 0;
  private intentionalDisconnect = false;
  private pttHoldActive = false;

  private state: LiveSessionState = {
    status: 'disconnected',
    mode: 'push-to-talk',
    modelId: 'gemini-3.8-live',
    voiceName: 'Aoede',
    startedAt: null,
    resumptionHandle: null,
    micActive: false,
    audioPlaying: false,
    inputTranscript: '',
    outputTranscript: '',
    lastError: null,
    ephemeralTokenExpiresAt: null,
  };

  private inputLevel = 0;
  private outputLevel = 0;
  private listeners = new Set<LiveEngineListener>();

  subscribe(listener: LiveEngineListener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state }, { inputLevel: this.inputLevel, outputLevel: this.outputLevel });
    return () => this.listeners.delete(listener);
  }

  getState(): LiveSessionState {
    return { ...this.state };
  }

  private emit(partial?: Partial<LiveSessionState>): void {
    if (partial) {
      this.state = { ...this.state, ...partial };
    }
    // Enforce strict truthfulness on state vs hardware capture/playback
    const reportedStatus: AssistantState =
      this.state.status === 'listening' && !this.state.micActive
        ? 'ready'
        : this.state.status === 'speaking' && !this.state.audioPlaying
          ? 'ready'
          : this.state.status;

    this.state.status = reportedStatus;

    void window.aura.live.reportState({
      status: reportedStatus,
      micActive: this.state.micActive,
      audioPlaying: this.state.audioPlaying,
    });

    for (const listener of this.listeners) {
      listener({ ...this.state }, { inputLevel: this.inputLevel, outputLevel: this.outputLevel });
    }
  }

  setOutputVolume(volume: number): void {
    if (this.gainNode && this.playbackContext) {
      this.gainNode.gain.setValueAtTime(Math.max(0, Math.min(1, volume)), this.playbackContext.currentTime);
    }
  }

  async connect(options: { mode: VoiceMode; voiceName?: string; preferredMicId?: string; outputVolume?: number; autoBargeIn?: boolean }): Promise<void> {
    this.intentionalDisconnect = false;
    this.emit({
      status: 'connecting',
      mode: options.mode,
      lastError: null,
      inputTranscript: '',
      outputTranscript: '',
    });

    try {
      const [tokenInfo, promptInfo] = await Promise.all([
        window.aura.live.createEphemeralToken(),
        window.aura.live.getSystemInstruction(),
      ]);

      const voiceName = options.voiceName || promptInfo.voiceName || 'Aoede';
      const modelId = tokenInfo.modelId || promptInfo.modelId || 'gemini-3.8-live';

      const ai = new GoogleGenAI({
        apiKey: tokenInfo.tokenName,
        httpOptions: { apiVersion: 'v1beta' },
      });

      const isExtendedThinking = modelId === 'gemini-3.8-live-extended-thinking';

      const functionDeclarations = promptInfo.toolDeclarations.map((decl: Record<string, unknown>) =>
        isExtendedThinking ? { ...decl, behavior: 'NON_BLOCKING' } : decl,
      );

      const config: LiveConnectConfig = {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
        systemInstruction: {
          parts: [{ text: promptInfo.systemInstruction }],
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        contextWindowCompression: {
          slidingWindow: {},
        },
        sessionResumption: this.state.resumptionHandle ? { handle: this.state.resumptionHandle } : {},
        tools: [{ functionDeclarations: functionDeclarations as never }],
      };

      if (isExtendedThinking) {
        (config as Record<string, unknown>).thinkingConfig = { thinkingLevel: 'LOW' };
      }

      if (options.mode === 'push-to-talk') {
        config.realtimeInputConfig = {
          automaticActivityDetection: { disabled: true },
        };
      }

      await this.ensurePlaybackContext(options.outputVolume ?? 0.9);

      const session = await ai.live.connect({
        model: modelId,
        config,
        callbacks: {
          onopen: () => {
            this.reconnectAttempts = 0;
            this.emit({
              status: 'ready',
              modelId,
              voiceName,
              startedAt: this.state.startedAt ?? new Date().toISOString(),
              ephemeralTokenExpiresAt: tokenInfo.expireTime,
              lastError: null,
            });
          },
          onmessage: (msg: LiveServerMessage) => {
            void this.handleServerMessage(msg);
          },
          onerror: (err: ErrorEvent) => {
            this.emit({
              status: 'error',
              lastError: err.message || 'Live WebSocket connection error.',
            });
          },
          onclose: (ev: CloseEvent) => {
            if (!this.intentionalDisconnect && this.reconnectAttempts < 3) {
              this.reconnectAttempts++;
              this.emit({
                status: 'reconnecting',
                micActive: false,
                lastError: `Connection interrupted (${ev.reason || ev.code}). Reconnecting...`,
              });
              const backoffMs = 800 * Math.pow(2, this.reconnectAttempts - 1);
              setTimeout(() => {
                if (!this.intentionalDisconnect) {
                  void this.connect(options);
                }
              }, backoffMs);
            } else {
              void this.cleanupHardware();
              this.emit({
                status: 'disconnected',
                micActive: false,
                audioPlaying: false,
              });
            }
          },
        },
      });

      this.session = session;

      if (options.mode === 'live') {
        await this.startMicrophoneCapture(options.preferredMicId, options.autoBargeIn ?? true);
      }
    } catch (err) {
      await this.cleanupHardware();
      const message = err instanceof Error ? err.message : String(err);
      this.emit({
        status: 'error',
        micActive: false,
        audioPlaying: false,
        lastError: message,
      });
      throw err;
    }
  }

  private async ensurePlaybackContext(volume: number): Promise<void> {
    if (!this.playbackContext || this.playbackContext.state === 'closed') {
      this.playbackContext = new AudioContext({ sampleRate: 24000 });
      this.gainNode = this.playbackContext.createGain();
      this.gainNode.gain.value = volume;
      this.gainNode.connect(this.playbackContext.destination);
      this.nextPlaybackTime = this.playbackContext.currentTime;
    }
    if (this.playbackContext.state === 'suspended') {
      await this.playbackContext.resume();
    }
  }

  async startMicrophoneCapture(preferredMicId?: string, autoBargeIn = true): Promise<void> {
    if (this.micStream) return;
    const constraints: MediaStreamConstraints = {
      audio: {
        deviceId: preferredMicId && preferredMicId !== 'default' ? { exact: preferredMicId } : undefined,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    };
    this.micStream = await navigator.mediaDevices.getUserMedia(constraints);
    this.captureContext = new AudioContext();
    await this.captureContext.audioWorklet.addModule('./pcm-capture-worklet.js');

    const source = this.captureContext.createMediaStreamSource(this.micStream);
    const worklet = new AudioWorkletNode(this.captureContext, 'pcm-capture-processor');
    this.workletNode = worklet;

    worklet.port.onmessage = (event: MessageEvent<{ pcmBuffer: ArrayBuffer; rms: number }>) => {
      const { pcmBuffer, rms } = event.data;
      this.inputLevel = rms;

      // Local barge-in safeguard if user speaks firmly over playback
      if (autoBargeIn && this.state.audioPlaying && rms > 0.08) {
        this.interruptPlayback();
      }

      if (this.session && (this.state.mode === 'live' || this.pttHoldActive)) {
        const base64 = arrayBufferToBase64(pcmBuffer);
        this.session.sendRealtimeInput({
          audio: {
            data: base64,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      }
      this.emit();
    };

    source.connect(worklet);
    this.emit({ status: 'listening', micActive: true });
  }

  async stopMicrophoneCapture(): Promise<void> {
    if (this.workletNode) {
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) {
        track.stop();
      }
      this.micStream = null;
    }
    if (this.captureContext && this.captureContext.state !== 'closed') {
      await this.captureContext.close().catch(() => {});
      this.captureContext = null;
    }
    this.inputLevel = 0;
    this.emit({
      micActive: false,
      status: this.state.audioPlaying ? 'speaking' : this.session ? 'ready' : 'disconnected',
    });
  }

  async beginPushToTalk(preferredMicId?: string): Promise<void> {
    if (!this.session) {
      await this.connect({ mode: 'push-to-talk', preferredMicId });
    }
    this.interruptPlayback();
    this.pttHoldActive = true;
    await this.startMicrophoneCapture(preferredMicId, true);
    this.session?.sendRealtimeInput({ activityStart: {} });
    this.emit({ status: 'listening', micActive: true });
  }

  async endPushToTalk(): Promise<void> {
    if (!this.pttHoldActive) return;
    this.pttHoldActive = false;
    this.session?.sendRealtimeInput({ activityEnd: {} });
    await this.stopMicrophoneCapture();
    if (this.session) {
      this.emit({ status: 'thinking' });
    }
  }

  sendTextTurn(text: string): void {
    if (!this.session || !text.trim()) return;
    this.interruptPlayback();
    this.session.sendClientContent({
      turns: [{ role: 'user', parts: [{ text }] }],
      turnComplete: true,
    });
    this.emit({ status: 'thinking', inputTranscript: text });
  }

  interruptPlayback(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore stopped sources
      }
    }
    this.activeSources.clear();
    this.outputLevel = 0;
    if (this.playbackContext) {
      this.nextPlaybackTime = this.playbackContext.currentTime;
    }
    if (this.state.audioPlaying) {
      this.emit({
        status: this.state.micActive ? 'listening' : 'interrupted',
        audioPlaying: false,
      });
    }
  }

  private schedulePcm24kAudio(base64Pcm: string): void {
    if (!this.playbackContext || !this.gainNode) return;
    const int16 = base64ToInt16(base64Pcm);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    let sq = 0;
    for (let i = 0; i < int16.length; i++) {
      const f = int16[i] / 32768;
      float32[i] = f;
      sq += f * f;
    }
    this.outputLevel = Math.sqrt(sq / int16.length);

    const buffer = this.playbackContext.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);

    const src = this.playbackContext.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gainNode);

    const now = this.playbackContext.currentTime;
    if (this.nextPlaybackTime < now) {
      this.nextPlaybackTime = now + 0.015;
    }
    src.start(this.nextPlaybackTime);
    this.nextPlaybackTime += buffer.duration;

    this.activeSources.add(src);
    this.emit({ status: 'speaking', audioPlaying: true });

    src.onended = () => {
      this.activeSources.delete(src);
      if (this.activeSources.size === 0) {
        this.outputLevel = 0;
        this.emit({
          audioPlaying: false,
          status: this.state.micActive ? 'listening' : this.session ? 'ready' : 'disconnected',
        });
      }
    };
  }

  private async handleServerMessage(msg: LiveServerMessage): Promise<void> {
    if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate.newHandle) {
      this.emit({ resumptionHandle: msg.sessionResumptionUpdate.newHandle });
    }

    if (msg.goAway) {
      this.emit({
        status: 'reconnecting',
        lastError: `Server session rotating (${msg.goAway.timeLeft ?? 'soon'}). Resuming seamlessly...`,
      });
    }

    const content = msg.serverContent;
    if (content) {
      if (content.interrupted) {
        this.interruptPlayback();
      }
      if (content.inputTranscription?.text) {
        this.emit({ inputTranscript: content.inputTranscription.text });
      }
      if (content.outputTranscription?.text) {
        this.emit({
          outputTranscript: `${this.state.outputTranscript}${content.outputTranscription.text}`,
        });
      }
      if (content.modelTurn?.parts) {
        for (const part of content.modelTurn.parts) {
          if (part.inlineData?.data) {
            this.schedulePcm24kAudio(part.inlineData.data);
          }
        }
      }
      if (content.turnComplete && !this.state.audioPlaying) {
        this.emit({
          status: this.state.micActive ? 'listening' : 'ready',
        });
      }
    }

    if (msg.toolCall?.functionCalls && this.session) {
      const functionResponses = [];
      for (const call of msg.toolCall.functionCalls) {
        const res = await window.aura.live.executeTool(
          call.name ?? 'unknown',
          (call.args ?? {}) as Record<string, unknown>,
        );
        functionResponses.push({
          id: call.id,
          name: call.name,
          response: res as unknown as Record<string, unknown>,
        });
      }
      this.session.sendToolResponse({ functionResponses });
    }
  }

  private async cleanupHardware(): Promise<void> {
    this.interruptPlayback();
    await this.stopMicrophoneCapture();
    if (this.playbackContext && this.playbackContext.state !== 'closed') {
      await this.playbackContext.close().catch(() => {});
      this.playbackContext = null;
      this.gainNode = null;
    }
  }

  async disconnect(): Promise<void> {
    this.intentionalDisconnect = true;
    this.pttHoldActive = false;
    try {
      this.session?.close();
    } catch {
      // ignore
    }
    this.session = null;
    await this.cleanupHardware();
    this.emit({
      status: 'disconnected',
      micActive: false,
      audioPlaying: false,
      startedAt: null,
    });
  }
}

export const liveVoiceEngine = new GeminiLiveVoiceEngine();
