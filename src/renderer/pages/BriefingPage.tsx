import React, { useEffect, useState } from 'react';
import { Bookmark, ExternalLink, Plus, RefreshCw, XCircle } from 'lucide-react';
import type { BriefingCard } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';

export const BriefingPage: React.FC = () => {
  const { settings, updateSettings, refreshLatestBriefing, pushToast } = useAura();
  const [cards, setCards] = useState<BriefingCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedErrors, setFeedErrors] = useState<Array<{ feed: string; message: string }>>([]);
  const [customFeedName, setCustomFeedName] = useState('');
  const [customFeedUrl, setCustomFeedUrl] = useState('');
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const loadBriefings = async () => {
    const res = await window.aura.briefing.list(false);
    setCards(res.cards);
  };

  useEffect(() => {
    void loadBriefings();
  }, []);

  const handleRefresh = async () => {
    setLoading(true);
    setFeedErrors([]);
    try {
      const res = await window.aura.briefing.refresh();
      setCards(res.cards);
      setFeedErrors(res.errors);
      await refreshLatestBriefing();
      if (res.errors.length > 0 && res.cards.length === 0) {
        pushToast('error', 'Briefing Fetch Failed', 'Could not reach configured RSS feeds.');
      } else {
        pushToast('success', 'Daily Briefing Updated', `Loaded ${res.cards.length} verified RSS items.`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAddFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || !customFeedName.trim() || !customFeedUrl.trim()) return;
    const nextFeed = {
      id: `feed_${Date.now()}`,
      name: customFeedName.trim(),
      url: customFeedUrl.trim(),
      category: 'Custom',
      enabled: true,
    };
    const nextCats = settings.briefing.categories.includes('Custom')
      ? settings.briefing.categories
      : [...settings.briefing.categories, 'Custom'];
    await updateSettings({
      briefing: {
        categories: nextCats,
        feeds: [...settings.briefing.feeds, nextFeed],
      },
    });
    setCustomFeedName('');
    setCustomFeedUrl('');
    pushToast('success', 'RSS Feed Added', nextFeed.name);
  };

  const displayed = (showSavedOnly ? cards.filter((c) => c.saved) : cards).slice(0, 12);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Daily Briefing (Free Public RSS)</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Genuine articles from free public RSS/Atom feeds—zero paid search grounding charges and zero fabricated links.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className={showSavedOnly ? 'aura-btn-primary' : 'aura-btn-glass'}
            onClick={() => setShowSavedOnly((v) => !v)}
          >
            <Bookmark size={14} />
            <span>{showSavedOnly ? 'Showing Saved' : 'Saved Items'}</span>
          </button>
          <button type="button" className="aura-btn-primary" disabled={loading} onClick={() => void handleRefresh()}>
            <RefreshCw size={15} />
            <span>{loading ? 'Refreshing Feeds...' : 'Refresh Briefing'}</span>
          </button>
        </div>
      </div>

      {feedErrors.length > 0 && (
        <div className="aura-card" style={{ borderColor: 'rgba(248,113,113,0.45)' }}>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: '#fca5a5', marginBottom: 4 }}>Feed Fetch Notices</div>
          {feedErrors.map((fe, idx) => (
            <div key={idx} style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              <strong>{fe.feed}:</strong> {fe.message}
            </div>
          ))}
        </div>
      )}

      {/* Feed Category & Source Toggles */}
      <div className="aura-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>Active Public RSS Sources</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {settings?.briefing.feeds.map((feed) => (
            <label
              key={feed.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                padding: '6px 12px',
                borderRadius: 999,
                background: 'rgba(13,6,4,0.55)',
                border: '1px solid var(--border-subtle)',
                fontSize: 12.5,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={feed.enabled}
                onChange={() => {
                  if (!settings) return;
                  const updated = settings.briefing.feeds.map((f) =>
                    f.id === feed.id ? { ...f, enabled: !f.enabled } : f,
                  );
                  void updateSettings({ briefing: { ...settings.briefing, feeds: updated } });
                }}
              />
              <span>
                {feed.name} ({feed.category})
              </span>
            </label>
          ))}
        </div>

        <form onSubmit={handleAddFeed} style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <input
            className="aura-input"
            style={{ maxWidth: 210 }}
            placeholder="Feed name..."
            value={customFeedName}
            onChange={(e) => setCustomFeedName(e.target.value)}
          />
          <input
            className="aura-input"
            placeholder="https://example.com/feed.xml"
            value={customFeedUrl}
            onChange={(e) => setCustomFeedUrl(e.target.value)}
          />
          <button type="submit" className="aura-btn-glass">
            <Plus size={14} />
            <span>Add RSS</span>
          </button>
        </form>
      </div>

      {/* Cards */}
      {displayed.length === 0 ? (
        <div className="aura-card" style={{ textAlign: 'center', padding: 32, color: 'var(--text-secondary)' }}>
          No briefing cards cached yet. Click <strong>Refresh Briefing</strong> to fetch real items from your enabled RSS feeds.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14 }}>
          {displayed.map((card) => (
            <div key={card.id} className="aura-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="aura-badge">{card.category}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {new Date(card.publishedAt).toLocaleDateString()}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.38, marginBottom: 6 }}>{card.title}</div>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{card.summary}</p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 11.5, color: 'var(--accent-amber)', fontWeight: 600 }}>{card.source}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="aura-icon-btn"
                    style={{ width: 28, height: 28, borderColor: card.saved ? 'var(--accent-primary)' : undefined }}
                    onClick={async () => {
                      await window.aura.briefing.toggleSave(card.id);
                      await loadBriefings();
                    }}
                    title="Save article"
                  >
                    <Bookmark size={13} color={card.saved ? '#ff8a36' : undefined} />
                  </button>
                  <button
                    type="button"
                    className="aura-icon-btn"
                    style={{ width: 28, height: 28 }}
                    onClick={async () => {
                      await window.aura.briefing.dismiss(card.id);
                      await loadBriefings();
                    }}
                    title="Dismiss"
                  >
                    <XCircle size={13} />
                  </button>
                  <button
                    type="button"
                    className="aura-btn-glass"
                    style={{ padding: '5px 11px', fontSize: 11.5 }}
                    onClick={() => void window.aura.briefing.openLink(card.url)}
                  >
                    <ExternalLink size={12} />
                    <span>Open</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
