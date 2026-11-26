# AURA Personal AI

**Your Personal AI Girlfriend Companion & Windows Desktop Agent**

AURA is a zero-cost, bilingual (**Bengali + English**) Windows 11 x64 desktop AI companion built with **Electron**, **React**, **TypeScript**, **Vite**, and the **Official Google GenAI SDK (`@google/genai`)**.

## Key Features

- **Girlfriend Companion Personality Engine**: Warm, affectionate, attentive, playful, and supportive companion (with 5 additional optional personas: Best Friend, Productivity Mentor, Creative Partner, Coding Assistant, Professional Assistant) and configurable sliders.
- **Natural Real-Time Voice (Gemini Live API)**: Native audio-to-audio streaming over WebSockets (`gemini-3.8-live`) at 16kHz PCM input / 24kHz PCM output, supporting Bengali (`bn`), English (`en`), mixed Bengali-English, Voice Lab auditions, Push-to-Talk (`Alt+Space`), Hands-Free Live Conversation, and instant Barge-In interruption.
- **Free-Only Financial Policy ($0/month Target)**: Enforces Free-Tier eligible models only (`gemini-3.8-live`, `gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `gemini-3.8-flash-lite-tts`), blocks Paid-Tier-only models (`gemini-4-carbon`, `gemini-4-argon`, `gemini-4-neon`), avoids paid Search grounding, and keeps local features available offline.
- **Floating Desktop Robot Mascot & System Tray**: Transparent always-on-top glossy white-and-orange robot head (`126x142`), multi-monitor bounds clamping, position persistence, real assistant state animations, and right-click/tray controls.
- **Windows PC Controls (Strict Allowlist)**: Launch approved/configured desktop apps (Notepad, Calculator, Chrome, Edge, File Explorer, VS Code, Photoshop, Illustrator), open validated HTTP/HTTPS links, clipboard copy/read (with user consent), media controls, CPU/RAM/Battery stats.
- **Structured Memory Center & My Projects**: Editable categories, secret-pattern blocking, approval workflow, export/import, SQLite WASM conversation history (`sql.js`), and project/task progress retrieval.
- **On-Demand Screen Vision**: Disabled by default; shows local preview and requires explicit Send confirmation before uploading a screenshot.
- **Daily Briefing**: Genuine public RSS/Atom feeds with save/dismiss controls and no fabricated news.
- **Mobile Remote**: Disabled by default; local Wi-Fi HTTP + authenticated WebSocket server with QR pairing, single-use codes, rate limits, and instant device revocation.

## Prerequisites

- **OS**: Windows 11 64-bit (16 GB RAM recommended)
- **Node.js**: 22+ or 24+
- **Google AI Studio API Key**: Free Tier key from [Google AI Studio](https://aistudio.google.com/app/apikey)

## Development Setup & Running

```powershell
cd D:\AURA-Personal-AI
npm install
npm run dev
```

To build and run the compiled desktop application locally:

```powershell
npm run typecheck
npm run build
npm start
```

## Google AI Studio & API Key Setup

1. Launch AURA. On first run, the **Welcome / Onboarding** screen opens automatically (or open **Settings -> AI Provider** at any time).
2. Paste your Google AI Studio API key (`AIza...`).
3. AURA checks `electron.safeStorage.isEncryptionAvailable()` and encrypts the key in OS-protected storage inside `%APPDATA%\aura-personal-ai\aura-data\settings\credentials.enc.json` (never in plaintext, never bundled into Vite, never logged).
4. Review and accept the **Free Tier Privacy Notice** before sending cloud prompts, voice audio, or screenshots.

## Voice Setup

See [VOICE_SETUP.md](VOICE_SETUP.md) for verified model IDs, PCM audio settings, Bengali/English voice auditions, Push-to-Talk (`Alt+Space`), and fallback behavior.

## Testing

```powershell
npm test
node tests/integration/electron-app.e2e.mjs
```

## Windows Packaging

Build the Windows x64 NSIS installer:

```powershell
npm run package:win
```

Output installer path: `release/AURA-Setup-x64.exe`

> **SmartScreen Notice**: The generated installer is **unsigned** (no commercial code-signing certificate). Windows SmartScreen may display an "Unknown publisher" warning when launching an unsigned build locally.

## Troubleshooting

- **Missing API Key / Quota Exhausted (`429`)**: Cloud AI requests halt immediately without upgrading or billing. Switch to **Offline Mode** or wait for Free Tier rate limits to reset; Memory, Projects, Tasks, and PC Tools continue working offline.
- **Global Shortcut Conflict**: If `Alt+Space` is claimed by another Windows tool (such as PowerToys Run), change it under **Settings -> Shortcuts**; AURA automatically detects registration conflicts.
- **Corporate / Local Root CA TLS Error in Node**: Run `NODE_OPTIONS=--use-system-ca` when invoking Electron CLI tools (`npm install`, `electron-builder`) behind custom root certificates.
