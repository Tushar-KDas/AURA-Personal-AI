import React, { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Clipboard,
  Code2,
  Cpu,
  FolderOpen,
  Globe,
  Palette,
  Play,
  RefreshCw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAura } from '../hooks/useAuraContext.js';

interface DetectedApp {
  appId: string;
  displayName: string;
  category: 'browser' | 'editor' | 'design' | 'windows' | 'custom';
  detected: boolean;
  resolvedPath: string | null;
  command: string | null;
  description: string;
}

export const PcToolsPage: React.FC = () => {
  const { pushToast } = useAura();
  const [apps, setApps] = useState<DetectedApp[]>([]);
  const [websiteUrl, setWebsiteUrl] = useState('https://aistudio.google.com');
  const [clipboardInput, setClipboardInput] = useState('');
  const [clipboardPreview, setClipboardPreview] = useState<string | null>(null);
  const [sysStats, setSysStats] = useState<Record<string, unknown> | null>(null);
  const [batteryStats, setBatteryStats] = useState<Record<string, unknown> | null>(null);

  const loadData = async () => {
    const [detected, statsRes, batRes] = await Promise.all([
      window.aura.tools.detectApps(),
      window.aura.tools.execute('get_system_stats', {}, true),
      window.aura.tools.execute('get_battery_status', {}, true),
    ]);
    setApps(detected);
    if (statsRes.success) setSysStats(statsRes.data as Record<string, unknown>);
    if (batRes.success) setBatteryStats(batRes.data as Record<string, unknown>);
  };

  useEffect(() => {
    void loadData();
  }, []);

  const launchApp = async (appId: string) => {
    const res = await window.aura.tools.execute('open_app', { applicationName: appId }, true);
    if (res.success) {
      pushToast('success', 'App Launched', `Opened ${appId}`);
    } else {
      pushToast('error', 'Launch Failed', res.error ?? 'Could not open app');
    }
  };

  const renderCategoryCard = (
    title: string,
    icon: React.ReactNode,
    categories: DetectedApp['category'][],
  ) => {
    const items = apps.filter((a) => categories.includes(a.category));
    return (
      <div className="aura-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12 }}>
          <div className="quick-action-icon">{icon}</div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {items.map((appItem) => (
            <div
              key={appItem.appId}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '9px 11px',
                borderRadius: 12,
                background: 'rgba(13,6,4,0.55)',
                border: '1px solid rgba(255,106,26,0.16)',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5 }}>{appItem.displayName}</div>
                <div style={{ fontSize: 11, color: appItem.detected ? '#6ee7b7' : 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 230 }}>
                  {appItem.resolvedPath ?? (appItem.detected ? 'Built-in Windows command' : 'Not detected — configure .exe')}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="aura-btn-glass"
                  style={{ padding: '5px 10px', fontSize: 11.5 }}
                  onClick={async () => {
                    const res = await window.aura.tools.browseExecutable(
                      appItem.appId,
                      appItem.displayName,
                      appItem.category,
                    );
                    if (!res.canceled && res.apps) {
                      setApps(res.apps);
                      pushToast('success', 'Path Updated', `${appItem.displayName} configured.`);
                    }
                  }}
                >
                  Path
                </button>
                <button
                  type="button"
                  className="aura-btn-primary"
                  style={{ padding: '5px 12px', fontSize: 12 }}
                  disabled={!appItem.detected}
                  onClick={() => void launchApp(appItem.appId)}
                >
                  Open
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="aura-card aura-card-glow" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>Windows PC Tools &amp; Safe Automation</h2>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Strict allowlist controls—no unrestricted shell execution or arbitrary paths. Works offline too!
          </p>
        </div>
        <button type="button" className="aura-btn-glass" onClick={() => void loadData()}>
          <RefreshCw size={14} />
          <span>Refresh System Stats</span>
        </button>
      </div>

      {/* App Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 14 }}>
        {renderCategoryCard('Browser', <Globe size={18} />, ['browser'])}
        {renderCategoryCard('Code Editor', <Code2 size={18} />, ['editor'])}
        {renderCategoryCard('Design Tools', <Palette size={18} />, ['design'])}
        {renderCategoryCard('Windows Tools', <FolderOpen size={18} />, ['windows', 'custom'])}

        {/* Media Controls Card */}
        <div className="aura-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12 }}>
            <div className="quick-action-icon">
              <Volume2 size={18} />
            </div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Media &amp; Volume Controls</div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            <button type="button" className="aura-btn-glass" onClick={() => void window.aura.tools.execute('media_control', { action: 'prev' }, true)}>
              <SkipBack size={15} />
              <span>Prev</span>
            </button>
            <button type="button" className="aura-btn-primary" onClick={() => void window.aura.tools.execute('media_control', { action: 'play_pause' }, true)}>
              <Play size={15} />
              <span>Play/Pause</span>
            </button>
            <button type="button" className="aura-btn-glass" onClick={() => void window.aura.tools.execute('media_control', { action: 'next' }, true)}>
              <SkipForward size={15} />
              <span>Next</span>
            </button>
            <button type="button" className="aura-btn-glass" onClick={() => void window.aura.tools.execute('media_control', { action: 'volume_down' }, true)}>
              <span>Vol -</span>
            </button>
            <button type="button" className="aura-btn-glass" onClick={() => void window.aura.tools.execute('media_control', { action: 'mute' }, true)}>
              <VolumeX size={15} />
              <span>Mute</span>
            </button>
            <button type="button" className="aura-btn-glass" onClick={() => void window.aura.tools.execute('media_control', { action: 'volume_up' }, true)}>
              <span>Vol +</span>
            </button>
          </div>
        </div>

        {/* System Status Card */}
        <div className="aura-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 12 }}>
            <div className="quick-action-icon">
              <Cpu size={18} />
            </div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>System Status</div>
          </div>
          {sysStats ? (
            <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div>
                <strong>CPU:</strong> {String(sysStats.cpuModel)} ({String(sysStats.cpuCores)} threads)
              </div>
              <div>
                <strong>RAM:</strong> {String(sysStats.usedRamGb)} GB / {String(sysStats.totalRamGb)} GB ({String(sysStats.ramUsagePercent)}%)
              </div>
              <div>
                <strong>OS:</strong> {String(sysStats.platform)} {String(sysStats.arch)} (build {String(sysStats.osRelease)})
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <BatteryCharging size={14} color="#ffb05c" />
                <span>
                  {batteryStats?.hasBattery
                    ? `Battery: ${String(batteryStats.percent)}% (${batteryStats.charging ? 'Charging' : 'On Battery'})`
                    : String(batteryStats?.message ?? 'AC Power')}
                </span>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Loading system telemetry...</div>
          )}
        </div>
      </div>

      {/* Validated Website & Clipboard Card */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div className="aura-card">
          <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 8 }}>Validated Website Launcher</div>
          <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-secondary)' }}>
            Only <code>http://</code> and <code>https://</code> URLs are permitted. Unsafe schemes (<code>javascript:</code>, <code>file:</code>, <code>data:</code>) are blocked.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="aura-input" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} />
            <button
              type="button"
              className="aura-btn-primary"
              onClick={async () => {
                const res = await window.aura.tools.execute('open_website', { url: websiteUrl }, true);
                if (res.success) pushToast('success', 'Opened Website', websiteUrl);
                else pushToast('error', 'URL Blocked', res.error ?? 'Invalid URL');
              }}
            >
              Open URL
            </button>
          </div>
        </div>

        <div className="aura-card">
          <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Clipboard size={15} color="#ffb05c" />
            <span>Clipboard Tools</span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <input
              className="aura-input"
              placeholder="Text to copy to Windows clipboard..."
              value={clipboardInput}
              onChange={(e) => setClipboardInput(e.target.value)}
            />
            <button
              type="button"
              className="aura-btn-primary"
              onClick={async () => {
                const res = await window.aura.tools.execute('clipboard_write', { text: clipboardInput }, true);
                if (res.success) pushToast('success', 'Copied', 'Text copied to clipboard.');
              }}
            >
              Copy
            </button>
            <button
              type="button"
              className="aura-btn-glass"
              onClick={async () => {
                const res = await window.aura.tools.execute('clipboard_read', {}, false);
                if (res.success) {
                  setClipboardPreview(String((res.data as { text?: string })?.text ?? ''));
                } else {
                  pushToast('info', 'Clipboard Read Denied', res.error ?? 'Cancelled');
                }
              }}
            >
              Read (Consent)
            </button>
          </div>
          {clipboardPreview !== null && (
            <div style={{ fontSize: 12, padding: 8, borderRadius: 10, background: 'rgba(13,6,4,0.6)', color: 'var(--text-secondary)' }}>
              <strong>Clipboard:</strong> {clipboardPreview || '(empty)'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
