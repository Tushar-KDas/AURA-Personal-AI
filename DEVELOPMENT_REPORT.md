# AURA Personal AI — Development & Verification Report

**Project Location:** `D:\AURA-Personal-AI`  
**Version:** `1.0.0`  
**Target Platform:** Windows 11 x64 (verified on Windows 11 Pro `10.0.26300`, 16 GB RAM host, Node `v24.22.1`, Electron `45.5.0`)  
**Budget Policy:** Zero-Cost / Free-Only Mode (`$0/month` target enforced by default)

---

## 1. Executive Summary

AURA Personal AI was designed, implemented, audited, tested, and packaged as a native Windows 11 x64 desktop AI companion and desktop agent combining:
- **Bilingual Girlfriend-Style Companion (Bengali + English)** with 6 selectable personas, configurable warmth/playfulness/humor/formality sliders, language preference controls, and a system prompt engine anchored on project, task, and approved memory context.
- **Real-Time Voice Architecture (`gemini-3.8-live`)** via short-lived `v1beta` ephemeral tokens provisioned by Electron Main Process, AudioWorklet 16 kHz Int16 mono PCM capture (`assets/pcm-capture-worklet.js`), 24 kHz mono PCM streaming playback (`src/renderer/voice/live-voice-engine.ts`), instant barge-in interruption, Push-to-Talk (`Alt+Space`), Voice Lab auditions (`Aoede` default + 8 prebuilt voices), and Free Tier `gemini-3.8-flash-lite-tts` cloud fallback.
- **Floating Desktop Robot Mascot & Tray Integration** in an independent `126x142` frameless transparent `AlwaysOnTop` `BrowserWindow` with pointer-capture dragging, multi-monitor work-area clamping, debounced position persistence, single-click voice activation, double-click dashboard open, and right-click context menu.
- **Secure Windows Desktop Agent & Productivity Suite** using Zod-validated allowlisted local tools (`open_app`, `open_website`, `clipboard_write`, `clipboard_read` with user consent, `media_control`, `get_system_stats`, `get_current_time`, `get_battery_status`, `save_memory`, `search_memories`, `get_project_context`, `create_task`), SQLite WASM (`sql.js` — zero native C++ `node-gyp` build dependencies), atomic JSON repositories, genuine public RSS/Atom Daily Briefing, explicit-consent Screen Vision, and LAN-only Mobile Remote with QR pairing.

---

## 2. Official Gemini Model Discovery & Free-Only Enforcement

