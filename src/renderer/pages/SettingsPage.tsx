import React, { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, Trash2 } from 'lucide-react';
import { VERIFIED_MODEL_REGISTRY, OFFICIAL_PREBUILT_VOICES } from '../../shared/constants/models.js';
import type { GreetingStyle, LanguagePreference, PersonaId, ResponseLength } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';

type SettingsTab =
  | 'general'
  | 'appearance'
  | 'ai'
  | 'voice'
  | 'personality'
  | 'privacy'
  | 'shortcuts'
  | 'storage'
  | 'remote'
  | 'about';

export const SettingsPage: React.FC = () => {
  const { settings, updateSettings, keyStatus, refreshKeyStatus, setActivePage, pushToast } = useAura();
  const [tab, setTab] = useState<SettingsTab>('ai');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [shortcutDraft, setShortcutDraft] = useState(settings?.voice.pushToTalkShortcut ?? 'Alt+Space');
  const [testing, setTesting] = useState(false);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);

  useEffect(() => {
    setShortcutDraft(settings?.voice.pushToTalkShortcut ?? 'Alt+Space');
  }, [settings?.voice.pushToTalkShortcut]);

  useEffect(() => {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((devs) => setMics(devs.filter((d) => d.kind === 'audioinput')))
      .catch(() => {});
  }, []);

  if (!settings) return null;

  const textModels = VERIFIED_MODEL_REGISTRY.filter(
    (m) => (m.purpose === 'text-chat' || m.purpose === 'reasoning-chat') && (!settings.ai.freeOnlyMode || m.freeTierEligible),
  );
  const liveModels = VERIFIED_MODEL_REGISTRY.filter(
    (m) => (m.purpose === 'live-voice' || m.purpose === 'live-voice-thinking') && (!settings.ai.freeOnlyMode || m.freeTierEligible),
  );

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'general', label: 'A. General' },
    { id: 'appearance', label: 'B. Appearance' },
    { id: 'ai', label: 'C. AI Provider' },
    { id: 'voice', label: 'D. Voice' },
    { id: 'personality', label: 'E. Personality' },
    { id: 'privacy', label: 'F. Privacy' },
    { id: 'shortcuts', label: 'G. Shortcuts' },
    { id: 'storage', label: 'H. Storage' },
    { id: 'remote', label: 'I. Remote' },
    { id: 'about', label: 'J. About' },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '210px 1fr', gap: 16, minHeight: 'calc(100vh - 102px)' }}>
      {/* Tabs Sidebar */}
      <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Settings Center</div>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`aura-nav-btn ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {tab === 'general' && (
          <>
            <h3 style={{ margin: 0 }}>General Preferences</h3>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Your Preferred Name</label>
              <input
                className="aura-input"
                style={{ maxWidth: 320 }}
                value={settings.general.userDisplayName}
                onChange={(e) => void updateSettings({ general: { ...settings.general, userDisplayName: e.target.value } })}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Interface Language</label>
              <select
                className="aura-select"
                style={{ maxWidth: 260 }}
                value={settings.general.uiLanguage}
                onChange={(e) =>
                  void updateSettings({
                    general: { ...settings.general, uiLanguage: e.target.value as LanguagePreference },
                  })
                }
              >
                <option value="auto">Auto (English + বাংলা)</option>
                <option value="en">English</option>
                <option value="bn">Bengali (বাংলা)</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.general.launchOnStartup}
                onChange={(e) =>
                  void updateSettings({ general: { ...settings.general, launchOnStartup: e.target.checked } })
                }
              />
              <span>Launch AURA on Windows startup</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.general.minimizeToTray}
                onChange={(e) =>
                  void updateSettings({ general: { ...settings.general, minimizeToTray: e.target.checked } })
                }
              />
              <span>Minimize to Windows System Tray when closing window</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.general.notificationsEnabled}
                onChange={(e) =>
                  void updateSettings({ general: { ...settings.general, notificationsEnabled: e.target.checked } })
                }
              />
              <span>Enable desktop notifications</span>
            </label>
          </>
        )}

        {tab === 'appearance' && (
          <>
            <h3 style={{ margin: 0 }}>Appearance &amp; Floating Mascot</h3>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Theme</label>
              <select
                className="aura-select"
                style={{ maxWidth: 260 }}
                value={settings.appearance.theme}
                onChange={(e) =>
                  void updateSettings({
                    appearance: { ...settings.appearance, theme: e.target.value as 'dark-espresso' | 'warm-dusk' },
                  })
                }
              >
                <option value="dark-espresso">Dark Espresso (#0D0604)</option>
                <option value="warm-dusk">Warm Dusk</option>
              </select>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.appearance.mascotEnabled}
                onChange={(e) =>
                  void updateSettings({ appearance: { ...settings.appearance, mascotEnabled: e.target.checked } })
                }
              />
              <span>Show Floating Desktop Robot Mascot Window</span>
            </label>
            <div>
              <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Mascot Size</label>
              <select
                className="aura-select"
                style={{ maxWidth: 220 }}
                value={settings.appearance.mascotSize}
                onChange={(e) =>
                  void updateSettings({
                    appearance: { ...settings.appearance, mascotSize: e.target.value as 'compact' | 'normal' | 'large' },
                  })
                }
              >
                <option value="compact">Compact</option>
                <option value="normal">Normal (Default)</option>
                <option value="large">Large</option>
              </select>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.appearance.reducedMotion}
                onChange={(e) =>
                  void updateSettings({ appearance: { ...settings.appearance, reducedMotion: e.target.checked } })
                }
              />
              <span>Reduced motion (accessibility)</span>
            </label>
          </>
        )}

        {tab === 'ai' && (
          <>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <KeyRound size={18} color="#ffb05c" />
              <span>AI Provider &amp; Free-Only Policy</span>
            </h3>

            <div className="aura-card" style={{ background: 'rgba(13,6,4,0.65)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong>Google AI Studio API Key (OS-Encrypted)</strong>
                <span className={`aura-badge ${keyStatus?.configured ? 'success' : ''}`}>
                  {keyStatus?.configured ? `Configured (${keyStatus.maskedHint})` : 'Not Configured'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                <input
                  type="password"
                  className="aura-input"
                  placeholder="Enter new AIza... key"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                />
                <button
                  type="button"
                  className="aura-btn-primary"
                  onClick={async () => {
                    const res = await window.aura.secrets.setApiKey(apiKeyInput);
                    await refreshKeyStatus();
                    if (res.ok) {
                      setApiKeyInput('');
                      pushToast('success', 'API Key Saved', 'Encrypted in Windows safeStorage.');
                    } else {
                      pushToast('error', 'Failed', res.error ?? 'Error');
                    }
                  }}
                >
                  Save Key
                </button>
                <button
                  type="button"
                  className="aura-btn-glass"
                  disabled={testing || !keyStatus?.configured}
                  onClick={async () => {
                    setTesting(true);
                    const res = await window.aura.secrets.testApiKey();
                    await refreshKeyStatus();
                    setTesting(false);
                    pushToast(res.ok ? 'success' : 'error', 'Connection Test', res.message);
                  }}
                >
                  {testing ? 'Testing...' : 'Test Connection'}
                </button>
                {keyStatus?.configured && (
                  <button
                    type="button"
                    className="aura-btn-danger"
                    onClick={async () => {
                      await window.aura.secrets.clearApiKey();
                      await refreshKeyStatus();
                      pushToast('info', 'API Key Removed', 'Encrypted credential deleted.');
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
              {keyStatus?.lastTestMessage && (
                <div style={{ fontSize: 12, color: keyStatus.lastTestSuccess ? '#6ee7b7' : '#fca5a5' }}>
                  Last test: {keyStatus.lastTestMessage}
                </div>
              )}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.ai.freeOnlyMode}
                onChange={(e) => void updateSettings({ ai: { ...settings.ai, freeOnlyMode: e.target.checked } })}
              />
              <span>
                <strong>Enforce FREE-ONLY Mode ($0/month)</strong> — Block paid-tier-only models (Carbon, Argon, Neon)
              </span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.ai.offlineMode}
                onChange={(e) => void updateSettings({ ai: { ...settings.ai, offlineMode: e.target.checked } })}
              />
              <span>Offline Mode (Disable all cloud AI calls; keep local Memory, Projects &amp; PC Tools active)</span>
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Text &amp; Vision Model</label>
                <select
                  className="aura-select"
                  value={settings.ai.activeTextModelId}
                  onChange={(e) =>
                    void updateSettings({ ai: { ...settings.ai, activeTextModelId: e.target.value } })
                  }
                >
                  {textModels.map((m) => (
                    <option key={m.modelId} value={m.modelId}>
                      {m.displayName} ({m.freeTierEligible ? 'Free Tier' : 'Paid'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Real-Time Voice Model</label>
                <select
                  className="aura-select"
                  value={settings.ai.activeLiveModelId}
                  onChange={(e) =>
                    void updateSettings({ ai: { ...settings.ai, activeLiveModelId: e.target.value } })
                  }
                >
                  {liveModels.map((m) => (
                    <option key={m.modelId} value={m.modelId}>
                      {m.displayName} ({m.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </>
        )}

        {tab === 'voice' && (
          <>
            <h3 style={{ margin: 0 }}>Voice &amp; Audio Hardware</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Selected Voice</label>
                <select
                  className="aura-select"
                  value={settings.voice.selectedVoice}
                  onChange={(e) => void updateSettings({ voice: { ...settings.voice, selectedVoice: e.target.value } })}
                >
                  {OFFICIAL_PREBUILT_VOICES.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.characteristic})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Microphone Device</label>
                <select
                  className="aura-select"
                  value={settings.voice.preferredMicId}
                  onChange={(e) =>
                    void updateSettings({ voice: { ...settings.voice, preferredMicId: e.target.value } })
                  }
                >
                  <option value="default">System Default Microphone</option>
                  {mics.map((m) => (
                    <option key={m.deviceId} value={m.deviceId}>
                      {m.label || `Microphone (${m.deviceId.slice(0, 8)})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>
                Output Volume ({Math.round(settings.voice.outputVolume * 100)}%)
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.voice.outputVolume}
                onChange={(e) =>
                  void updateSettings({ voice: { ...settings.voice, outputVolume: Number(e.target.value) } })
                }
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Default Voice Mode</label>
              <select
                className="aura-select"
                style={{ maxWidth: 260 }}
                value={settings.voice.voiceMode}
                onChange={(e) =>
                  void updateSettings({ voice: { ...settings.voice, voiceMode: e.target.value as 'push-to-talk' | 'live' } })
                }
              >
                <option value="push-to-talk">Push-to-Talk</option>
                <option value="live">Hands-Free Live Conversation</option>
              </select>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.voice.autoBargeIn}
                onChange={(e) => void updateSettings({ voice: { ...settings.voice, autoBargeIn: e.target.checked } })}
              />
              <span>Automatic Barge-In (Interrupt AURA immediately when you speak)</span>
            </label>
          </>
        )}

        {tab === 'personality' && (
          <>
            <h3 style={{ margin: 0 }}>Companion Personality Engine</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Active Persona</label>
                <select
                  className="aura-select"
                  value={settings.personality.personaId}
                  onChange={(e) =>
                    void updateSettings({
                      personality: { ...settings.personality, personaId: e.target.value as PersonaId },
                    })
                  }
                >
                  <option value="girlfriend">Girlfriend Companion (Default)</option>
                  <option value="best-friend">Best Friend</option>
                  <option value="productivity-mentor">Productivity Mentor</option>
                  <option value="creative-partner">Creative Partner</option>
                  <option value="coding-assistant">Coding Assistant</option>
                  <option value="professional-assistant">Professional Assistant</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Response Length</label>
                <select
                  className="aura-select"
                  value={settings.personality.responseLength}
                  onChange={(e) =>
                    void updateSettings({
                      personality: { ...settings.personality, responseLength: e.target.value as ResponseLength },
                    })
                  }
                >
                  <option value="concise">Concise</option>
                  <option value="balanced">Balanced</option>
                  <option value="detailed">Detailed</option>
                </select>
              </div>
            </div>

            {(
              [
                ['affectionLevel', 'Affection Level'],
                ['playfulness', 'Playfulness'],
                ['humor', 'Gentle Humor'],
                ['formality', 'Formality'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label style={{ display: 'block', fontSize: 12.5, marginBottom: 4 }}>
                  {label}: {settings.personality[key]} / 5
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={settings.personality[key]}
                  onChange={(e) =>
                    void updateSettings({
                      personality: { ...settings.personality, [key]: Number(e.target.value) },
                    })
                  }
                />
              </div>
            ))}

            <div>
              <label style={{ display: 'block', fontSize: 12.5, marginBottom: 5 }}>Greeting Style</label>
              <select
                className="aura-select"
                style={{ maxWidth: 240 }}
                value={settings.personality.greetingStyle}
                onChange={(e) =>
                  void updateSettings({
                    personality: { ...settings.personality, greetingStyle: e.target.value as GreetingStyle },
                  })
                }
              >
                <option value="warm">Warm</option>
                <option value="playful">Playful</option>
                <option value="gentle">Gentle</option>
                <option value="focused">Focused</option>
              </select>
            </div>
          </>
        )}

        {tab === 'privacy' && (
          <>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={18} color="#ffb05c" />
              <span>Privacy &amp; Consent Controls</span>
            </h3>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.privacy.cloudUploadsConsent}
                onChange={(e) =>
                  void updateSettings({
                    privacy: {
                      ...settings.privacy,
                      cloudUploadsConsent: e.target.checked,
                      cloudConsentTimestamp: e.target.checked ? new Date().toISOString() : null,
                    },
                  })
                }
              />
              <span>Consent to Google Gemini Free Tier cloud requests (data may improve Google products)</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.privacy.microphoneConsent}
                onChange={(e) =>
                  void updateSettings({ privacy: { ...settings.privacy, microphoneConsent: e.target.checked } })
                }
              />
              <span>Allow microphone capture during Voice Studio / Push-to-Talk</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.privacy.screenVisionEnabled}
                onChange={(e) =>
                  void updateSettings({ privacy: { ...settings.privacy, screenVisionEnabled: e.target.checked } })
                }
              />
              <span>Enable on-demand Screen Vision (still requires manual Send preview confirmation)</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <input
                type="checkbox"
                checked={settings.privacy.memoryEnabled}
                onChange={(e) =>
                  void updateSettings({ privacy: { ...settings.privacy, memoryEnabled: e.target.checked } })
                }
              />
              <span>Enable local Memory Center context injection</span>
            </label>
          </>
        )}

        {tab === 'shortcuts' && (
          <>
            <h3 style={{ margin: 0 }}>Global Keyboard Shortcuts</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              Configure AURA&apos;s Windows-wide Push-to-Talk hotkey (e.g. <code>Alt+Space</code>, <code>Ctrl+Shift+Space</code>, <code>Alt+A</code>). Conflict detection runs automatically.
            </p>
            <div style={{ display: 'flex', gap: 10, maxWidth: 380 }}>
              <input
                className="aura-input"
                value={shortcutDraft}
                onChange={(e) => setShortcutDraft(e.target.value)}
              />
              <button
                type="button"
                className="aura-btn-primary"
                onClick={async () => {
                  const res = await updateSettings({
                    voice: { ...settings.voice, pushToTalkShortcut: shortcutDraft.trim() },
                  });
                  if (res.ok) pushToast('success', 'Shortcut Updated', `Global shortcut bound to ${shortcutDraft}`);
                }}
              >
                Apply
              </button>
            </div>
          </>
        )}

        {tab === 'storage' && (
          <>
            <h3 style={{ margin: 0 }}>Local Data &amp; Storage</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              All user repositories live in Electron <code>userData/aura-data</code>, separated from the application install directory.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="aura-btn-primary"
                onClick={async () => {
                  const res = await window.aura.diagnostics.exportBackup();
                  if (res.exported) pushToast('success', 'Backup Saved', res.filePath ?? '');
                }}
              >
                Export Full JSON Backup
              </button>
              <button
                type="button"
                className="aura-btn-glass"
                onClick={() => void window.aura.diagnostics.openUserDataDir()}
              >
                Open Data Folder
              </button>
              <button type="button" className="aura-btn-glass" onClick={() => setActivePage('diagnostics')}>
                View Storage Stats
              </button>
            </div>
          </>
        )}

        {tab === 'remote' && (
          <>
            <h3 style={{ margin: 0 }}>Mobile Remote Policy</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
              Manage pairing, QR codes, and active mobile WebSocket devices from the Mobile Remote screen.
            </p>
            <button type="button" className="aura-btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => setActivePage('mobile-remote')}>
              Open Mobile Remote Controls
            </button>
          </>
        )}

        {tab === 'about' && (
          <>
            <h3 style={{ margin: 0 }}>About AURA Personal AI</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              AURA Personal AI v1.0.0 — Bilingual Bengali &amp; English AI companion and secure Windows 11 desktop agent. Built with Electron, React, TypeScript, and the official Google GenAI SDK.
            </p>
            <button type="button" className="aura-btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => setActivePage('diagnostics')}>
              Open About &amp; Diagnostics
            </button>
          </>
        )}
      </div>
    </div>
  );
};
