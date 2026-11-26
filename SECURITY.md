# AURA Security Architecture

## 1. Electron Process Isolation & BrowserWindow Hardening

All BrowserWindows (Main Dashboard and Floating Mascot) enforce:
- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true`
- `webSecurity: true`
- `allowRunningInsecureContent: false`
- `experimentalFeatures: false`

Preload (`src/preload/index.ts` compiled to CJS `dist-electron/preload/index.cjs`) exposes ONLY a narrow `window.aura` API via `contextBridge.exposeInMainWorld`. Raw `ipcRenderer`, `fs`, `child_process`, `os`, and `process` are never exposed to the Renderer.

Every IPC handler in `src/main/ipc/register-handlers.ts` calls `assertTrustedIpcSender(event, securityCtx)` to verify the sender frame URL matches either the active Vite dev origin or the compiled `dist/` `file://` path. Unsafe navigations (`will-navigate`) and arbitrary child windows (`setWindowOpenHandler`) are blocked, and a strict Content Security Policy restricts `connect-src` to `'self'`, `https://generativelanguage.googleapis.com`, and `wss://generativelanguage.googleapis.com`.

## 2. API Key & Ephemeral Token Protection

- Permanent Google AI Studio API keys are stored encrypted using `electron.safeStorage.encryptString` (`credentials.enc.json` inside `userData`).
- If OS credential encryption (`safeStorage.isEncryptionAvailable()`) is unavailable, AURA **refuses to save the key** rather than falling back to plaintext storage.
- For Gemini Live API WebSocket connections in the Renderer, Main Process provisions short-lived **ephemeral tokens** (`v1beta authTokens.create`, default 30-minute expiry / 2-minute session-start window). The permanent provider key is never passed to the Renderer or included in the Vite bundle.
- Diagnostic logs pass through `redactSensitiveText` (`src/shared/utilities/redact.ts`) to strip `AIza...` keys, bearer tokens, and `access_token=` / `key=` parameters.

## 3. Financial Guardrails (Free-Only Mode)

- `freeOnlyMode` defaults to `true` and enforces `VERIFIED_MODEL_REGISTRY` checks (`isModelFreeTierAllowed`) before every cloud request.
- Paid-only models (`gemini-4-carbon`, `gemini-4-argon`) and paid-per-query Google Search grounding are blocked.
- A local daily safety cap (`dailyBudgetSafetyCapRequests`) and `429 RESOURCE_EXHAUSTED` handler halt requests rather than switching providers or billing.

## 4. Audio & Screen Vision Privacy

- Microphone capture only runs during active Push-to-Talk or Live Conversation sessions and requires explicit `microphoneConsent` (checked by `session.setPermissionRequestHandler`). Tracks and `AudioContext` are closed immediately on mute/disconnect.
- **Screen Vision** is disabled by default (`screenVisionEnabled: false`). No background screen recording occurs; every screenshot capture displays a local preview with a **Cancel** option and requires explicit **Confirm & Send** consent.

## 5. Tool Allowlist & PC Automation

- The AI cannot run arbitrary shell, PowerShell, or filesystem commands.
- `DesktopToolRegistry` validates every tool name against an explicit Zod-validated allowlist (`open_app`, `open_website`, `clipboard_write`, `clipboard_read`, `media_control`, `get_system_stats`, `get_current_time`, `get_battery_status`, `save_memory`, `search_memories`, `get_project_context`, `create_task`).
- `open_website` enforces `validateExternalUrl`, allowing only `http:` and `https:` and blocking `javascript:`, `file:`, `data:`, and `vbscript:`.
- `clipboard_read` requires interactive user approval (`requiresApproval: true`) when triggered by the AI.
- Memory storage rejects potential passwords, API keys, and payment card formats (`containsSensitiveSecretContent`).

## 6. Mobile Remote Security

- Disabled by default (`remote.enabled: false`).
- Operates on local Wi-Fi / LAN only (`0.0.0.0` local HTTP + WebSocket); no paid relay or unauthenticated open port is exposed.
- Requires an 8-character single-use random pairing code (`POST /api/pair`), issues short-lived random session tokens stored as SHA-256 hashes (`devices.json`), rate-limits pairing and WebSocket messages, validates payloads with Zod, and supports instant device revocation.
