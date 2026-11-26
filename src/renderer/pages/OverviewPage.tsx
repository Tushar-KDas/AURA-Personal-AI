import React, { useState } from 'react';
import {
  Brain,
  ChevronRight,
  Cpu,
  FolderKanban,
  MessageCircle,
  Mic,
  MicOff,
  Monitor,
  Newspaper,
  PhoneOff,
  Plus,
  Square,
  Volume2,
  AudioLines,
} from 'lucide-react';
import { useAura } from '../hooks/useAuraContext.js';
import { liveVoiceEngine } from '../voice/live-voice-engine.js';
import { WaveformVisualizer } from '../components/WaveformVisualizer.js';
import { VERIFIED_MODEL_REGISTRY } from '../../shared/constants/models.js';

export const OverviewPage: React.FC = () => {
  const {
    settings,
    keyStatus,
    liveState,
    audioLevels,
    latestBriefing,
    tasks,
    refreshTasks,
    setActivePage,
    setOpenApiSetupModal,
    pushToast,
  } = useAura();

  const [newTaskTitle, setNewTaskTitle] = useState('');

  const activeTextModel = VERIFIED_MODEL_REGISTRY.find((m) => m.modelId === settings?.ai.activeTextModelId);
  const voiceBarActive =
    liveState.status !== 'disconnected' || liveState.micActive || liveState.audioPlaying;

  const isCloudReady =
    Boolean(keyStatus?.configured) &&
    Boolean(settings?.privacy.cloudUploadsConsent) &&
    !settings?.ai.offlineMode;

  const handleTalkToAura = async () => {
    setActivePage('voice-studio');
    if (liveState.status === 'disconnected') {
      try {
        await liveVoiceEngine.connect({
          mode: settings?.voice.voiceMode ?? 'live',
          voiceName: settings?.voice.selectedVoice,
          preferredMicId: settings?.voice.preferredMicId,
          outputVolume: settings?.voice.outputVolume,
          autoBargeIn: settings?.voice.autoBargeIn,
        });
      } catch (err) {
        pushToast('warning', 'Voice Studio Ready', err instanceof Error ? err.message : String(err));
      }
    }
  };

  const handleQuickAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    await window.aura.tasks.create({ title: newTaskTitle.trim(), priority: 'medium' });
    setNewTaskTitle('');
    await refreshTasks();
  };

  const toggleTask = async (id: string, currentCompleted: boolean) => {
    await window.aura.tasks.update(id, { completed: !currentCompleted });
    await refreshTasks();
  };

  const activeTasks = tasks.slice(0, 4);

  return (
    <div className="overview-grid">
      {/* Left / Main Center Zone */}
      <div>
        <section className="overview-hero">
          <div className="overview-hero-art">
            <img src="./companion/aura-hero.jpg" alt="AURA AI Companion" />
          </div>

          <div className="overview-hero-content">
            <div className="overview-script-hello">Hey there!</div>
            <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>
              I&apos;m AURA
            </h1>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.55, maxWidth: 320 }}>
              Your personal AI companion. Always here for you in Bengali &amp; English.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', maxWidth: 270, marginTop: 6 }}>
              <button
                type="button"
                className="aura-btn-primary"
                style={{ justifyContent: 'space-between', padding: '12px 18px' }}
                onClick={() => void handleTalkToAura()}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Mic size={18} />
                  <span style={{ textAlign: 'left', lineHeight: 1.2 }}>
                    <span style={{ display: 'block', fontSize: 14.5 }}>Talk to AURA</span>
                    <span style={{ display: 'block', fontSize: 11, fontWeight: 500, opacity: 0.9 }}>Voice Chat</span>
                  </span>
                </span>
                <ChevronRight size={17} />
              </button>

              <button
                type="button"
                className="aura-btn-glass"
                style={{ justifyContent: 'space-between', padding: '11px 18px' }}
                onClick={() => setActivePage('companion')}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <MessageCircle size={17} />
                  <span style={{ textAlign: 'left', lineHeight: 1.2 }}>
                    <span style={{ display: 'block', fontSize: 14 }}>Chat with Me</span>
                    <span style={{ display: 'block', fontSize: 11, color: 'var(--text-secondary)' }}>Type &amp; Talk</span>
                  </span>
                </span>
                <ChevronRight size={16} />
              </button>

              <button
                type="button"
                className="aura-btn-glass"
                style={{ justifyContent: 'center', padding: '8px 14px', fontSize: 12.5 }}
                onClick={() => setActivePage('voice-studio')}
              >
                <Mic size={14} color="#ffb05c" />
                <span>Push to Talk ({settings?.voice.pushToTalkShortcut || 'Alt+Space'})</span>
              </button>
            </div>

            {!isCloudReady && (
              <button
                type="button"
                className="aura-badge"
                style={{ marginTop: 4, cursor: 'pointer' }}
                onClick={() => setOpenApiSetupModal(true)}
              >
                {settings?.ai.offlineMode
                  ? 'Offline Mode Active — Local Features Ready'
                  : !keyStatus?.configured
                    ? 'Click here to connect your Free Gemini API Key'
                    : 'Consent Notice Required for Cloud AI'}
              </button>
            )}
          </div>
        </section>

        {/* Quick Actions */}
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent-amber)', marginBottom: 8 }}>
            Quick Actions
          </div>
          <div className="quick-actions-grid">
            <button type="button" className="quick-action-card" onClick={() => setActivePage('voice-studio')}>
              <div className="quick-action-icon">
                <AudioLines size={18} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>Voice Studio</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Natural &amp; Expressive</div>
              </div>
              <ChevronRight size={15} color="#8a7468" />
            </button>

            <button type="button" className="quick-action-card" onClick={() => setActivePage('screen-vision')}>
              <div className="quick-action-icon">
                <Monitor size={18} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>Screen Help</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Ask about your screen</div>
              </div>
              <ChevronRight size={15} color="#8a7468" />
            </button>

            <button type="button" className="quick-action-card" onClick={() => setActivePage('projects')}>
              <div className="quick-action-icon">
                <FolderKanban size={18} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>My Projects</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Continue your work</div>
              </div>
              <ChevronRight size={15} color="#8a7468" />
            </button>

            <button type="button" className="quick-action-card" onClick={() => setActivePage('memory')}>
              <div className="quick-action-icon">
                <Brain size={18} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>Memory</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>What I remember</div>
              </div>
              <ChevronRight size={15} color="#8a7468" />
            </button>
          </div>
        </div>

        {/* Bottom Persistent Voice Bar (only shown when active) */}
        {voiceBarActive && (
          <div className="voice-bar">
            <button
              type="button"
              className="aura-icon-btn"
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                background: liveState.micActive ? 'var(--accent-primary)' : undefined,
              }}
              onClick={() =>
                liveState.micActive
                  ? void liveVoiceEngine.stopMicrophoneCapture()
                  : void liveVoiceEngine.startMicrophoneCapture(settings?.voice.preferredMicId)
              }
              aria-label={liveState.micActive ? 'Mute microphone' : 'Unmute microphone'}
            >
              {liveState.micActive ? <Mic size={18} /> : <MicOff size={18} />}
            </button>

            <div style={{ minWidth: 140 }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>
                {liveState.status === 'listening'
                  ? 'AURA is listening...'
                  : liveState.status === 'speaking'
                    ? 'AURA is speaking...'
                    : `Voice: ${liveState.status}`}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {liveState.outputTranscript || liveState.inputTranscript || `${liveState.voiceName} • ${liveState.modelId}`}
              </div>
            </div>

            <WaveformVisualizer
              level={Math.max(audioLevels.inputLevel, audioLevels.outputLevel)}
              active={liveState.micActive || liveState.audioPlaying}
              bars={28}
            />

            <button
              type="button"
              className="aura-icon-btn"
              onClick={() => liveVoiceEngine.interruptPlayback()}
              title="Interrupt speech"
            >
              <Volume2 size={15} />
            </button>
            <button
              type="button"
              className="aura-icon-btn"
              onClick={() => void liveVoiceEngine.stopMicrophoneCapture()}
              title="Stop listening"
            >
              <Square size={14} />
            </button>
            <button
              type="button"
              className="aura-icon-btn"
              style={{ background: '#dc2626', borderColor: '#f87171' }}
              onClick={() => void liveVoiceEngine.disconnect()}
              title="End conversation"
            >
              <PhoneOff size={15} />
            </button>
          </div>
        )}
      </div>

      {/* Right Information Panel */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* AURA Status Card */}
        <div className="aura-card aura-card-glow">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14.5 }}>AURA Status</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {isCloudReady
                  ? `State: ${liveState.status}`
                  : settings?.ai.offlineMode
                    ? 'Local tools active (Offline)'
                    : 'API key or consent pending'}
              </div>
            </div>
            <span className={`aura-badge ${isCloudReady ? 'success' : ''}`}>
              <span className={`aura-dot ${isCloudReady ? 'green' : 'amber'}`} style={{ width: 6, height: 6 }} />
              {isCloudReady ? 'Ready' : settings?.ai.offlineMode ? 'Offline' : 'Local'}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '9px 0',
              borderTop: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Current Voice</div>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{settings?.voice.selectedVoice || 'Aoede'}</div>
            </div>
            <button type="button" className="aura-btn-glass" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setActivePage('voice-lab')}>
              Change
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 9,
              borderTop: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>AI Provider</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Cpu size={14} color="#ff8a36" />
                <span>{activeTextModel?.displayName ?? settings?.ai.activeTextModelId}</span>
              </div>
              <div style={{ fontSize: 11, color: '#6ee7b7' }}>
                {settings?.ai.freeOnlyMode ? 'Free-Only Mode ($0)' : 'Custom Policy'}
              </div>
            </div>
            <button type="button" className="aura-btn-glass" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setActivePage('settings')}>
              Switch
            </button>
          </div>
        </div>

        {/* Today's Briefing Card */}
        <div className="aura-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14.5, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Newspaper size={15} color="#ffb05c" />
              <span>Today&apos;s Briefing</span>
            </div>
            <button
              type="button"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent-amber)',
                fontSize: 12,
                cursor: 'pointer',
                fontWeight: 600,
              }}
              onClick={() => setActivePage('briefing')}
            >
              See All &rarr;
            </button>
          </div>

          {latestBriefing ? (
            <div
              style={{
                padding: 10,
                borderRadius: 12,
                background: 'rgba(13,6,4,0.55)',
                border: '1px solid rgba(255,106,26,0.18)',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.35 }}>{latestBriefing.title}</div>
              <p style={{ margin: '5px 0 8px', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                {latestBriefing.summary.slice(0, 110)}...
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                <span>{latestBriefing.source}</span>
                <span>{new Date(latestBriefing.publishedAt).toLocaleDateString()}</span>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              No RSS briefing fetched yet. Open <strong>Daily Briefing</strong> to pull real articles from your configured feeds.
            </div>
          )}
        </div>

        {/* Today's Tasks Card */}
        <div className="aura-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>Your Today&apos;s Tasks</div>
            <button
              type="button"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent-amber)',
                fontSize: 12,
                cursor: 'pointer',
                fontWeight: 600,
              }}
              onClick={() => setActivePage('tasks')}
            >
              Manage
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 10 }}>
            {activeTasks.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>No tasks yet. Add one below!</div>
            ) : (
              activeTasks.map((task) => (
                <label
                  key={task.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 9,
                    fontSize: 13,
                    cursor: 'pointer',
                    color: task.completed ? 'var(--text-muted)' : 'var(--text-primary)',
                    textDecoration: task.completed ? 'line-through' : 'none',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => void toggleTask(task.id, task.completed)}
                  />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{task.title}</span>
                </label>
              ))
            )}
          </div>

          <form onSubmit={handleQuickAddTask} style={{ display: 'flex', gap: 6 }}>
            <input
              className="aura-input"
              style={{ padding: '7px 10px', fontSize: 12.5 }}
              placeholder="Add personal task..."
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
            />
            <button type="submit" className="aura-icon-btn" aria-label="Add task">
              <Plus size={15} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
