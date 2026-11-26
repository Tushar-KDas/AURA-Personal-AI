# AURA Voice Setup & Live API Reference

## Verified Real-Time Voice Models (Free Tier)

Verified against official Google Gemini API documentation on `2026-11-26`:

| Model ID | Role | Free Tier | Notes |
| :--- | :--- | :--- | :--- |
| `gemini-3.8-live` | Primary Real-Time Voice | Free of charge | Low-latency native audio-to-audio (`responseModalities: ['AUDIO']`); omit `thinkingLevel`, omit `proactive_audio: false`, omit `enable_affective_dialog`. |
| `gemini-3.8-live-extended-thinking` | Extended Reasoning Voice | Free of charge | Supports `thinkingConfig: { thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH' }`, requires `behavior: 'NON_BLOCKING'` tools and tracks `interactionStatus`. |
| `gemini-3.8-flash-lite-tts` | Cloud TTS Fallback | Free of charge | Text-to-Speech fallback for chat messages and Voice Lab auditions (`audio/wav` 24kHz, 101 languages including Bangla & English). |
| `gemini-3.8-flash-tts` | High-Fidelity Cloud TTS | Free of charge | Alternative 130-language studio TTS model. |
| `gemini-3.1-flash-live-preview` | Legacy Candidate | Free of charge | Marked legacy/deprecated in favor of `gemini-3.8-live`. |

## Audio Pipeline Specification

- **Input Capture (`assets/pcm-capture-worklet.js`)**: `AudioWorkletNode` downsamples browser microphone audio to **16,000 Hz, 16-bit signed little-endian mono PCM** (`audio/pcm;rate=16000`) in 40ms frames (640 samples) with live RMS volume computation and echo cancellation enabled.
- **Output Playback (`src/renderer/voice/live-voice-engine.ts`)**: Decodes 24,000 Hz 16-bit signed little-endian mono PCM chunks into `Float32Array` `AudioBuffer`s scheduled seamlessly back-to-back on an `AudioContext` `GainNode`.
- **Barge-In / Interruption**: On server `serverContent.interrupted`, manual **Interrupt** click, or local mic speech energy crossing the barge-in threshold (`autoBargeIn`), all active and queued `AudioBufferSourceNode` instances are stopped immediately and the playback clock resets.

## Authentication & Session Limits

- **Ephemeral Tokens**: Main Process provisions short-lived `v1beta` ephemeral tokens (`client.authTokens.create`) valid for 30 minutes (`uses: 3` for reconnect/resumption). Permanent API keys never leave Main Process.
- **Context Compression & Session Resumption**: Enabled via `contextWindowCompression: { slidingWindow: {} }` (extending beyond the 15-minute audio-only / 2-minute audio+video limits) and `sessionResumption` (handling ~10-minute WebSocket connection resets, tokens valid 2 hours).

## Selected & Auditionable Voices

Prebuilt voices available in **Voice Lab** (supporting automatic bilingual Bengali `bn` and English `en` synthesis):
- `Aoede` (Breezy — default recommended warm conversational voice)
- `Sulafat` (Warm)
- `Vindemiatrix` (Gentle)
- `Callirrhoe` (Easy-going)
- `Achernar` (Soft)
- `Leda` (Youthful)
- `Achird` (Friendly)
- `Zephyr` (Bright)
- `Kore` (Firm)

## Voice Modes & Shortcuts

- **Push-to-Talk**: Default global Windows shortcut `Alt+Space` (configurable in **Settings -> Shortcuts**). Uses explicit `activityStart` / `activityEnd` boundaries when connected in Push-to-Talk mode.
- **Hands-Free Live Conversation**: Continuous automatic VAD streaming with instant barge-in and visible microphone indicator. Closing or muting immediately stops `MediaStream` tracks and closes the capture `AudioContext`.

## Fallback & Offline Reality

- **Cloud TTS Fallback**: If Live WebSocket is unavailable, message read-aloud and Voice Lab can use `gemini-3.8-flash-lite-tts` (`Free Tier`).
- **Windows Offline Speech (`System.Speech`)**: Checked live on host Windows 11 (`Microsoft David Desktop` `en-US`, `Microsoft Zira Desktop` `en-US`). **No offline Bengali Windows TTS voice is installed**, so offline Windows fallback is honestly restricted to English text and refuses silently faking Bengali speech.
- **Live Voice Audio Testing**: Automated unit/E2E suites verify audio worklets, PCM encoding, ephemeral token flow, and Voice Studio UI; real microphone/speaker hardware conversation and Bengali/English pronunciation quality require an interactive Google AI Studio key and live mic/speaker check by the user.
