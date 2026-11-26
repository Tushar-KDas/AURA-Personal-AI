import React, { useEffect, useState } from 'react';
import { Camera, Eye, EyeOff, Send, ShieldCheck, X } from 'lucide-react';
import type { ScreenSourceInfo } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';

export const ScreenVisionPage: React.FC = () => {
  const { settings, updateSettings, keyStatus, setOpenApiSetupModal, pushToast } = useAura();
  const [sources, setSources] = useState<ScreenSourceInfo[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('');
  const [preview, setPreview] = useState<{ dataUrl: string; base64Jpeg: string; sourceName: string; width: number; height: number } | null>(null);
  const [question, setQuestion] = useState('What am I looking at on screen, and what is the next helpful step?');
  const [analyzing, setAnalyzing] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);

  const visionEnabled = Boolean(settings?.privacy.screenVisionEnabled);

  const loadSources = async () => {
    const list = await window.aura.vision.listSources();
    setSources(list);
    if (!selectedSourceId && list[0]) setSelectedSourceId(list[0].id);
  };

  useEffect(() => {
    if (visionEnabled) {
      void loadSources();
    }
  }, [visionEnabled]);

  const handleToggleVision = async () => {
    if (!settings) return;
    await updateSettings({
      privacy: { ...settings.privacy, screenVisionEnabled: !visionEnabled },
    });
    if (visionEnabled) {
      setPreview(null);
      setAnswer(null);
    }
  };

  const handleCapture = async () => {
    try {
      const cap = await window.aura.vision.captureSource(selectedSourceId || undefined);
      setPreview(cap);
      setAnswer(null);
    } catch (err) {
      pushToast('error', 'Capture Error', err instanceof Error ? err.message : String(err));
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview || !question.trim()) return;
    if (!keyStatus?.configured || !settings?.privacy.cloudUploadsConsent) {
      setOpenApiSetupModal(true);
      return;
    }
    setAnalyzing(true);
    try {
      const res = await window.aura.vision.analyze({
        imageBase64: preview.base64Jpeg,
        mimeType: 'image/jpeg',
        question: question.trim(),
        userConfirmedSend: true,
      });
      setAnswer(res.answer);
    } catch (err) {
      pushToast('error', 'Vision Analysis Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Screen Vision (On-Demand Privacy Mode)</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Disabled by default. Nothing is captured or uploaded in the background—every screenshot shows a local preview and requires your explicit Send confirmation.
          </p>
        </div>

        <button
          type="button"
          className={visionEnabled ? 'aura-btn-primary' : 'aura-btn-glass'}
          onClick={() => void handleToggleVision()}
        >
          {visionEnabled ? <Eye size={16} /> : <EyeOff size={16} />}
          <span>{visionEnabled ? 'Screen Vision Enabled' : 'Enable Screen Vision'}</span>
        </button>
      </div>

      {!visionEnabled ? (
        <div className="aura-card" style={{ textAlign: 'center', padding: 36 }}>
          <ShieldCheck size={34} color="#ffb05c" style={{ marginBottom: 10 }} />
          <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>Screen Vision is Paused for Privacy</div>
          <p style={{ margin: '0 auto 14px', maxWidth: 480, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            Enable Screen Vision above when you want AURA to inspect a monitor screenshot to help explain UI controls, errors, or code. Remember not to capture passwords or banking windows.
          </p>
          <button type="button" className="aura-btn-primary" onClick={() => void handleToggleVision()}>
            Enable On-Demand Screen Vision
          </button>
        </div>
      ) : (
        <>
          <div className="aura-card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="aura-select"
              style={{ width: 280 }}
              value={selectedSourceId}
              onChange={(e) => setSelectedSourceId(e.target.value)}
            >
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.width}x{s.height})
                </option>
              ))}
            </select>
            <button type="button" className="aura-btn-primary" onClick={() => void handleCapture()}>
              <Camera size={16} />
              <span>Capture Preview</span>
            </button>
            <button type="button" className="aura-btn-glass" onClick={() => void loadSources()}>
              Refresh Monitors
            </button>
          </div>

          {preview && (
            <div className="aura-card" style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 16 }}>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>
                  Local Preview ({preview.sourceName} — Not uploaded yet)
                </div>
                <img
                  src={preview.dataUrl}
                  alt="Captured screen preview"
                  style={{ width: '100%', borderRadius: 12, border: '1px solid var(--border-subtle)' }}
                />
              </div>

              <form onSubmit={handleAnalyze} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={{ fontSize: 13, fontWeight: 700 }}>Ask AURA about this screenshot:</label>
                <textarea
                  className="aura-textarea"
                  rows={4}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  required
                />
                <div style={{ fontSize: 12, color: 'var(--accent-amber)', lineHeight: 1.45 }}>
                  Confirm there are no passwords, private tokens, or confidential documents visible before clicking Send.
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    className="aura-btn-glass"
                    onClick={() => {
                      setPreview(null);
                      setAnswer(null);
                    }}
                  >
                    <X size={15} />
                    <span>Cancel</span>
                  </button>
                  <button type="submit" className="aura-btn-primary" disabled={analyzing}>
                    <Send size={15} />
                    <span>{analyzing ? 'Analyzing...' : 'Confirm & Send to AURA'}</span>
                  </button>
                </div>

                {answer && (
                  <div
                    style={{
                      marginTop: 8,
                      padding: 12,
                      borderRadius: 12,
                      background: 'rgba(13,6,4,0.75)',
                      border: '1px solid var(--border-bright)',
                      fontSize: 13.5,
                      lineHeight: 1.55,
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {answer}
                  </div>
                )}
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
};
