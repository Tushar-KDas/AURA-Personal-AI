import React, { useEffect, useState } from 'react';
import { Check, Download, Plus, Search, ShieldAlert, Trash2, Upload } from 'lucide-react';
import type { MemoryCategory, MemoryItem } from '../../shared/types/index.js';
import { SUGGESTED_INITIAL_INTERESTS } from '../../shared/constants/defaults.js';
import { useAura } from '../hooks/useAuraContext.js';

const CATEGORIES: Array<{ id: MemoryCategory; label: string }> = [
  { id: 'user-profile', label: 'User Profile' },
  { id: 'language-preferences', label: 'Language Preferences' },
  { id: 'personality-preferences', label: 'Personality Preferences' },
  { id: 'interests', label: 'Interests' },
  { id: 'projects', label: 'Projects' },
  { id: 'goals', label: 'Goals' },
  { id: 'approved-personal', label: 'Approved Personal Memories' },
  { id: 'tasks-reminders', label: 'Tasks & Reminders' },
];

export const MemoryPage: React.FC = () => {
  const { settings, updateSettings, pushToast } = useAura();
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<MemoryCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('approved-personal');
  const [confirmClear, setConfirmClear] = useState(false);

  const loadMemories = async () => {
    const list = await window.aura.memory.list({
      category: selectedCategory === 'all' ? undefined : selectedCategory,
      search: search || undefined,
    });
    setItems(list);
  };

  useEffect(() => {
    void loadMemories();
  }, [selectedCategory, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    const res = await window.aura.memory.create({
      category,
      title: title.trim(),
      content: content.trim(),
      approved: true,
    });
    if (!res.ok) {
      pushToast('error', 'Memory Blocked', res.error ?? 'Could not save memory');
      return;
    }
    setTitle('');
    setContent('');
    pushToast('success', 'Memory Saved', `"${res.item?.title}" saved locally.`);
    await loadMemories();
  };

  const handleAddInterest = async (interest: { title: string; content: string; tags: string[] }) => {
    const res = await window.aura.memory.create({
      category: 'interests',
      title: interest.title,
      content: interest.content,
      tags: interest.tags,
      approved: true,
    });
    if (res.ok) {
      pushToast('success', 'Interest Added', interest.title);
      await loadMemories();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Memory Center</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Structured, editable long-term memory stored locally. Passwords, API keys, and sensitive secrets are automatically blocked.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={Boolean(settings?.privacy.memoryEnabled)}
              onChange={(e) =>
                settings && void updateSettings({ privacy: { ...settings.privacy, memoryEnabled: e.target.checked } })
              }
            />
            <span>Memory Enabled</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={Boolean(settings?.privacy.autoMemorySuggestions)}
              onChange={(e) =>
                settings &&
                void updateSettings({ privacy: { ...settings.privacy, autoMemorySuggestions: e.target.checked } })
              }
            />
            <span>Auto-Approve Suggestions</span>
          </label>

          <button
            type="button"
            className="aura-btn-glass"
            style={{ padding: '7px 12px', fontSize: 12 }}
            onClick={async () => {
              const res = await window.aura.memory.exportJson();
              if (res.exported) pushToast('success', 'Memories Exported', res.filePath ?? '');
            }}
          >
            <Download size={14} />
            <span>Export</span>
          </button>
          <button
            type="button"
            className="aura-btn-glass"
            style={{ padding: '7px 12px', fontSize: 12 }}
            onClick={async () => {
              const res = await window.aura.memory.importJson();
              if (!res.canceled) {
                pushToast('success', 'Memories Imported', `Imported ${res.imported} items.`);
                await loadMemories();
              }
            }}
          >
            <Upload size={14} />
            <span>Import</span>
          </button>
          {!confirmClear ? (
            <button type="button" className="aura-btn-danger" style={{ padding: '7px 12px', fontSize: 12 }} onClick={() => setConfirmClear(true)}>
              Clear All
            </button>
          ) : (
            <button
              type="button"
              className="aura-btn-danger"
              style={{ padding: '7px 12px', fontSize: 12 }}
              onClick={async () => {
                await window.aura.memory.clearAll();
                setConfirmClear(false);
                await loadMemories();
                pushToast('info', 'Memories Cleared', 'All local memories were removed.');
              }}
            >
              Confirm Clear All
            </button>
          )}
        </div>
      </div>

      {/* Add Memory Form */}
      <form onSubmit={handleCreate} className="aura-card" style={{ display: 'grid', gridTemplateColumns: '210px 220px 1fr auto', gap: 10, alignItems: 'center' }}>
        <select className="aura-select" value={category} onChange={(e) => setCategory(e.target.value as MemoryCategory)}>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <input className="aura-input" placeholder="Short title..." value={title} onChange={(e) => setTitle(e.target.value)} required />
        <input className="aura-input" placeholder="Fact or preference for AURA to remember..." value={content} onChange={(e) => setContent(e.target.value)} required />
        <button type="submit" className="aura-btn-primary">
          <Plus size={15} />
          <span>Save Memory</span>
        </button>
      </form>

      {/* Optional Initial Interests Suggestions */}
      <div className="aura-card">
        <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--accent-amber)', marginBottom: 8 }}>
          Optional Quick Interests (Click any to approve &amp; save)
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {SUGGESTED_INITIAL_INTERESTS.map((s) => (
            <button
              key={s.title}
              type="button"
              className="aura-btn-glass"
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={() => void handleAddInterest(s)}
            >
              <Plus size={12} />
              <span>{s.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Filter & Search */}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
          <Search size={14} style={{ position: 'absolute', left: 11, top: 12, color: 'var(--text-muted)' }} />
          <input
            className="aura-input"
            style={{ paddingLeft: 32 }}
            placeholder="Search saved memories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="aura-select"
          style={{ width: 220 }}
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value as MemoryCategory | 'all')}
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Memory Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 12 }}>
        {items.length === 0 ? (
          <div className="aura-card" style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
            No memories match this filter yet. Add one above or talk to AURA.
          </div>
        ) : (
          items.map((m) => (
            <div key={m.id} className="aura-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="aura-badge">{m.category}</span>
                <span className={`aura-badge ${m.approved ? 'success' : ''}`}>
                  {m.approved ? 'Approved' : 'Pending Review'}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>{m.title}</div>
              <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{m.content}</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Updated {new Date(m.updatedAt).toLocaleDateString()}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {!m.approved && (
                    <button
                      type="button"
                      className="aura-btn-glass"
                      style={{ padding: '5px 10px', fontSize: 11.5 }}
                      onClick={async () => {
                        await window.aura.memory.approve(m.id, true);
                        await loadMemories();
                      }}
                    >
                      <Check size={12} />
                      <span>Approve</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="aura-icon-btn"
                    style={{ width: 28, height: 28 }}
                    onClick={async () => {
                      await window.aura.memory.delete(m.id);
                      await loadMemories();
                    }}
                    aria-label="Delete memory"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-muted)' }}>
        <ShieldAlert size={14} />
        <span>Privacy guard active: credential patterns and payment card formats are automatically rejected from Memory.</span>
      </div>
    </div>
  );
};
