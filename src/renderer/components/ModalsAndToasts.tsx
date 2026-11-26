import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, ShieldAlert, X } from 'lucide-react';
import { useAura } from '../hooks/useAuraContext.js';

export const ModalsAndToasts: React.FC = () => {
  const {
    toasts,
    dismissToast,
    pendingApproval,
    resolveApproval,
    openApiSetupModal,
    setOpenApiSetupModal,
    keyStatus,
    refreshKeyStatus,
    settings,
    updateSettings,
    pushToast,
  } = useAura();

  const [apiKeyInput, setApiKeyInput] = useState('');
  const [consentChecked, setConsentChecked] = useState(Boolean(settings?.privacy.cloudUploadsConsent));
  const [testing, setTesting] = useState(false);

  const handleSaveWizardKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setTesting(true);
    try {
      const saveRes = await window.aura.secrets.setApiKey(apiKeyInput.trim());
      if (!saveRes.ok) {
        pushToast('error', 'Credential Storage Error', saveRes.error ?? 'Failed to encrypt API key.');
        setTesting(false);
        return;
      }
      if (consentChecked) {
        await updateSettings({
          privacy: {
            ...settings!.privacy,
            cloudUploadsConsent: true,
            cloudConsentTimestamp: new Date().toISOString(),
          },
        });
      }
      const testRes = await window.aura.secrets.testApiKey();
      await refreshKeyStatus();
      if (testRes.ok) {
        pushToast('success', 'AURA Connected', testRes.message);
        setApiKeyInput('');
        setOpenApiSetupModal(false);
      } else {
        pushToast('warning', 'Key Saved — Test Failed', testRes.message);
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <>
      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 18,
            right: 20,
            zIndex: 1000,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            maxWidth: 370,
          }}
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className="aura-card"
              style={{
                padding: '11px 14px',
                borderColor:
                  t.kind === 'error'
                    ? 'rgba(248,113,113,0.55)'
                    : t.kind === 'success'
                      ? 'rgba(52,211,153,0.55)'
                      : 'rgba(255,138,54,0.5)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
              }}
            >
              {t.kind === 'success' ? (
                <CheckCircle2 size={18} color="#34d399" style={{ flexShrink: 0, marginTop: 2 }} />
              ) : (
                <AlertTriangle
                  size={18}
                  color={t.kind === 'error' ? '#f87171' : '#ffb05c'}
                  style={{ flexShrink: 0, marginTop: 2 }}
                />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{t.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{t.message}</div>
              </div>
              <button
                type="button"
                className="aura-icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
              >
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Sensitive Tool Approval Modal */}
      {pendingApproval && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6, 3, 2, 0.78)',
            backdropFilter: 'blur(8px)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div className="aura-card aura-card-glow" style={{ maxWidth: 460, width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <ShieldAlert size={22} color="#ffb05c" />
              <h3 style={{ margin: 0, fontSize: 17 }}>Permission Request</h3>
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              AURA requested permission to execute <strong style={{ color: '#fff' }}>{pendingApproval.toolName}</strong>.
            </p>
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: 'rgba(13,6,4,0.75)',
                border: '1px solid var(--border-subtle)',
                fontSize: 12.5,
                marginBottom: 14,
              }}
            >
              <div>{pendingApproval.reason}</div>
              {Object.keys(pendingApproval.args).length > 0 && (
                <pre style={{ margin: '8px 0 0', fontSize: 11.5, color: 'var(--accent-amber)', whiteSpace: 'pre-wrap' }}>
                  {JSON.stringify(pendingApproval.args, null, 2)}
                </pre>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="aura-btn-glass" onClick={() => void resolveApproval(false)}>
                Deny
              </button>
              <button type="button" className="aura-btn-primary" onClick={() => void resolveApproval(true)}>
                Allow Once
              </button>
            </div>
          </div>
        </div>
      )}

      {/* API Setup Wizard Modal */}
      {openApiSetupModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6, 3, 2, 0.8)',
            backdropFilter: 'blur(8px)',
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <form onSubmit={handleSaveWizardKey} className="aura-card aura-card-glow" style={{ maxWidth: 520, width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <KeyRound size={20} color="#ff8a36" />
                <h3 style={{ margin: 0, fontSize: 18 }}>Google AI Studio Setup (Free Tier)</h3>
              </div>
              <button
                type="button"
                className="aura-icon-btn"
                onClick={() => setOpenApiSetupModal(false)}
                aria-label="Close setup wizard"
              >
                <X size={15} />
              </button>
            </div>

            <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              Paste your Google AI Studio API key. AURA stores it encrypted inside Windows OS-protected storage (Electron{' '}
              <code>safeStorage</code>) and keeps <strong>Free-Only Mode</strong> active ($0/month target).
            </p>

            {keyStatus && !keyStatus.encryptionAvailable && (
              <div className="aura-badge danger" style={{ marginBottom: 10 }}>
                OS credential encryption unavailable — plaintext storage is blocked for your safety.
              </div>
            )}

            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
              Google AI Studio API Key
            </label>
            <input
              type="password"
              className="aura-input"
              placeholder="AIza..."
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              autoComplete="off"
              required
            />

            <div
              style={{
                marginTop: 12,
                padding: '10px 12px',
                borderRadius: 12,
                background: 'rgba(255, 106, 26, 0.08)',
                border: '1px solid var(--border-subtle)',
                fontSize: 12,
                color: 'var(--text-secondary)',
                lineHeight: 1.5,
              }}
            >
              <strong style={{ color: 'var(--accent-amber)' }}>Free Tier Privacy Disclosure:</strong> On Google&apos;s Free
              Tier, cloud-submitted prompts, voice audio, and screenshots may be used by Google to improve its products. Do not
              send passwords, banking details, payment cards, identity documents, or confidential work files.
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, color: 'var(--text-primary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                />
                <span>I understand and consent to sending approved queries to Google Gemini Free Tier.</span>
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
              <button type="button" className="aura-btn-glass" onClick={() => setOpenApiSetupModal(false)}>
                Continue Offline
              </button>
              <button type="submit" className="aura-btn-primary" disabled={testing || !apiKeyInput.trim()}>
                {testing ? 'Encrypting & Testing...' : 'Save & Test Connection'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
