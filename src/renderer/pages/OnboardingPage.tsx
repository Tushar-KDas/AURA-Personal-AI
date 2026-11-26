import React, { useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { useAura } from '../hooks/useAuraContext.js';
import { SUGGESTED_INITIAL_INTERESTS } from '../../shared/constants/defaults.js';

export const OnboardingPage: React.FC = () => {
  const { settings, updateSettings, refreshKeyStatus, setActivePage, pushToast } = useAura();
  const [name, setName] = useState(settings?.general.userDisplayName || 'Sweetheart');
  const [apiKey, setApiKey] = useState('');
  const [cloudConsent, setCloudConsent] = useState(false);
  const [micConsent, setMicConsent] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleInterest = (title: string) => {
    setSelectedInterests((prev) => (prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title]));
  };

  const finishSetup = async (offlineFirst = false) => {
    if (!settings) return;
    setSaving(true);
    try {
      if (apiKey.trim()) {
        const res = await window.aura.secrets.setApiKey(apiKey.trim());
        if (!res.ok) {
          pushToast('error', 'API Key Error', res.error ?? 'Could not save key');
          setSaving(false);
          return;
        }
        await refreshKeyStatus();
      }

      for (const title of selectedInterests) {
        const item = SUGGESTED_INITIAL_INTERESTS.find((i) => i.title === title);
        if (item) {
          await window.aura.memory.create({
            category: 'interests',
            title: item.title,
            content: item.content,
            tags: item.tags,
            approved: true,
          });
        }
      }

      await updateSettings({
        general: {
          ...settings.general,
          userDisplayName: name.trim() || 'Sweetheart',
          onboardingCompleted: true,
        },
        ai: {
          ...settings.ai,
          freeOnlyMode: true,
          offlineMode: offlineFirst,
        },
        privacy: {
          ...settings.privacy,
          cloudUploadsConsent: cloudConsent,
          cloudConsentTimestamp: cloudConsent ? new Date().toISOString() : null,
          microphoneConsent: micConsent,
        },
      });
      setActivePage('overview');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 820, margin: '8px auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <img
          src="./companion/aura-avatar.jpg"
          alt="AURA"
          style={{ width: 82, height: 82, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--accent-primary)' }}
        />
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={18} color="#ffb05c" />
            <h1 style={{ margin: 0, fontSize: 24 }}>Welcome to AURA Personal AI</h1>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Your warm bilingual (Bengali + English) AI companion and Windows desktop assistant. Configured strictly in{' '}
            <strong>Free-Only Mode ($0/month target)</strong>.
          </p>
        </div>
      </div>

      <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
            1. What should AURA call you?
          </label>
          <input className="aura-input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
            <KeyRound size={14} color="#ffb05c" />
            <span>2. Google AI Studio API Key (Optional — Encrypted locally via Windows safeStorage)</span>
          </label>
          <input
            type="password"
            className="aura-input"
            placeholder="Paste AIza... key (or skip to explore offline)"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </div>

        <div
          style={{
            padding: 12,
            borderRadius: 12,
            background: 'rgba(255,106,26,0.08)',
            border: '1px solid var(--border-subtle)',
            fontSize: 12.5,
            lineHeight: 1.5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, color: 'var(--accent-amber)', marginBottom: 4 }}>
            <ShieldCheck size={15} />
            <span>3. Free Tier Privacy &amp; Consent Notice</span>
          </div>
          <div style={{ color: 'var(--text-secondary)' }}>
            Google&apos;s Free Tier has different data-handling terms than the Paid Tier: cloud-submitted voice, screenshots, and
            chats may be used to improve Google&apos;s products. Never share passwords, banking data, payment info, identity
            documents, or confidential work files.
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={cloudConsent} onChange={(e) => setCloudConsent(e.target.checked)} />
            <span>I understand and consent to cloud requests under Google Free Tier terms.</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={micConsent} onChange={(e) => setMicConsent(e.target.checked)} />
            <span>Allow microphone capture when I explicitly start Voice Studio or Push-to-Talk.</span>
          </label>
        </div>

        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>
            4. Optional Initial Interests (Only selected items are saved to Memory)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {SUGGESTED_INITIAL_INTERESTS.map((item) => {
              const active = selectedInterests.includes(item.title);
              return (
                <button
                  key={item.title}
                  type="button"
                  className={active ? 'aura-btn-primary' : 'aura-btn-glass'}
                  style={{ padding: '6px 12px', fontSize: 12 }}
                  onClick={() => toggleInterest(item.title)}
                >
                  {active && <CheckCircle2 size={13} />}
                  <span>{item.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
          <button type="button" className="aura-btn-glass" disabled={saving} onClick={() => void finishSetup(true)}>
            Start Offline First
          </button>
          <button type="button" className="aura-btn-primary" disabled={saving} onClick={() => void finishSetup(false)}>
            {saving ? 'Saving...' : 'Enter AURA Dashboard'}
          </button>
        </div>
      </div>
    </div>
  );
};
