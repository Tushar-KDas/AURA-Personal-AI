import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  MessageSquarePlus,
  Search,
  Send,
  Square,
  Trash2,
  Volume2,
  Wrench,
} from 'lucide-react';
import type { ChatMessage, ConversationThread } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';
import { sanitizeTextForSpeech } from '../../shared/utilities/speech-text.js';

export const CompanionPage: React.FC = () => {
  const { settings, keyStatus, pushToast, setOpenApiSetupModal } = useAura();
  const [threads, setThreads] = useState<ConversationThread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [sending, setSending] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [activeAudioUrl, setActiveAudioUrl] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadThreads = async () => {
    const list = await window.aura.conversations.list();
    setThreads(list);
    if (!activeId && list.length > 0) {
      setActiveId(list[0].id);
    }
  };

  const loadMessages = async (convId: string) => {
    const msgs = await window.aura.conversations.getMessages(convId);
    setMessages(msgs);
  };

  useEffect(() => {
    void loadThreads();
  }, []);

  useEffect(() => {
    if (activeId) {
      void loadMessages(activeId);
    } else {
      setMessages([]);
    }
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  useEffect(() => {
    const unsub = window.aura.events.onChatStream((ev) => {
      if (ev.conversationId !== activeId) return;
      if (ev.type === 'delta') {
        setStreamingText((prev) => prev + String(ev.data ?? ''));
      } else if (ev.type === 'done') {
        setStreamingText('');
        setSending(false);
        void loadMessages(ev.conversationId);
        void loadThreads();
      } else if (ev.type === 'error') {
        setStreamingText('');
        setSending(false);
      }
    });
    return unsub;
  }, [activeId]);

  const handleNewChat = async () => {
    const created = await window.aura.conversations.create({
      title: 'New Companion Chat',
      personaId: settings?.personality.personaId ?? 'girlfriend',
    });
    await loadThreads();
    setActiveId(created.id);
  };

  const handleDeleteThread = async (id: string) => {
    await window.aura.conversations.delete(id);
    const remaining = threads.filter((t) => t.id !== id);
    setThreads(remaining);
    setActiveId(remaining[0]?.id ?? null);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = inputText.trim();
    if (!text || sending) return;
    if (!keyStatus?.configured || !settings?.privacy.cloudUploadsConsent) {
      setOpenApiSetupModal(true);
      return;
    }

    let convId: string;
    if (activeId) {
      convId = activeId;
    } else {
      const created = await window.aura.conversations.create({ title: text.slice(0, 40) });
      convId = created.id;
      setActiveId(convId);
      await loadThreads();
    }

    setInputText('');
    setStreamingText('');
    setSending(true);
    setMessages((prev) => [
      ...prev,
      {
        id: `temp_${Date.now()}`,
        conversationId: convId,
        role: 'user',
        content: text,
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      await window.aura.ai.sendChat({
        conversationId: convId,
        text,
        includeProjectContext: true,
        allowTools: true,
      });
    } catch (err) {
      setSending(false);
      setStreamingText('');
      pushToast('error', 'Chat Error', err instanceof Error ? err.message : String(err));
    }
  };

  const handleStop = async () => {
    if (!activeId) return;
    await window.aura.ai.stopChat(activeId);
    setSending(false);
  };

  const handleSpeakMessage = async (text: string) => {
    const speakable = sanitizeTextForSpeech(text);
    if (!speakable) {
      pushToast('info', 'Skipped Speech', 'Message contains only URLs or code blocks, which AURA avoids reading aloud.');
      return;
    }
    try {
      const res = await window.aura.live.synthesizeTts({
        text: speakable,
        voiceName: settings?.voice.selectedVoice || 'Aoede',
      });
      const audioSrc = `data:${res.mimeType};base64,${res.audioBase64}`;
      setActiveAudioUrl(audioSrc);
      const audio = new Audio(audioSrc);
      audio.volume = settings?.voice.outputVolume ?? 0.9;
      await audio.play();
    } catch (err) {
      // Fallback to Windows local TTS for English text if cloud TTS unavailable
      const winRes = await window.aura.live.speakWindows({ text: speakable });
      if (!winRes.ok) {
        pushToast('warning', 'Voice Playback Unavailable', winRes.error ?? (err instanceof Error ? err.message : String(err)));
      }
    }
  };

  const handleSaveEdit = async (msgId: string) => {
    if (!editingText.trim()) return;
    await window.aura.conversations.editMessage(msgId, editingText.trim());
    setEditingMsgId(null);
    if (activeId) await loadMessages(activeId);
  };

  const filteredThreads = searchQuery.trim()
    ? threads.filter((t) => t.title.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : threads;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16, height: 'calc(100vh - 102px)' }}>
      {/* Thread List */}
      <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
        <button type="button" className="aura-btn-primary" style={{ width: '100%' }} onClick={() => void handleNewChat()}>
          <MessageSquarePlus size={16} />
          <span>New Conversation</span>
        </button>

        <div style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
          <input
            className="aura-input"
            style={{ paddingLeft: 30, fontSize: 12.5 }}
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {filteredThreads.map((t) => (
            <div
              key={t.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 10px',
                borderRadius: 12,
                background: t.id === activeId ? 'rgba(255, 106, 26, 0.2)' : 'rgba(13,6,4,0.45)',
                border: `1px solid ${t.id === activeId ? 'var(--accent-primary)' : 'transparent'}`,
                cursor: 'pointer',
              }}
              onClick={() => setActiveId(t.id)}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.title}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t.messageCount} messages</div>
              </div>
              <button
                type="button"
                className="aura-icon-btn"
                style={{ width: 26, height: 26 }}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDeleteThread(t.id);
                }}
                aria-label="Delete conversation"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Active Chat Panel */}
      <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, borderBottom: '1px solid rgba(255,106,26,0.16)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="./companion/aura-avatar.jpg"
              alt="AURA"
              style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--accent-primary)' }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                AURA Companion ({settings?.personality.personaId ?? 'girlfriend'})
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Bilingual Bengali &amp; English &bull; Model: {settings?.ai.activeTextModelId}
              </div>
            </div>
          </div>

          {activeId && (
            <button
              type="button"
              className="aura-btn-glass"
              style={{ padding: '7px 13px', fontSize: 12.5 }}
              onClick={async () => {
                const res = await window.aura.conversations.exportMarkdown(activeId);
                if (res.exported) pushToast('success', 'Exported Chat', `Saved to ${res.filePath}`);
              }}
            >
              <Download size={14} />
              <span>Export</span>
            </button>
          )}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 4px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {messages.length === 0 && !streamingText && (
            <div style={{ margin: 'auto', textAlign: 'center', maxWidth: 420, color: 'var(--text-secondary)' }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                হ্যালো! বলো, আজকে কী নিয়ে কথা বলবে?
              </div>
              <p style={{ fontSize: 13.5, lineHeight: 1.55 }}>
                Try writing in Bengali, English, or both! AURA remembers approved facts, checks your projects, and can run allowlisted Windows tools safely.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: '78%',
                padding: '11px 15px',
                borderRadius: 16,
                background:
                  m.role === 'user'
                    ? 'linear-gradient(135deg, rgba(255,106,26,0.92), rgba(255,138,54,0.8))'
                    : 'rgba(20, 10, 8, 0.78)',
                border: `1px solid ${m.role === 'user' ? 'rgba(255,176,92,0.5)' : 'var(--border-subtle)'}`,
              }}
            >
              {editingMsgId === m.id ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <textarea
                    className="aura-textarea"
                    rows={3}
                    value={editingText}
                    onChange={(e) => setEditingText(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button type="button" className="aura-btn-glass" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => setEditingMsgId(null)}>
                      Cancel
                    </button>
                    <button type="button" className="aura-btn-primary" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => void handleSaveEdit(m.id)}>
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 13.8, lineHeight: 1.58, whiteSpace: 'pre-wrap' }}>{m.content}</div>
                  {m.toolCalls && m.toolCalls.length > 0 && (
                    <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {m.toolCalls.map((tc) => (
                        <span key={tc.id} className={`aura-badge ${tc.status === 'executed' ? 'success' : 'danger'}`}>
                          <Wrench size={11} />
                          <span>
                            {tc.name}: {tc.status}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, opacity: 0.78 }}>
                    <span style={{ fontSize: 10.5 }}>
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 2 }}
                      onClick={() => void navigator.clipboard.writeText(m.content)}
                      title="Copy message"
                    >
                      <Copy size={12} />
                    </button>
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 2 }}
                        onClick={() => void handleSpeakMessage(m.content)}
                        title="Read aloud"
                      >
                        <Volume2 size={12} />
                      </button>
                    )}
                    {m.role === 'user' && (
                      <button
                        type="button"
                        style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 2 }}
                        onClick={() => {
                          setEditingMsgId(m.id);
                          setEditingText(m.content);
                        }}
                        title="Edit message"
                      >
                        <Edit3 size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 2 }}
                      onClick={async () => {
                        await window.aura.conversations.deleteMessage(m.id);
                        if (activeId) await loadMessages(activeId);
                      }}
                      title="Delete message"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}

          {streamingText && (
            <div
              style={{
                alignSelf: 'flex-start',
                maxWidth: '78%',
                padding: '11px 15px',
                borderRadius: 16,
                background: 'rgba(20, 10, 8, 0.78)',
                border: '1px solid var(--border-bright)',
                fontSize: 13.8,
                lineHeight: 1.58,
                whiteSpace: 'pre-wrap',
              }}
            >
              {streamingText}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {activeAudioUrl && <audio src={activeAudioUrl} style={{ display: 'none' }} />}

        <form onSubmit={handleSend} style={{ display: 'flex', gap: 10, paddingTop: 10, borderTop: '1px solid rgba(255,106,26,0.16)' }}>
          <input
            className="aura-input"
            placeholder="Write to AURA in English or বাংলা..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
          {sending ? (
            <button type="button" className="aura-btn-danger" onClick={() => void handleStop()}>
              <Square size={15} />
              <span>Stop</span>
            </button>
          ) : (
            <button type="submit" className="aura-btn-primary" disabled={!inputText.trim()}>
              <Send size={15} />
              <span>Send</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
