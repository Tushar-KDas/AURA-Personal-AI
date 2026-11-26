import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  CheckSquare,
  FolderKanban,
  Home,
  MessageCircleHeart,
  Mic,
  Monitor,
  Moon,
  Newspaper,
  Settings,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Wrench,
  X,
  Minus,
  Brain,
} from 'lucide-react';
import type { PageId } from '../../shared/types/index.js';
import { useAura } from '../hooks/useAuraContext.js';

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'overview', label: 'Overview', icon: Home },
  { id: 'companion', label: 'Companion', icon: MessageCircleHeart },
  { id: 'voice-lab', label: 'Voice Lab', icon: Mic },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'projects', label: 'My Projects', icon: FolderKanban },
  { id: 'pc-tools', label: 'PC Tools', icon: Wrench },
  { id: 'screen-vision', label: 'Screen Vision', icon: Monitor },
  { id: 'briefing', label: 'Daily Briefing', icon: Newspaper },
  { id: 'mobile-remote', label: 'Mobile Remote', icon: Smartphone },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activePage,
    setActivePage,
    settings,
    updateSettings,
    keyStatus,
    liveState,
    toasts,
    setOpenApiSetupModal,
  } = useAura();
  const [now, setNow] = useState(() => new Date());
  const [showNotifs, setShowNotifs] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);

  const hour = now.getHours();
  const timeSalutation =
    hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : hour < 21 ? 'Good Evening' : 'Good Night';
  const userName = settings?.general.userDisplayName || 'Sweetheart';

  const isOffline = Boolean(settings?.ai.offlineMode);
  const isKeyConfigured = Boolean(keyStatus?.configured);
  const hasConsent = Boolean(settings?.privacy.cloudUploadsConsent);

  const connectionLabel = isOffline
    ? 'Offline Mode'
    : !isKeyConfigured
      ? 'Setup Key'
      : !hasConsent
        ? 'Consent Needed'
        : liveState.status === 'error'
          ? 'Attention'
          : 'Connected';

  const dotColor = isOffline || !isKeyConfigured || !hasConsent ? 'amber' : liveState.status === 'error' ? 'red' : 'green';

  const toggleTheme = () => {
    if (!settings) return;
    const nextTheme = settings.appearance.theme === 'dark-espresso' ? 'warm-dusk' : 'dark-espresso';
    void updateSettings({
      appearance: { ...settings.appearance, theme: nextTheme },
    });
  };

  return (
    <div className="aura-shell">
      <aside className="aura-sidebar">
        <div className="aura-logo-block">
          <img src="./icons/aura-256.png" alt="AURA Logo" className="aura-logo-icon" />
          <div>
            <div className="aura-logo-title">AURA</div>
            <div className="aura-logo-sub">Your Personal AI Companion</div>
          </div>
        </div>

        <nav className="aura-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`aura-nav-btn ${active ? 'active' : ''}`}
                onClick={() => setActivePage(item.id)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </button>
            );
          })}

          <div style={{ height: 1, background: 'rgba(255,106,26,0.14)', margin: '6px 4px' }} />

          <button
            type="button"
            className={`aura-nav-btn ${activePage === 'voice-studio' ? 'active' : ''}`}
            onClick={() => setActivePage('voice-studio')}
          >
            <Sparkles size={17} />
            <span>Voice Studio</span>
          </button>
          <button
            type="button"
            className={`aura-nav-btn ${activePage === 'tasks' ? 'active' : ''}`}
            onClick={() => setActivePage('tasks')}
          >
            <CheckSquare size={17} />
            <span>Task Manager</span>
          </button>
          <button
            type="button"
            className={`aura-nav-btn ${activePage === 'diagnostics' ? 'active' : ''}`}
            onClick={() => setActivePage('diagnostics')}
          >
            <Activity size={17} />
            <span>About &amp; Diagnostics</span>
          </button>
        </nav>

        <div className="aura-sidebar-footer">
          <button
            type="button"
            className="aura-profile-pill"
            onClick={() => setActivePage('companion')}
            title="Open Companion Chat"
          >
            <img src="./companion/aura-avatar.jpg" alt="AURA Companion" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>AURA</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                <span className={`aura-dot ${dotColor}`} style={{ width: 6, height: 6 }} />
                <span>{isOffline ? 'Offline' : isKeyConfigured ? 'Online' : 'Local Only'}</span>
              </div>
            </div>
          </button>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              borderRadius: 12,
              background: 'rgba(20, 10, 8, 0.55)',
              border: '1px solid rgba(255,106,26,0.16)',
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {settings?.appearance.theme === 'dark-espresso' ? <Moon size={14} /> : <Sun size={14} />}
              <span>{settings?.appearance.theme === 'dark-espresso' ? 'Espresso Dark' : 'Warm Dusk'}</span>
            </span>
            <button
              type="button"
              className={`aura-switch ${settings?.appearance.theme === 'dark-espresso' ? 'on' : ''}`}
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              <span className="aura-switch-thumb" />
            </button>
          </div>
        </div>
      </aside>

      <div className="aura-main-area">
        <header className="aura-topbar">
          <div className="aura-topbar-left">
            <div className="aura-greeting">
              <span>
                {timeSalutation}, {userName}!
              </span>
            </div>
            <div className="aura-datetime">
              {now.toLocaleDateString(undefined, {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}{' '}
              &bull; {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>

          <div className="aura-topbar-right">
            <button
              type="button"
              className="aura-status-chip"
              onClick={() => (!isKeyConfigured || !hasConsent ? setOpenApiSetupModal(true) : setActivePage('settings'))}
              style={{ cursor: 'pointer', color: 'var(--text-primary)' }}
              title="Click to inspect or configure API connection"
            >
              <span className={`aura-dot ${dotColor}`} />
              <span>{connectionLabel}</span>
            </button>

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="aura-icon-btn"
                onClick={() => setShowNotifs((v) => !v)}
                aria-label="Notifications"
              >
                <Bell size={15} />
              </button>
              {showNotifs && (
                <div
                  className="aura-card"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 40,
                    width: 300,
                    zIndex: 50,
                    padding: 12,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Recent Notifications</div>
                  {toasts.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>No recent alerts.</div>
                  ) : (
                    toasts.map((t) => (
                      <div key={t.id} style={{ fontSize: 12, padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                        <strong>{t.title}</strong>
                        <div style={{ color: 'var(--text-secondary)' }}>{t.message}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="aura-icon-btn"
              onClick={() => void window.aura.window.control('minimize')}
              aria-label="Minimize window"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="aura-icon-btn"
              onClick={() => void window.aura.window.control('maximize')}
              aria-label="Maximize window"
            >
              <Square size={12} />
            </button>
            <button
              type="button"
              className="aura-icon-btn"
              onClick={() => void window.aura.window.control('close')}
              aria-label="Close window"
            >
              <X size={14} />
            </button>
          </div>
        </header>

        <main className="aura-content-scroll">{children}</main>
      </div>
    </div>
  );
};
