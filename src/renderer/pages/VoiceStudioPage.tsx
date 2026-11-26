import React, { useEffect, useState } from 'react';
import { Mic, MicOff, PhoneCall, PhoneOff, Radio, Send, Square, Volume2 } from 'lucide-react';
import { useAura } from '../hooks/useAuraContext.js';
import { liveVoiceEngine } from '../voice/live-voice-engine.js';
import { WaveformVisualizer } from '../components/WaveformVisualizer.js';

export const VoiceStudioPage: React.FC = () => {
  const { settings, updateSettings, keyStatus, liveState, audioLevels, setOpenApiSetupModal, pushToast } = useAura();
  const [elapsedSec, setElapsedSec] = useState(0);
  const [textPrompt, setTextPrompt] = useState('');

  useEffect(() => {
    if (!liveState.startedAt) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - Date.parse(liveState.startedAt!)) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [liveState.startedAt]);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const ensureMicAndConnect = async (mode: 'live' | 'push-to-talk') => {
    if (!keyStatus?.configured || !settings?.privacy.cloudUploadsConsent) {
      setOpenApiSetupModal(true);
      return;
    }
    if (!settings.privacy.microphoneConsent) {
      await updateSettings({
        privacy: { ...settings.privacy, microphoneConsent: true },
      });
    }
    try {
      await liveVoiceEngine.connect({
        mode,
        voiceName: settings.voice.selectedVoice,
        preferredMicId: settings.voice.preferredMicId,
        outputVolume: settings.voice.outputVolume,
        autoBargeIn: settings.voice.autoBargeIn,
      });
    } catch (err) {
      pushToast('error', 'Live Voice Connection Error', err instanceof Error ? err.message : String(err));
    }
  };

  const isConnected = liveState.status !== 'disconnected' && liveState.status !== 'error';

  return (
    <div
      className="aura-card aura-card-glow"
      style={{
        height: 'calc(100vh - 102px)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background:
          'radial-gradient(circle at 50% 42%, rgba(255, 106, 26, 0.22), rgba(13, 6, 4, 0.96) 65%)',
      }}
    >
      {/* Top Status Strip */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src="./companion/aura-avatar.jpg"
            alt="AURA"
            style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--accent-primary)' }}
          />
          <div>
            <div style={{ fontWeight: 800, fontSize: 16 }}>Live Voice Studio</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Voice: <strong>{settings?.voice.selectedVoice || 'Aoede'}</strong> &bull; Model: {liveState.modelId}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="aura-badge">
            <Radio size={12} />
            <span>State: {liveState.status}</span>
          </span>
          <span className="aura-badge">{formatDuration(elapsedSec)}</span>
        </div>
      </div>

      {/* Center Orb + Companion Visual + Live Captions */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center', padding: '10px 0' }}>
        <div
          style={{
            position: 'relative',
            width: 210,
            height: 210,
            borderRadius: '50%',
            padding: 6,
            background:
              liveState.status === 'speaking'
                ? 'conic-gradient(from 0deg, #ff6a1a, #ffb05c, #34d399, #ff6a1a)'
                : liveState.status === 'listening'
                  ? 'conic-gradient(from 0deg, #ff6a1a, #ffb05c, #ff8a36, #ff6a1a)'
                  : 'linear-gradient(135deg, rgba(255,106,26,0.6), rgba(255,176,92,0.2))',
            boxShadow: `0 0 ${28 + Math.round(Math.max(audioLevels.inputLevel, audioLevels.outputLevel) * 140)}px rgba(255, 106, 26, 0.45)`,
            transition: 'box-shadow 0.08s ease',
          }}
        >
          <img
            src="./companion/aura-avatar.jpg"
            alt="AURA Live Voice Avatar"
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              objectFit: 'cover',
              border: '3px solid #0d0604',
            }}
          />
        </div>

        <div style={{ width: '100%', maxWidth: 520 }}>
          <WaveformVisualizer
            level={Math.max(audioLevels.inputLevel, audioLevels.outputLevel)}
            active={liveState.micActive || liveState.audioPlaying}
            bars={42}
            maxHeight={46}
          />
        </div>

        {/* Real Transcripts & Errors */}
        <div style={{ maxWidth: 640, width: '100%', minHeight: 68 }}>
          {liveState.lastError && (
            <div className="aura-badge danger" style={{ marginBottom: 8 }}>
              {liveState.lastError}
            </div>
          )}
          {liveState.inputTranscript && (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 4 }}>
              <strong>You:</strong> {liveState.inputTranscript}
            </div>
          )}
          {liveState.outputTranscript && (
            <div style={{ fontSize: 15, fontWeight: 600, color: '#ffffff', lineHeight: 1.45 }}>
              {liveState.outputTranscript}
            </div>
          )}
          {!liveState.inputTranscript && !liveState.outputTranscript && !liveState.lastError && (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {isConnected
                ? liveState.mode === 'live'
                  ? 'Hands-free Live Session active — speak naturally in Bengali or English!'
                  : 'Push-to-Talk ready — hold the PTT button below while speaking.'
                : 'Start a Live Conversation or hold Push-to-Talk to speak with AURA via Gemini 3.8 Live.'}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Controls */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
          {!isConnected ? (
            <>
              <button
                type="button"
                className="aura-btn-primary"
                onClick={() => void ensureMicAndConnect('live')}
              >
                <PhoneCall size={17} />
                <span>Start Live Conversation</span>
              </button>
              <button
                type="button"
                className="aura-btn-glass"
                onMouseDown={() => void liveVoiceEngine.beginPushToTalk(settings?.voice.preferredMicId)}
                onMouseUp={() => void liveVoiceEngine.endPushToTalk()}
                onClick={() => {
                  if (!isConnected) void ensureMicAndConnect('push-to-talk');
                }}
              >
                <Mic size={16} color="#ffb05c" />
                <span>Connect Push-to-Talk ({settings?.voice.pushToTalkShortcut || 'Alt+Space'})</span>
              </button>
            </>
          ) : (
            <>
              {liveState.mode === 'push-to-talk' && (
                <button
                  type="button"
                  className="aura-btn-primary"
                  onMouseDown={() => void liveVoiceEngine.beginPushToTalk(settings?.voice.preferredMicId)}
                  onMouseUp={() => void liveVoiceEngine.endPushToTalk()}
                >
                  <Mic size={17} />
                  <span>{liveState.micActive ? 'Release to Send' : 'Hold to Talk'}</span>
                </button>
              )}

              <button
                type="button"
                className="aura-btn-glass"
                onClick={() =>
                  liveState.micActive
                    ? void liveVoiceEngine.stopMicrophoneCapture()
                    : void liveVoiceEngine.startMicrophoneCapture(settings?.voice.preferredMicId)
                }
              >
                {liveState.micActive ? <MicOff size={16} /> : <Mic size={16} />}
                <span>{liveState.micActive ? 'Mute Mic' : 'Unmute Mic'}</span>
              </button>

              <button
                type="button"
                className="aura-btn-glass"
                onClick={() => liveVoiceEngine.interruptPlayback()}
              >
                <Square size={15} />
                <span>Interrupt</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 8px' }}>
                <Volume2 size={16} color="#ffb05c" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings?.voice.outputVolume ?? 0.9}
                  onChange={(e) => {
                    const vol = Number(e.target.value);
                    liveVoiceEngine.setOutputVolume(vol);
                    if (settings) void updateSettings({ voice: { ...settings.voice, outputVolume: vol } });
                  }}
                  aria-label="Output volume"
                />
              </div>

              <button type="button" className="aura-btn-danger" onClick={() => void liveVoiceEngine.disconnect()}>
                <PhoneOff size={16} />
                <span>End Conversation</span>
              </button>
            </>
          )}
        </div>

        {/* Send a quick typed turn inside Live Voice Studio */}
        {isConnected && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!textPrompt.trim()) return;
              liveVoiceEngine.sendTextTurn(textPrompt.trim());
              setTextPrompt('');
            }}
            style={{ display: 'flex', gap: 8, maxWidth: 640, width: '100%', margin: '0 auto' }}
          >
            <input
              className="aura-input"
              placeholder="Send a text cue into the live audio session..."
              value={textPrompt}
              onChange={(e) => setTextPrompt(e.target.value)}
            />
            <button type="submit" className="aura-btn-glass">
              <Send size={15} />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
