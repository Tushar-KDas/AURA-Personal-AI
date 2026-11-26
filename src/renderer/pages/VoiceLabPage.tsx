import React, { useEffect, useState } from 'react';
import { Check, Play, Square, Volume2 } from 'lucide-react';
import { OFFICIAL_PREBUILT_VOICES } from '../../shared/constants/models.js';
import type { LanguagePreference } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';

export const VoiceLabPage: React.FC = () => {
  const { settings, updateSettings, keyStatus, pushToast, setOpenApiSetupModal } = useAura();
  const [auditioning, setAuditioning] = useState<string | null>(null);
  const [windowsVoices, setWindowsVoices] = useState<Array<{ name: string; culture: string; gender: string }>>([]);
  const [activeAudio, setActiveAudio] = useState<HTMLAudioElement | null>(null);

  useEffect(() => {
    void window.aura.live.listWindowsVoices().then(setWindowsVoices);
  }, []);

  const stopPreview = () => {
    if (activeAudio) {
      activeAudio.pause();
      setActiveAudio(null);
    }
    void window.aura.live.stopWindows();
    setAuditioning(null);
  };

  const auditionVoice = async (voiceName: string, lang: 'bn' | 'en') => {
    stopPreview();
    const voiceObj = OFFICIAL_PREBUILT_VOICES.find((v) => v.name === voiceName);
    if (!voiceObj) return;

    if (!keyStatus?.configured || !settings?.privacy.cloudUploadsConsent) {
      setOpenApiSetupModal(true);
      return;
    }

    const text = lang === 'bn' ? voiceObj.sampleBengali : voiceObj.sampleEnglish;
    setAuditioning(`${voiceName}:${lang}`);
    try {
      const res = await window.aura.live.synthesizeTts({
        text,
        voiceName,
        style: 'warm, affectionate, natural conversational delivery',
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audio.volume = settings?.voice.outputVolume ?? 0.9;
      audio.onended = () => setAuditioning(null);
      setActiveAudio(audio);
      await audio.play();
    } catch (err) {
      setAuditioning(null);
      pushToast('error', 'Voice Audition Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const selectVoice = async (voiceName: string) => {
    if (!settings) return;
    await updateSettings({
      voice: { ...settings.voice, selectedVoice: voiceName },
    });
    pushToast('success', 'Voice Saved', `Selected "${voiceName}" as AURA's voice.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Voice Lab &amp; Bilingual Auditions</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Audition verified Gemini 3.8 Live / TTS prebuilt voices in Bengali and English, and save AURA&apos;s active voice.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)' }}>Language Preference</label>
            <select
              className="aura-select"
              style={{ width: 165 }}
              value={settings?.voice.voiceLanguage ?? 'auto'}
              onChange={(e) =>
                settings &&
                void updateSettings({
                  voice: { ...settings.voice, voiceLanguage: e.target.value as LanguagePreference },
                  personality: { ...settings.personality, preferredLanguage: e.target.value as LanguagePreference },
                })
              }
            >
              <option value="auto">Auto (Bangla + English)</option>
              <option value="bn">Bengali Primary (bn)</option>
              <option value="en">English Primary (en)</option>
              <option value="mixed">Mixed Banglish</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Output Volume ({Math.round((settings?.voice.outputVolume ?? 0.9) * 100)}%)
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings?.voice.outputVolume ?? 0.9}
              onChange={(e) =>
                settings && void updateSettings({ voice: { ...settings.voice, outputVolume: Number(e.target.value) } })
              }
            />
          </div>

          {auditioning && (
            <button type="button" className="aura-btn-danger" onClick={stopPreview}>
              <Square size={14} />
              <span>Stop Preview</span>
            </button>
          )}
        </div>
      </div>

      {/* Voice Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 14 }}>
        {OFFICIAL_PREBUILT_VOICES.map((v) => {
          const isSelected = settings?.voice.selectedVoice === v.name;
          return (
            <div key={v.name} className={`aura-card ${isSelected ? 'aura-card-glow' : ''}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{v.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--accent-amber)' }}>{v.characteristic}</div>
                </div>
                {v.recommendedForAura && <span className="aura-badge">Recommended</span>}
              </div>

              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '0 0 12px', lineHeight: 1.45 }}>
                {v.perceivedTone}
              </p>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="aura-btn-glass"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={() => void auditionVoice(v.name, 'en')}
                >
                  <Play size={13} />
                  <span>{auditioning === `${v.name}:en` ? 'Playing EN...' : 'Preview EN'}</span>
                </button>
                <button
                  type="button"
                  className="aura-btn-glass"
                  style={{ padding: '7px 12px', fontSize: 12 }}
                  onClick={() => void auditionVoice(v.name, 'bn')}
                >
                  <Play size={13} />
                  <span>{auditioning === `${v.name}:bn` ? 'Playing বাংলা...' : 'Preview বাংলা'}</span>
                </button>
                <button
                  type="button"
                  className={isSelected ? 'aura-btn-primary' : 'aura-btn-glass'}
                  style={{ padding: '7px 13px', fontSize: 12, marginLeft: 'auto' }}
                  onClick={() => void selectVoice(v.name)}
                >
                  {isSelected && <Check size={13} />}
                  <span>{isSelected ? 'Selected' : 'Use Voice'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Honest Windows Local Fallback Section */}
      <div className="aura-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Volume2 size={17} color="#ffb05c" />
          <h3 style={{ margin: 0, fontSize: 15 }}>Windows Local Offline Speech Fallback</h3>
        </div>
        <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
          Detected installed Windows voices (<code>System.Speech</code>). Note: If no Bengali (<code>bn-*</code>) voice pack is installed on Windows, offline Windows speech fallback only supports English.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {windowsVoices.length === 0 ? (
            <span className="aura-badge danger">No Windows offline speech voices detected</span>
          ) : (
            windowsVoices.map((wv) => (
              <button
                key={wv.name}
                type="button"
                className="aura-btn-glass"
                style={{ padding: '7px 12px', fontSize: 12 }}
                onClick={() =>
                  void window.aura.live.speakWindows({
                    text: 'Hello! This is the offline Windows speech fallback voice.',
                    voiceName: wv.name,
                  })
                }
              >
                <Play size={12} />
                <span>
                  {wv.name} ({wv.culture}, {wv.gender})
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