Model identifiers and pricing/Free Tier eligibility were verified directly against official Google Gemini API documentation on **`2026-11-26`** in [src/shared/constants/models.ts](file:///D:/AURA-Personal-AI/src/shared/constants/models.ts):

| Model ID | Role | Free Tier | Default Status |
| :--- | :--- | :--- | :--- |
| `gemini-3.5-flash-lite` | Text Chat & Multimodal Screen Vision | Eligible | Active default text model |
| `gemini-4-hydrogen` | Reasoning Text Chat | Eligible | Selectable in Free-Only Mode |
| `gemini-3.8-live` | Primary Real-Time Voice (`AUDIO`, captions) | Eligible | Active default Live model |
| `gemini-3.8-live-extended-thinking` | Live Voice with Thinking & `NON_BLOCKING` tools | Eligible | Selectable in Settings |
| `gemini-3.8-flash-lite-tts` | Cloud TTS / Voice Lab fallback | Eligible | Active default TTS model |
| `gemini-3.8-flash-tts` | High-fidelity Cloud TTS | Eligible | Selectable Free Tier TTS |
| `gemini-3.5-transcribe-live` | Live Speech Transcription | Eligible | Verified STT reference |
| `gemini-3.1-flash-live-preview` | Legacy preview candidate | Eligible (Legacy) | Superseded by `gemini-3.8-live` |
| `gemini-4-carbon`, `gemini-4-argon`, `gemini-4-neon`, `gemini-omni-1.2-flash`, `genie-4` | Paid-only / specialized models | Paid-Only | **Hard-blocked in Free-Only Mode** |

Additional financial safeguards implemented in [src/services/ai/gemini-service.ts](file:///D:/AURA-Personal-AI/src/services/ai/gemini-service.ts):
- Paid Google Search grounding is omitted/not enabled.
- Daily request safety cap (`dailyBudgetSafetyCapRequests`) and `429 RESOURCE_EXHAUSTED` classification stop cloud requests cleanly without upgrading or switching to paid tiers.
- Offline local Memory, Projects, Tasks, and Windows PC Tools remain fully usable without an API key or network connection.

---

## 3. Architecture & Implemented Files

- **Shared & Validation:** `src/shared/types/index.ts`, `src/shared/schemas/index.ts`, `src/shared/constants/models.ts`, `src/shared/constants/defaults.ts`, `src/shared/constants/ipc-channels.ts`, `src/shared/utilities/{redact,url-safety,speech-text}.ts`.
- **Storage & Security:**
  - `src/services/storage/atomic-json.ts` (temp-write + atomic rename)
  - `src/services/storage/secret-store.ts` (`electron.safeStorage` encryption; refuses plaintext fallback)
  - `src/services/storage/sqlite-store.ts` (`sql.js` SQLite WASM locating `sql-wasm.wasm` across dev and `app.asar.unpacked`)
  - `src/services/storage/logger.ts` (rotating redacted logs stripping API keys/tokens)
  - `src/services/storage/settings-repo.ts`
- **Services & Tools:**
  - `src/services/ai/gemini-service.ts` (Interactions API streaming + tool loop, Screen Vision, `v1beta authTokens.create`, `gemini-3.8-flash-lite-tts`)
  - `src/services/personality/system-prompts/personality-engine.ts`
  - `src/services/memory/{conversations-repo,memory-repo}.ts`
  - `src/services/projects/projects-repo.ts`, `src/services/tasks/tasks-repo.ts`
  - `src/services/briefing/briefing-service.ts` (RSS/Atom parser using `fast-xml-parser`)
  - `src/services/vision/screen-vision.ts`, `src/services/voice/windows-tts.ts`
  - `src/services/remote/{devices-repo,remote-server}.ts` (LAN HTTP + authenticated `ws` + SHA-256 token hashing + pairing code expiry & rate limits)
  - `src/tools/desktop-tool-registry.ts` (Zod-validated allowlist + path allowlist app launcher)
- **Electron Main & Preload:**
  - `src/main/index.ts` (single-instance lock, Chromium `net.fetch` routing so Main-process Gemini SDK calls honor Windows system root CAs without `NODE_OPTIONS`, window/tray/shortcut bootstrap)
  - `src/main/security/guards.ts`, `src/main/windows/window-manager.ts`, `src/main/tray/tray-manager.ts`, `src/main/shortcuts/shortcut-manager.ts`, `src/main/ipc/register-handlers.ts`, `src/preload/index.ts` (compiled to `dist-electron/preload/index.cjs`).
- **React + Vite Renderer:**
  - `src/renderer/styles/{tokens,global}.css`, `src/renderer/hooks/useAuraContext.tsx`, `src/renderer/layouts/AppShell.tsx`
  - `src/renderer/mascot/{MascotApp,RobotMascotSvg,mascot-main}.tsx`
  - `src/renderer/voice/live-voice-engine.ts` & `assets/pcm-capture-worklet.js`
  - All 14 UI views in `src/renderer/pages/`: `OnboardingPage`, `OverviewPage`, `CompanionPage`, `VoiceStudioPage`, `VoiceLabPage`, `MemoryPage`, `ProjectsPage`, `TasksPage`, `PcToolsPage`, `ScreenVisionPage`, `BriefingPage`, `MobileRemotePage`, `SettingsPage`, `DiagnosticsPage`.

---

## 4. Verification Results (Directly Observed After Final App Code Edit)

1. **Typecheck & Production Build (`npm run typecheck && npm run build`)**:
   - Exited with code `0`; built `dist/` (`main`, `mascot`, CSS, public assets), `dist-electron/main/`, and `dist-electron/preload/index.cjs`.
2. **Unit, Integration & Security Suites (`npm test` / Vitest `v5.1.2`)**:
   - **4 passed test files, 19 passed tests** (0 failed, 0 skipped):
     - `tests/unit/models-and-policy.test.ts` (8 tests): Free-Only policy allow/block enforcement, URL scheme sanitization, API key redaction, Bengali/English speech chunking.
     - `tests/security/electron-security.test.ts` (4 tests): Tool allowlist enforcement, secret pattern blocking in Memory & `open_website`, explicit approval gate for `clipboard_read`, encrypted `safeStorage` mock without plaintext fallback.
     - `tests/unit/storage-and-repos.test.ts` (4 tests): Settings persistence & atomic JSON writes, Memory/Projects/Tasks CRUD, SQLite WASM (`sql.js`) conversation history persistence across DB close/reopen.
     - `tests/integration/briefing-and-remote.test.ts` (3 tests): RSS/Atom XML feed parsing & save/dismiss state, Mobile Remote single-use pairing code + device token authorization + revocation over HTTP/WebSocket.
3. **End-to-End Electron + Playwright Test (`node tests/integration/electron-app.e2e.mjs`)**:
   - Exited cleanly (`ALL ELECTRON E2E CHECKS PASSED!`) running without `NODE_OPTIONS`:
     - Verified Renderer isolation (`window.require === undefined`, `window.process === undefined`, raw `ipcRenderer` absent, narrow `window.aura` bridge active).
     - Verified both Main Dashboard and Floating Mascot windows open; verified `mascot.setPosition` display clamping and persistence across restart.
     - Completed Onboarding, navigated all primary pages (`Overview`, `Companion`, `Voice Lab`, `Memory`, `My Projects`, `PC Tools`, `Screen Vision`, `Daily Briefing`, `Mobile Remote`, `Voice Studio`, `Settings`, `About & Diagnostics`).
     - Executed local Windows tools (`get_system_stats`, `clipboard_write`, `clipboard_read` + restoration) and confirmed Persistence across app relaunch (`Run 2` verified saved Memory, Project, and Mascot coordinates).
4. **Windows x64 NSIS Installer & Packaged Binary Verification (`npm run package:win`)**:
   - Produced installer `D:\AURA-Personal-AI\release\AURA-Setup-x64.exe` (`130,970,041` bytes) and unpacked binary `D:\AURA-Personal-AI\release\win-unpacked\AURA Personal AI.exe` (`250,434,048` bytes).
   - Verified silent NSIS install (`/S /D=...`, exit code `0`), presence of `resources\app.asar` and `resources\app.asar.unpacked\node_modules\sql.js\dist\sql-wasm.wasm`, Playwright launch of the **installed** `.exe` (`1.0.0 win32 x64`, `safeStorage` `encryption=true`, `freeOnlyMode=true`, `get_system_stats` succeeded, all `app.asar` images loaded cleanly, Mascot window opened), and clean silent uninstall (`/S`, exit code `0`).
5. **Electron Main HTTPS TLS Check**:
   - Verified inside Electron `45.5.0` Main Process that routing `globalThis.fetch` via Chromium `electron.net.fetch` connects cleanly over TLS to `https://generativelanguage.googleapis.com/v1/interactions` without `NODE_OPTIONS` (whereas bare Node `undici` on this host threw `UNABLE_TO_VERIFY_LEAF_SIGNATURE`).

6. **Mobile Companion App & Desktop Wi-Fi Sync Upgrade (`D:\AURA-Personal-Mobile`)**:
   - Extended `MobileRemoteServer` (`src/services/remote/remote-server.ts` & `src/main/index.ts`) with Bearer-authenticated Wi-Fi Sync endpoints (`/api/info`, `/api/sync`, `/api/chat`, `/api/sync/tasks`, `/api/sync/memories`, `/api/remote/action`), verified by updated integration tests in `tests/integration/briefing-and-remote.test.ts` and rebuilt into `release/AURA-Setup-x64.exe`.
   - Built standalone Flutter Android application at [D:\AURA-Personal-Mobile](file:///D:/AURA-Personal-Mobile) (`Flutter 3.50.0`, `Android SDK`, `flutter_secure_storage`, `sqflite`, `record`, `audioplayers`, `mobile_scanner`, `xml`, native Kotlin `AudioTrack` PCM player in `MainActivity.kt`).
   - Observed checks on Mobile: `flutter analyze` (`0` issues), `flutter test` (`8` tests passed), `flutter build apk --release` succeeded producing `D:\AURA-Personal-Mobile\release\AURA-Personal-AI.apk` (`72,952,937` bytes).

---

## 5. Known Limitations & Items Requiring User Verification

1. **Unsigned Installer**: No commercial Windows code-signing certificate is configured (`signing is skipped` in `electron-builder`), so Windows SmartScreen may show an "Unknown publisher" prompt until signed by the publisher or explicitly trusted locally.
2. **Offline Windows Speech Voices**: Host Windows 11 currently has only `Microsoft David Desktop` (`en-US`) and `Microsoft Zira Desktop` (`en-US`) installed under `System.Speech`. No offline Bengali Windows voice is available, so offline TTS handles English only; Bengali natural voice requires Google AI Studio Free Tier (`gemini-3.8-live` or `gemini-3.8-flash-lite-tts`).
3. **Live API Key & Hardware Audio Check Required by User**: Because no user Google AI Studio API key is bundled or hardcoded in this workspace, live end-to-end cloud inference, microphone capture, speaker output, barge-in latency, and Bengali/English vocal naturalness must be verified once by entering a key using [tests/manual/VOICE_AND_HARDWARE_CHECKLIST.md](file:///D:/AURA-Personal-AI/tests/manual/VOICE_AND_HARDWARE_CHECKLIST.md).
4. **Free Tier Data & Quota Terms**: Google Free Tier content handling differs from Paid Tier (submitted inputs may be used to improve provider products), and rate/daily quotas apply. Always avoid submitting passwords, banking details, identity documents, or confidential files to cloud endpoints.
